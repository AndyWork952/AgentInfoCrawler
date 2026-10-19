/**
 * 「发现型」信源 —— 不追踪某家厂商的更新，而是回答「最近又冒出了什么新东西」。
 *
 * 现有信源都是「盯着一家厂商的官方入口」，看得深但看不到「新玩家」，
 * Product Hunt 这条补的就是「谁又做出了新的 AI 产品」。
 *
 * 注意它**没有可靠的逐条发布时间**（Atom 里的 <updated> 是整表的 feed 构建时间），
 * 所以按「榜单快照」处理：publishedAt 记成**本次抓取的时刻**，语义是「雷达首次收录这条的时间」，
 * 而不是真正的发布时间。这样 24 小时视图里能看到「今天新上榜的东西」，也不会因为编造时间而失真。
 *
 * GitHub 热榜原先也在这里（作为「AI 编程」下的发现型条目），现已迁成独立数据线：
 * 抓取见 sources/trending.ts，存储在 data/trending/，页面在 /trending。
 * 原因是它没有发布时间、不属于任何厂商，做进时间流里语义很别扭。
 */
import { fetchText } from '../lib/http';
import { parseFeed } from './rss';
import { parseFeedDate } from '../lib/dates';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * AI 相关判据。
 * 刻意混用「词边界」与「不限边界的子串」：
 *   带 \b 的（ai / ml / mcp / rag）避免命中 email、maintain 这类词；
 *   不限边界的（agent / llm / gpt…）为了兜住 litellm、agent-skills、SwiftUI-Agent-Skill
 *   这种把关键词拼进名字里的写法。
 */
const AI_RE =
  /\bai\b|\bml\b|\bmcp\b|\brag\b|llm|gpt|copilot|claude|codex|gemini|openai|deepseek|qwen|llama|ollama|vllm|langchain|llamaindex|chatbot|agent|multimodal|diffusion|transformer|embedding|neural|machine learning|deep learning|world model|prompt|elevenlabs|voice clon|text-to-speech|\btts\b|\basr\b|whisper|comfyui|大模型|智能体/i;

/** 给「GitHub 热榜」复用：判断一个仓库是否 AI 相关（只用于页面打标签，不做过滤） */
export { AI_RE };

/* ═══════════════ Product Hunt · 新品雷达 ═══════════════ */

const PH_FEED = 'https://www.producthunt.com/feed';
/** 只当「新品」看：启动时间太久远的产品即使还在榜上也略过 */
const PH_LAUNCH_LOOKBACK_DAYS = 30;

/** 从 Atom 的 content 里剥出产品的一句话标语（去掉尾部固定的 Discussion | Link） */
function phTagline(desc: string): string {
  return clean(desc.replace(/\s*Discussion\s*\|[\s\S]*$/i, '').replace(/\s*\|\s*Link\s*$/i, ''));
}

export async function collectProductHunt(ctx: CollectContext): Promise<RawItem[]> {
  // Product Hunt 的 <updated> 是全表统一的 feed 构建时间，不能当发布时间；
  // 真实发布日是 <published>，这里只拿它做「是不是新品」的判断。
  const entries = parseFeed(await fetchText(PH_FEED), { preferPublished: true });
  const discoveredAt = new Date(ctx.nowMs).toISOString();
  const launchFloor = ctx.nowMs - PH_LAUNCH_LOOKBACK_DAYS * 86400 * 1000;

  const out: RawItem[] = [];
  for (const e of entries) {
    const tagline = phTagline(e.description);
    if (!e.title || !e.link) continue;
    if (!AI_RE.test(`${e.title} ${tagline}`)) continue;

    // 用真实发布日做「新品」判断（拿不到就放行，交给关键词过滤）
    const launch = parseFeedDate(e.pubDate);
    if (launch && Date.parse(launch) < launchFloor) continue;

    out.push({
      vendorId: 'product-hunt',
      title: clean(e.title),
      url: e.link,
      publishedAt: discoveredAt, // 榜单快照：记「首次收录时刻」
      summary: SHORT(tagline),
      lang: 'en',
    });
  }
  return out;
}
