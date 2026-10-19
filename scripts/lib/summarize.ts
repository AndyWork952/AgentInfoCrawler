/**
 * 可插拔的 AI 摘要层（M4）。
 *
 * 设计要点：
 * - 所有厂商走同一个接口，换模型不改爬虫也不改页面；
 * - 通过 LLM_PROVIDER 环境变量切换供应商；没配 Key 时自动降级为 none（只聚合不摘要）；
 * - 摘要结果写进当天快照，和原文一起存档，历史记录不会因为换模型而"变脸"。
 */
import type { NewsItem } from '../../lib/types';

export type LlmProvider = 'none' | 'deepseek' | 'qwen' | 'openai';

interface ProviderSpec {
  label: string;
  endpoint: string;
  model: string;
  keyEnv: string;
}

/** 三家都提供 OpenAI 兼容的 /chat/completions，因此可以共用一套调用代码 */
const PROVIDERS: Record<Exclude<LlmProvider, 'none'>, ProviderSpec> = {
  deepseek: {
    label: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-chat',
    keyEnv: 'DEEPSEEK_API_KEY',
  },
  qwen: {
    label: '通义千问',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    model: 'qwen-plus',
    keyEnv: 'DASHSCOPE_API_KEY',
  },
  openai: {
    label: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    keyEnv: 'OPENAI_API_KEY',
  },
};

const SYSTEM_PROMPT = `你是 AI 行业竞品分析师，为产品经理整理每日竞品动态。
针对给定的一条更新，输出：
1. titleZh：把标题译成简洁中文。产品名、模型名、版本号等专有名词保留原文，不要音译。
2. summaryZh：一句话中文摘要，不超过 70 字，说清「改了什么」以及「对用户或竞品格局意味着什么」。不要复述标题，不要写"本文介绍了"这类废话。
如果原标题已经是中文，就在原意基础上润色，不要改变事实。
只输出 JSON，格式：{"titleZh": "...", "summaryZh": "..."}`;

export interface Summarizer {
  provider: Exclude<LlmProvider, 'none'>;
  label: string;
  model: string;
  summarize(item: NewsItem): Promise<{ titleZh: string; summaryZh: string }>;
}

function readEnv(name: string): string {
  return (process.env[name] ?? '').trim();
}

/**
 * 实际请求地址。默认用各家官方端点；
 * 配了 LLM_BASE_URL 就指向任意 OpenAI 兼容服务（SiliconFlow、月之暗面、本地 Ollama…），
 * 便于换供应商而不改代码，本地也能对着 mock 服务验通路。
 */
function endpointOf(spec: ProviderSpec): string {
  const base = readEnv('LLM_BASE_URL');
  return base ? `${base.replace(/\/+$/, '')}/chat/completions` : spec.endpoint;
}

/** 一次 JSON 模式的对话调用。失败直接抛错，由调用方决定怎么降级。 */
export interface LlmCaller {
  provider: Exclude<LlmProvider, 'none'>;
  label: string;
  model: string;
  json(system: string, user: string): Promise<unknown>;
}

export function createLlmCaller(provider: LlmProvider): LlmCaller | null {
  if (provider === 'none') return null;
  const spec = PROVIDERS[provider];
  const apiKey = readEnv(spec.keyEnv);
  if (!apiKey) {
    console.warn(`[summarize] LLM_PROVIDER=${provider} 但未设置 ${spec.keyEnv}，本次跳过摘要`);
    return null;
  }
  const endpoint = endpointOf(spec);

  return {
    provider,
    label: spec.label,
    model: spec.model,
    async json(system, user) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: spec.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      }

      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = data.choices?.[0]?.message?.content ?? '';
      const jsonText = content.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
      return JSON.parse(jsonText);
    },
  };
}

export function createSummarizer(provider: LlmProvider): Summarizer | null {
  const caller = createLlmCaller(provider);
  if (!caller) return null;

  return {
    provider: caller.provider,
    label: caller.label,
    model: caller.model,
    async summarize(item) {
      const userPrompt = [
        `厂商：${item.vendorId}`,
        `信源类型：${item.sourceType}`,
        `原文标题：${item.title}`,
        item.summary ? `原文摘要：${item.summary}` : '',
        item.lang === 'zh' ? '（原文为中文）' : '（原文为英文）',
      ]
        .filter(Boolean)
        .join('\n');

      const parsed = (await caller.json(SYSTEM_PROMPT, userPrompt)) as {
        titleZh?: string;
        summaryZh?: string;
      };
      return {
        titleZh: (parsed.titleZh ?? '').trim() || item.title,
        summaryZh: (parsed.summaryZh ?? '').trim(),
      };
    },
  };
}

export function resolveProvider(): LlmProvider {
  const raw = (process.env.LLM_PROVIDER ?? '').trim().toLowerCase();
  if (!raw || raw === 'none' || raw === 'off' || raw === 'false') return 'none';
  if (raw === 'deepseek' || raw === 'qwen' || raw === 'openai') return raw;
  console.warn(`[summarize] 未知的 LLM_PROVIDER="${raw}"，按 none 处理`);
  return 'none';
}

/** 返回可用的摘要器；未配置或缺少 Key 时返回 null（调用方应据此跳过摘要） */

/**
 * 并发给条目补充中文标题与摘要。
 * 单条失败不影响整批：只记日志，保留原文标题。
 */
export async function summarizeItems(
  items: NewsItem[],
  summarizer: Summarizer,
  concurrency = 4,
): Promise<{ ok: number; failed: number }> {
  let cursor = 0;
  let ok = 0;
  let failed = 0;

  const worker = async () => {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        const { titleZh, summaryZh } = await summarizer.summarize(item);
        item.titleZh = titleZh;
        item.summaryZh = summaryZh;
        ok++;
      } catch (err) {
        failed++;
        console.warn(`  [summarize] 失败 ${item.id}: ${(err as Error).message}`);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return { ok, failed };
}
