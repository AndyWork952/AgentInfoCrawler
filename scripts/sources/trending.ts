/**
 * 「GitHub 热榜」采集器 —— 一天一期，同时收日榜与周榜。
 *
 * 为什么单独立一条数据线（而不是塞进厂商快照）：
 *   1. 榜单没有发布时间，只有「本期日期」；塞进 NewsItem 只能编造时间；
 *   2. 排序维度是 star 增量，不是时间；
 *   3. 一个仓库不属于任何厂商，挂到「AI 编程」主题下会把「主题 → 厂商」语义搅乱。
 *
 * 数据源：https://github.com/trending?since=daily|weekly（服务端直出、无需鉴权）
 * 口径说明：GitHub 官方榜单综合 star / fork / 讨论活跃度算「近期爆发度」，
 * 比「按总 star 排序」更接近「最近在涨」——这正是这个模块要的东西。
 *
 * 本地运行注意：github.com 在部分网络下直连不通，而 Node 的 fetch 不读 macOS 系统代理，
 * 所以检测到 HTTPS_PROXY / https_proxy 时改用 curl 走代理。CI（海外 runner）不设该变量，
 * 直接走 fetch，不受影响。
 */
import { execFile } from 'node:child_process';
import * as cheerio from 'cheerio';
import { fetchJson, fetchText } from '../lib/http';
import { beijingDayKey } from '../../lib/format';
import type { TrendingRepo } from '../../lib/types';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DAILY_URL = 'https://github.com/trending?since=daily';
const WEEKLY_URL = 'https://github.com/trending?since=weekly';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * AI 相关判据，只用于页面打「AI / 通用工具」标签，**不做过滤**。
 *
 * 刻意混用「词边界」与「不限边界的子串」：
 *   带 \b 的（ai / ml / mcp / rag）避免命中 email、maintain 这类词；
 *   不限边界的（agent / llm / gpt…）为了兜住 litellm、agent-skills、SwiftUI-Agent-Skill
 *   这种把关键词拼进名字里的写法。
 */
const AI_RE =
  /\bai\b|\bml\b|\bmcp\b|\brag\b|llm|gpt|copilot|claude|codex|gemini|openai|deepseek|qwen|llama|ollama|vllm|langchain|llamaindex|chatbot|agent|multimodal|diffusion|transformer|embedding|neural|machine learning|deep learning|world model|prompt|elevenlabs|voice clon|text-to-speech|\btts\b|\basr\b|whisper|comfyui|大模型|智能体/i;

/** 「1,234」→ 1234；取不到数字时返回 0 */
function toCount(raw: string): number {
  const m = raw.replace(/,/g, '').match(/\d+/);
  return m ? Number(m[0]) : 0;
}

/** 本地走代理时必须用 curl：Node 的 fetch 不读系统代理，直连会超时 */
function fetchViaCurl(url: string, proxy: string, headers: Record<string, string> = {}): Promise<string> {
  const headerArgs = Object.entries(headers).flatMap(([k, v]) => ['-H', `${k}: ${v}`]);
  return new Promise((resolve, reject) => {
    execFile(
      'curl',
      ['-sL', '--max-time', '45', '-A', UA, '-x', proxy, ...headerArgs, url],
      { maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout) => {
        if (err) {
          reject(new Error(`curl 抓取失败 ${url} — ${err.message}`));
          return;
        }
        if (!stdout || stdout.length < 1000) {
          reject(new Error(`curl 返回内容过短 ${url}（${stdout?.length ?? 0} 字节）`));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

async function fetchHtml(url: string): Promise<string> {
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  if (proxy) return fetchViaCurl(url, proxy);
  return fetchText(url, { timeoutMs: 30_000 });
}

interface ParsedRanking {
  rows: TrendingRepo[];
  /** 页面上有多少个榜单条目（用来判断是不是结构变了） */
  boxes: number;
  /** 有几个条目取不到 star 增量（取不到就跳过，不写 0 误导） */
  missingDelta: number;
}

function parseRanking(html: string): ParsedRanking {
  const $ = cheerio.load(html);
  const rows: TrendingRepo[] = [];
  let boxes = 0;
  let missingDelta = 0;

  $('article.Box-row').each((_, el) => {
    boxes++;
    const $el = $(el);
    const full = ($el.find('h2 a').attr('href') ?? '').trim().replace(/^\/+|\/+$/g, '');
    if (!/^[\w.-]+\/[\w.-]+$/.test(full)) return;

    // 增量文案：日榜是「1,234 stars today」，周榜是「1,234 stars this week」
    const text = clean($el.text());
    const delta = text.match(/([\d,]+)\s+stars?\s+(?:today|this week|this month)/i);
    if (!delta) {
      missingDelta++;
      return;
    }

    const description = clean($el.find('p').first().text());
    const language = clean($el.find('[itemprop="programmingLanguage"]').text()) || null;

    rows.push({
      id: `github:${full}`,
      fullName: full,
      url: `https://github.com/${full}`,
      description,
      language,
      stars: toCount($el.find('a[href$="/stargazers"]').first().text()),
      forks: toCount($el.find('a[href$="/forks"]').first().text()),
      starsDelta: toCount(delta[1]),
      rank: rows.length + 1,
      aiRelated: AI_RE.test(`${full} ${description}`),
    });
  });

  return { rows, boxes, missingDelta };
}

async function collectOne(url: string, label: string): Promise<TrendingRepo[]> {
  const parsed = parseRanking(await fetchHtml(url));

  // 一个条目都没解析出来 = 页面结构变了，宁可报错也不要静默写空
  if (parsed.boxes === 0) {
    throw new Error(`${label} 未解析到任何条目（GitHub 页面结构可能变了）`);
  }
  if (parsed.missingDelta > 0) {
    console.warn(`  [trending] ${label} 有 ${parsed.missingDelta}/${parsed.boxes} 条取不到 star 增量，已跳过`);
  }
  return parsed.rows;
}

/**
 * 抓当天的日榜与周榜，外加「新项目」口径。
 * 三个口径互相独立：任何一个失败，其余照常写入；三个全失败才算整体失败。
 */
export async function collectGithubTrending(): Promise<{
  daily: TrendingRepo[];
  weekly: TrendingRepo[];
  rising: TrendingRepo[];
}> {
  const [dailyRes, weeklyRes, risingRes] = await Promise.allSettled([
    collectOne(DAILY_URL, '日榜'),
    collectOne(WEEKLY_URL, '周榜'),
    collectRisingRepos(),
  ]);

  const daily = dailyRes.status === 'fulfilled' ? dailyRes.value : [];
  const weekly = weeklyRes.status === 'fulfilled' ? weeklyRes.value : [];
  const rising = risingRes.status === 'fulfilled' ? risingRes.value : [];

  if (dailyRes.status === 'rejected' && weeklyRes.status === 'rejected' && risingRes.status === 'rejected') {
    throw new Error(
      `三个口径均抓取失败：${(dailyRes.reason as Error).message} / ${(weeklyRes.reason as Error).message} / ${(risingRes.reason as Error).message}`,
    );
  }
  if (dailyRes.status === 'rejected') {
    console.warn(`  [trending] 日榜失败：${(dailyRes.reason as Error).message}`);
  }
  if (weeklyRes.status === 'rejected') {
    console.warn(`  [trending] 周榜失败：${(weeklyRes.reason as Error).message}`);
  }
  if (risingRes.status === 'rejected') {
    console.warn(`  [trending] 新项目口径失败：${(risingRes.reason as Error).message}`);
  }

  return {
    daily: daily.sort((a, b) => b.starsDelta - a.starsDelta).map((r, i) => ({ ...r, rank: i + 1 })),
    weekly: weekly.sort((a, b) => b.starsDelta - a.starsDelta).map((r, i) => ({ ...r, rank: i + 1 })),
    rising,
  };
}

/* ═══════════════ 「新项目」口径：GitHub Search API ═══════════════
 *
 * 为什么需要它：官方日榜是「**今天**涨得最多的 13 个」——单日爆发力口径。
 * 一个持续每天涨 200 多星的项目完全可能天天进不去（实测 KnifeLemon/Filee：
 * 建仓 19 天 4345 星、日均 229，日榜前 13 里始终没有它）。
 * 所以要看「早期冒头」，得换个切面：**刚建仓、总量还不大、但长得快**。
 *
 * 口径：建仓 ≤N 天、星数 ≥M、非 fork，按「日均星」排序。
 * 日均星 = 总星 ÷ 建仓天数，它是增速的**代理指标**——GitHub 不提供历史 star 曲线，
 * 这是不建台账就能拿到的最接近「最近涨得快」的量。二期可改为自建台账算真实 7 日增量。
 *
 * 两路取样缺一不可：
 *   - 30 天 / ≥300 星：建仓两三周、已经有人看的
 *   - 7 天 / ≥100 星：刚出生就起量的（天龄短、总量低，按总星排根本进不了前 200）
 * 只取一路会系统性漏掉后者。
 */

const SEARCH_API = 'https://api.github.com/search/repositories';
const RISING_LIMIT = 60;
/**
 * 同一个 owner 在本期最多占几个位次。
 *
 * 实测坑：`storytold` 一个组织在 30 天内建了 14 个「clean-room 重写 XX 软件」的仓，
 * 按日均星排能占掉前 18 里的 8 个——榜单会变成它的作品集。
 * 这里**不删数据**（宽松口径不变），只是限制单家霸屏，把位次让给别的项目；
 * 同时把「同组织 N 仓」作为信号标在卡片上，是不是刷的一眼能看出来。
 */
const MAX_PER_OWNER = 3;
const OWNER_FLAG_THRESHOLD = 3;

const RISING_QUERIES = [
  { days: 30, minStars: 300, pages: 2, label: '建仓 30 天内 / ≥300 星' },
  { days: 7, minStars: 100, pages: 1, label: '建仓 7 天内 / ≥100 星' },
];

interface GhSearchItem {
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  created_at: string;
  archived: boolean;
  disabled: boolean;
}

/**
 * Search API 的鉴权头。
 * CI 里 `GITHUB_TOKEN` 是自动注入的（无需配置），限额从匿名的 10 次/分提到 30 次/分；
 * 本地没这个变量也能跑，只是慢一点。
 */
function searchHeaders(): Record<string, string> {
  const token = (process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? '').trim();
  const headers: Record<string, string> = { accept: 'application/vnd.github+json' };
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

/** 走代理时用 curl（Node fetch 不读系统代理），否则用公共 fetchJson */
async function fetchSearchJson(
  url: string,
): Promise<{ items?: GhSearchItem[]; total_count?: number; message?: string }> {
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  const headers = searchHeaders();
  if (proxy) return JSON.parse(await fetchViaCurl(url, proxy, headers)) as { items?: GhSearchItem[] };
  return fetchJson<{ items?: GhSearchItem[]; total_count?: number; message?: string }>(url, {
    timeoutMs: 30_000,
    headers,
  });
}

export async function collectRisingRepos(nowMs = Date.now()): Promise<TrendingRepo[]> {
  const byId = new Map<string, TrendingRepo>();
  let requests = 0;

  for (const spec of RISING_QUERIES) {
    const since = beijingDayKey(new Date(nowMs - spec.days * 86400 * 1000).toISOString());
    const q = `created:>${since} stars:>=${spec.minStars} fork:false`;

    for (let page = 1; page <= spec.pages; page++) {
      const url = `${SEARCH_API}?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=100&page=${page}`;
      let data: { items?: GhSearchItem[]; message?: string };
      try {
        data = await fetchSearchJson(url);
        requests++;
      } catch (err) {
        console.warn(`  [rising] ${spec.label} 第 ${page} 页失败：${(err as Error).message}`);
        break;
      }

      // Search API 的限流/参数错误也是 HTTP 200 + message 字段，必须显式判掉，
      // 否则会静默写出一张空榜，看起来像「今天没有新项目」
      if (data.message) {
        console.warn(`  [rising] ${spec.label} 第 ${page} 页被拒：${data.message}`);
        break;
      }

      const items = data.items ?? [];
      for (const it of items) {
        if (it.archived || it.disabled) continue;
        if (!/^[\w.-]+\/[\w.-]+$/.test(it.full_name)) continue;
        // 宽松口径：只要有描述就收。刷星仓不少，但「要不要看」交给页面上的标签和用户判断，
        // 不做主观质量筛选——误杀一个真项目，比多看几个垃圾仓代价大。
        const description = clean(it.description ?? '');
        if (!description) continue;

        const createdMs = Date.parse(it.created_at);
        if (!Number.isFinite(createdMs) || createdMs > nowMs) continue;
        const ageDays = Math.max(1, (nowMs - createdMs) / 86400000);
        const id = `github:${it.full_name}`;
        if (byId.has(id)) continue;

        byId.set(id, {
          id,
          fullName: it.full_name,
          url: it.html_url,
          description,
          language: it.language,
          stars: it.stargazers_count,
          forks: it.forks_count,
          starsDelta: 0, // 这个口径没有「区间增量」，只有日均，见 starsPerDay
          starsPerDay: Math.round(it.stargazers_count / ageDays),
          createdAt: new Date(createdMs).toISOString().slice(0, 10),
          ageDays: Math.round(ageDays),
          rank: 0, // 排序后再填
          aiRelated: AI_RE.test(`${it.full_name} ${description}`),
        });
      }

      if (items.length < 100) break;
    }
  }

  const sorted = [...byId.values()].sort(
    (a, b) => (b.starsPerDay ?? 0) - (a.starsPerDay ?? 0) || b.stars - a.stars,
  );

  // 同组织计数：既用于折叠，也作为「可疑聚集」的可见信号
  const ownerCount = new Map<string, number>();
  for (const r of sorted) {
    const owner = r.fullName.split('/')[0].toLowerCase();
    ownerCount.set(owner, (ownerCount.get(owner) ?? 0) + 1);
  }

  const taken = new Map<string, number>();
  const rows: TrendingRepo[] = [];
  let folded = 0;
  for (const r of sorted) {
    if (rows.length >= RISING_LIMIT) break;
    const owner = r.fullName.split('/')[0].toLowerCase();
    const used = taken.get(owner) ?? 0;
    if (used >= MAX_PER_OWNER) {
      folded++;
      continue;
    }
    taken.set(owner, used + 1);
    const total = ownerCount.get(owner) ?? 1;
    rows.push(total >= OWNER_FLAG_THRESHOLD ? { ...r, sameOwner: total } : r);
  }

  console.log(
    `  [rising] 取样 ${requests} 次请求，候选 ${byId.size} 个，入选 ${rows.length} 个（同组织折叠掉 ${folded} 个）`,
  );
  if (rows.length === 0) {
    throw new Error('新项目口径没有取到任何仓库（Search API 结构或限额可能变了）');
  }
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
