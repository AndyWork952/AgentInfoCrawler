/**
 * 英文短句 → 中文的**对照翻译**层（目前只服务「GitHub 热榜」的仓库描述）。
 *
 * 为什么和 summarize.ts 分开：
 *   summarize 做的是「摘要」——把原文重写成一句中文，会丢细节、会加判断；
 *   而热榜卡片要的是「原文的中文对照」，用户得能中英对着看某个术语到底怎么写的。
 *   所以这里走**逐句直译**：一条英文进、一条中文出，顺序与条数严格一一对应。
 *
 * 三条硬约束：
 *   1. 没配 LLM_PROVIDER（或没 Key）时**什么都不做**：快照里不写 descriptionZh，
 *      页面自然退回只显示英文原文——不编造、不占位、不阻塞抓取。
 *   2. 译法落进 data/i18n/zh.json 做长期缓存。热门仓库天天在榜，同一条描述只翻一次；
 *      也保证历史页面不会因为换模型而「变脸」。
 *   3. 单批失败只记日志并跳过该批，允许部分成功。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createLlmCaller, resolveProvider } from './summarize';

const DICT_FILE = path.join(process.cwd(), 'data', 'i18n', 'zh.json');
/** 一次请求翻多少条：短句 20 条一批，够省调用次数，又不至于让单次响应太长被截断 */
const BATCH_SIZE = 20;

const SYSTEM_PROMPT = `你是技术编辑，把英文开源项目的仓库简介译成中文，供中文读者快速判断「这个项目是干什么的」。
要求：
1. 忠实原意，不扩写、不加评价、不补充原文没有的信息；
2. 项目名、产品名、版本号和 LLM / MCP / RAG / agent / CLI 这类通用技术词保留原文，不要硬译；
3. 一行一条，尽量不超过 60 字，不要带句末解释；
4. 只输出 JSON，格式：{"translations": ["...", "..."]}，条数与顺序必须和输入完全一致。`;

export type ZhDict = Record<string, string>;

/** 读取词库；文件不存在或损坏都当作空库，不影响抓取 */
export function loadZhDict(): ZhDict {
  try {
    const parsed = JSON.parse(fs.readFileSync(DICT_FILE, 'utf8')) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: ZhDict = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    }
    return out;
  } catch {
    return {};
  }
}

/** 写词库：键排序后落盘，保证 git diff 只体现新增，不产生无意义的顺序抖动 */
export function saveZhDict(dict: ZhDict): string {
  fs.mkdirSync(path.dirname(DICT_FILE), { recursive: true });
  const sorted: ZhDict = {};
  for (const key of Object.keys(dict).sort()) sorted[key] = dict[key];
  fs.writeFileSync(DICT_FILE, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
  return DICT_FILE;
}

/** 已经是中文的描述不用翻（少数仓库自己写了中文简介） */
function looksChinese(s: string): boolean {
  return /[\u4e00-\u9fa5]/.test(s);
}

export interface TranslateResult {
  /** 原文 → 中文 */
  translated: Map<string, string>;
  /** 本次实际调用的模型名；没启用翻译时为 null */
  provider: string | null;
  /** 词库命中、没花 token 的条数 */
  cached: number;
  /** 调用失败的批次数 */
  failedBatches: number;
}

/**
 * 给一批英文短句补中文。
 *
 * 只翻**词库里没有**的；调用方拿到结果后自己决定写进哪个字段。
 * 没配模型时返回空 Map（provider 为 null），调用方应据此跳过写入。
 */
export async function translateShortLines(lines: string[]): Promise<TranslateResult> {
  const dict = loadZhDict();
  const translated = new Map<string, string>();
  const provider = resolveProvider();
  const caller = createLlmCaller(provider);

  // 先吃词库
  const pending: string[] = [];
  const seen = new Set<string>();
  let cached = 0;
  for (const line of lines) {
    const text = line.trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    if (looksChinese(text)) continue;
    const hit = dict[text];
    if (hit) {
      translated.set(text, hit);
      cached++;
    } else {
      pending.push(text);
    }
  }

  if (!caller) return { translated, provider: null, cached, failedBatches: 0 };
  if (pending.length === 0) return { translated, provider: caller.model, cached, failedBatches: 0 };

  let failedBatches = 0;
  let added = 0;

  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    const batch = pending.slice(i, i + BATCH_SIZE);
    try {
      const parsed = (await caller.json(
        SYSTEM_PROMPT,
        // 用 JSON 数组传原文：描述里本来就有逗号、括号、引号，靠分隔符切会切坏
        JSON.stringify({ lines: batch }),
      )) as { translations?: unknown };

      const list = Array.isArray(parsed.translations) ? parsed.translations : [];
      // 条数对不上就是模型没按格式来，整批丢掉比错位配对强得多
      if (list.length !== batch.length) {
        throw new Error(`返回 ${list.length} 条，期望 ${batch.length} 条`);
      }
      batch.forEach((src, idx) => {
        const zh = typeof list[idx] === 'string' ? list[idx].trim() : '';
        if (!zh) return;
        translated.set(src, zh);
        dict[src] = zh;
        added++;
      });
    } catch (err) {
      failedBatches++;
      console.warn(`  [i18n] 第 ${Math.floor(i / BATCH_SIZE) + 1} 批翻译失败：${(err as Error).message}`);
    }
  }

  if (added > 0) {
    const file = saveZhDict(dict);
    console.log(`  [i18n] 新增 ${added} 条中文译法 → ${path.relative(process.cwd(), file)}`);
  }

  return { translated, provider: caller.model, cached, failedBatches };
}
