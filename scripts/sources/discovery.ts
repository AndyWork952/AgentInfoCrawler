/**
 * 「发现型」信源 —— 不追踪某家厂商的更新，而是回答「最近又冒出了什么新东西」。
 *
 * 现有信源都是「盯着一家厂商的官方入口」，看得深但看不到「新玩家」，
 * Product Hunt 这条补的就是「谁又做出了新的 AI 产品」。
 *
 * 取的是**日榜**（带票数与官方名次），不是 Atom feed —— 详见 collectProductHunt 的注释。
 * 发布时间记成榜单归属日当天中午（美西），语义是「这个产品上榜的那一天」。
 *
 * GitHub 热榜原先也在这里（作为「AI 编程」下的发现型条目），现已迁成独立数据线：
 * 抓取见 sources/trending.ts，存储在 data/trending/，页面在 /trending。
 * 原因是它没有发布时间、不属于任何厂商，做进时间流里语义很别扭。
 */
import { execFile } from 'node:child_process';
import { fetchText } from '../lib/http';
import { parseFeed } from './rss';
import { parseFeedDate } from '../lib/dates';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n)}…` : s);
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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

/**
 * 取 Product Hunt 的**日榜**而不是 Atom feed。
 *
 * 原因是 feed 只有「今天发了哪些产品」，没有票数也没有名次，
 * 23 条新品长得一模一样，分不出哪个是当天第一、哪个是垫底。
 * 日榜页带 `Score`（票数）与官方排名，而且服务端会按请求头返回 markdown
 * （`x-middleware-rewrite: /markdown/leaderboard/...`），比解析 HTML 稳得多。
 */
const PH_LEADERBOARD = 'https://www.producthunt.com/leaderboard/daily';

/**
 * 榜单按美西日期归档。取「美西当前这一天」：
 * 北京时间早上 6 点跑时，美西才下午 3 点，当天的榜已经发出大半、排名基本稳定；
 * 中午 12 点再跑一次，票数会刷新。这样不会永远落后一天。
 */
function phDateKey(nowMs: number): { y: string; m: string; d: string; dayKey: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  return { y, m, d, dayKey: `${y}-${m}-${d}` };
}

interface PhLaunch {
  rank: number;
  name: string;
  tagline: string;
  score: number;
  description: string;
  phUrl: string;
  siteUrl: string;
  tags: string[];
}

/** markdown 里每条是一段 `N. 名称 - 标语` 加若干 `- Key: value` 行 */
function parsePhLeaderboard(md: string): PhLaunch[] {
  const out: PhLaunch[] = [];
  for (const block of md.split(/\n(?=\d+\. )/)) {
    const lines = block.split('\n');
    const head = lines[0]?.match(/^(\d+)\.\s+(.+?)\s+-\s+(.+)$/);
    if (!head) continue;

    const field = (key: string) => {
      const line = lines.find((l) => l.trim().startsWith(`- ${key}: `));
      return line ? line.trim().slice(key.length + 4).trim() : '';
    };
    // 「Launch tags」是 markdown 链接列表：[Email](…), [Artificial Intelligence](…)
    const tags = [...field('Launch tags').matchAll(/\[([^\]]+)\]\(/g)].map((m) => m[1].trim());

    out.push({
      rank: Number(head[1]),
      name: clean(head[2]),
      tagline: clean(head[3]),
      score: Number(field('Score')) || 0,
      description: clean(field('Description')),
      phUrl: field('Product Hunt page'),
      siteUrl: field('External URL'),
      tags,
    });
  }
  return out;
}

/**
 * 走 curl 而不是 Node 的 fetch。
 *
 * 两个原因：Product Hunt 的榜单页有 Cloudflare 挑战，Node fetch 的 TLS 指纹会被拦（403 挑战页），
 * curl 能过；而本地又需要挂系统代理（Node fetch 不读 HTTPS_PROXY），curl 的 -x 刚好解决。
 * CI 在海外 runner，IP 干净，不加 -x 也能直连。
 */
function curlGet(url: string, accept: string): Promise<string> {
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  const args = ['-fsSL', '--max-time', '30', '-A', UA, '-H', `accept: ${accept}`];
  if (proxy) args.push('-x', proxy);
  args.push(url);

  return new Promise((resolve, reject) => {
    execFile('curl', args, { maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }, (err, stdout) => {
      if (err) {
        reject(new Error(`curl 失败 ${url} — ${err.message}`));
        return;
      }
      if (!stdout || stdout.length < 500) {
        reject(new Error(`curl 返回过短 ${url}（${stdout?.length ?? 0} 字节）`));
        return;
      }
      resolve(stdout);
    });
  });
}

/** 日榜：带官方名次 + 社区票数，是这条线的主路径 */
async function collectFromLeaderboard(ctx: CollectContext): Promise<RawItem[]> {
  const { y, m, d, dayKey } = phDateKey(ctx.nowMs);
  const url = `${PH_LEADERBOARD}/${y}/${m}/${d}`;
  // 显式要 markdown：不同 Accept 下返回格式会变，这里钉死，避免悄悄退化成 HTML
  const md = await curlGet(url, 'text/markdown');

  if (!md.startsWith('# Best of Product Hunt') || !/##\s*Top launches/i.test(md)) {
    throw new Error('返回的不是日榜 markdown，可能被 Cloudflare 挑战页拦了');
  }

  const launches = parsePhLeaderboard(md);
  if (launches.length === 0) {
    throw new Error('日榜解析出 0 条，页面结构可能变了');
  }

  // 榜单归属日当天中午（UTC）作为发布时间：避开美西/东八区跨日把条目甩出 24 小时窗口
  const publishedAt = new Date(`${dayKey}T12:00:00Z`).toISOString();
  const out: RawItem[] = [];

  for (const l of launches) {
    if (!l.phUrl) continue;
    // 只留 AI 相关：优先认 Product Hunt 自己打的标签（比关键词准），
    // 但标签是人工打的、会漏（如 shim-cli 这种「coding agent 安全代理」没打上），
    // 所以再用 AI_RE 兜一层
    const aiTagged = l.tags.some((t) => /artificial intelligence/i.test(t));
    if (!aiTagged && !AI_RE.test(`${l.name} ${l.tagline} ${l.description}`)) continue;

    out.push({
      vendorId: 'product-hunt',
      title: l.name,
      url: l.phUrl,
      publishedAt,
      // 描述比一句标语信息量大得多，卡片下面那行就是它
      summary: SHORT(l.description || l.tagline),
      lang: 'en',
      metrics: [
        { label: '日榜', value: `第 ${l.rank}` },
        { label: '票数', value: String(l.score) },
      ],
      tags: l.tags,
    });
  }

  console.log(
    `  [product-hunt] ${dayKey} 日榜共 ${launches.length} 个产品，AI 相关 ${out.length} 个`,
  );
  return out;
}

/**
 * 兜底路径：榜单页挂了（Cloudflare 拦、改版）就退回 Atom feed。
 * 代价是拿不到票数和名次，卡片上没有排名徽标——但至少每天还有新品可看，不会整条线变空。
 */
async function collectFromFeed(ctx: CollectContext): Promise<RawItem[]> {
  const entries = parseFeed(await fetchText('https://www.producthunt.com/feed'), {
    preferPublished: true,
  });
  const discoveredAt = new Date(ctx.nowMs).toISOString();
  const launchFloor = ctx.nowMs - 30 * 86400 * 1000;

  const out: RawItem[] = [];
  for (const e of entries) {
    const tagline = clean(
      e.description.replace(/\s*Discussion\s*\|[\s\S]*$/i, '').replace(/\s*\|\s*Link\s*$/i, ''),
    );
    if (!e.title || !e.link) continue;
    if (!AI_RE.test(`${e.title} ${tagline}`)) continue;

    const launch = parseFeedDate(e.pubDate);
    if (launch && Date.parse(launch) < launchFloor) continue;

    out.push({
      vendorId: 'product-hunt',
      title: clean(e.title),
      url: e.link,
      publishedAt: discoveredAt,
      summary: SHORT(tagline),
      lang: 'en',
    });
  }

  console.log(`  [product-hunt] 回退 feed：${out.length} 个 AI 新品（无票数）`);
  return out;
}

export async function collectProductHunt(ctx: CollectContext): Promise<RawItem[]> {
  try {
    return await collectFromLeaderboard(ctx);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  [product-hunt] 日榜不可用（${msg}），回退 Atom feed`);
    return collectFromFeed(ctx);
  }
}
