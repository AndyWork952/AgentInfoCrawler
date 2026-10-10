/**
 * 「发现型」信源 —— 不追踪某家厂商的更新，而是回答「最近又冒出了什么新东西」。
 *
 * 现有信源都是「盯着一家厂商的官方入口」，看得深但看不到「新玩家」。
 * 这里补两个榜单型来源：
 *   Product Hunt  → 超级智能体：当前在榜的 AI 新产品（谁又做 Agent / AI 工具了）
 *   GitHub Trending → AI 编程：当下涨得最猛的开源项目（技术风向）
 *
 * 两者的共性：都**没有可靠的逐条发布时间**（Product Hunt 的 Atom <updated> 是整表的
 * feed 构建时间，GitHub Trending 干脆没日期）。所以它们按「榜单快照」处理——
 * publishedAt 记成**本次抓取的时刻**，语义是「雷达首次收录这条的时间」，
 * 而不是它真正的发布时间。这样默认的 24 小时视图里能看到「今天新上榜的东西」，
 * 也不会因为编造发布时间而失真。
 *
 * 两源都只用「产品 / 项目名 + 一句话描述」做 AI 关键词过滤，命中才收录，
 * 避免把榜单里的非 AI 条目灌进来。
 */
import * as cheerio from 'cheerio';
import { fetchText, fetchJson } from '../lib/http';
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
  /\bai\b|\bml\b|\bmcp\b|\brag\b|llm|gpt|copilot|claude|codex|gemini|openai|deepseek|qwen|llama|ollama|vllm|langchain|llamaindex|chatbot|agent|multimodal|diffusion|transformer|embedding|neural|machine learning|deep learning|world model|prompt|大模型|智能体/i;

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

/* ═══════════════ GitHub Trending · 开源风向 ═══════════════ */

const GH_TRENDING = 'https://github.com/trending?since=daily';
/** 回退查询的回溯天数：看「近一个月创建的、star 最多的 AI 项目」 */
const GH_FALLBACK_DAYS = 30;

/** 「1,234」/ 1234 →「1.2k」；三位数以内保持原样 */
function formatStars(raw: string | number): string {
  const n = typeof raw === 'number' ? raw : Number(raw.replace(/,/g, ''));
  if (Number.isNaN(n)) return String(raw);
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
}

/** 正路：抓每日 Trending 榜单页 */
async function trendingFromPage(ctx: CollectContext): Promise<RawItem[]> {
  const $ = cheerio.load(await fetchText(GH_TRENDING));
  const discoveredAt = new Date(ctx.nowMs).toISOString();

  const out: RawItem[] = [];
  $('article.Box-row').each((_, el) => {
    const $el = $(el);
    const href = ($el.find('h2 a').attr('href') ?? '').trim();
    const full = href.replace(/^\//, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(full)) return;

    const desc = clean($el.find('p').first().text());
    if (!AI_RE.test(`${full} ${desc}`)) return;

    const stars = $el.text().match(/([\d,]+)\s+stars today/i)?.[1];
    const lang = clean($el.find('[itemprop="programmingLanguage"]').text());

    out.push({
      vendorId: 'github-trending',
      title: full,
      url: `https://github.com/${full}`,
      publishedAt: discoveredAt, // 榜单快照：记「首次收录时刻」
      summary: SHORT(desc),
      lang: 'en',
      metrics: stars ? [{ label: '今日 Star', value: formatStars(stars) }] : undefined,
      tags: lang ? [lang] : undefined,
    });
  });
  return out;
}

interface GhSearchRepo {
  full_name: string;
  html_url: string;
  description?: string | null;
  stargazers_count?: number;
  language?: string | null;
}

/**
 * 退路：github.com 主站在部分网络下不稳（本机实测时通时断），而 api.github.com 一直可达。
 * 页面抓不到时改问官方 Search API——「近一个月创建、star 最多」的仓库，
 * 再按 AI 关键词过滤，作为技术风向的近似。指标从「今日 Star」换成总「Star」。
 */
async function trendingFromApi(ctx: CollectContext): Promise<RawItem[]> {
  const since = new Date(ctx.nowMs - GH_FALLBACK_DAYS * 86400 * 1000).toISOString().slice(0, 10);
  const q = encodeURIComponent(`stars:>300 created:>${since}`);
  const json = await fetchJson<{ items?: GhSearchRepo[] }>(
    `https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=30`,
    { headers: { accept: 'application/vnd.github+json' } },
  );
  const discoveredAt = new Date(ctx.nowMs).toISOString();

  const out: RawItem[] = [];
  for (const r of json.items ?? []) {
    if (!r.full_name || !r.html_url) continue;
    const desc = (r.description ?? '').trim();
    if (!AI_RE.test(`${r.full_name} ${desc}`)) continue;
    out.push({
      vendorId: 'github-trending',
      title: r.full_name,
      url: r.html_url,
      publishedAt: discoveredAt,
      summary: SHORT(desc),
      lang: 'en',
      metrics:
        typeof r.stargazers_count === 'number'
          ? [{ label: 'Star', value: formatStars(r.stargazers_count) }]
          : undefined,
      tags: r.language ? [r.language] : undefined,
    });
  }
  return out;
}

export async function collectGithubTrending(ctx: CollectContext): Promise<RawItem[]> {
  try {
    return await trendingFromPage(ctx);
  } catch (err) {
    console.warn(`  [github-trending] Trending 页面不可达，改用 Search API 兜底：${(err as Error).message}`);
    return trendingFromApi(ctx);
  }
}
