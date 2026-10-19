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
import { fetchText } from '../lib/http';
import type { TrendingRepo } from '../../lib/types';
import { AI_RE } from './discovery';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DAILY_URL = 'https://github.com/trending?since=daily';
const WEEKLY_URL = 'https://github.com/trending?since=weekly';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** 「1,234」→ 1234；取不到数字时返回 0 */
function toCount(raw: string): number {
  const m = raw.replace(/,/g, '').match(/\d+/);
  return m ? Number(m[0]) : 0;
}

/** 本地走代理时必须用 curl：Node 的 fetch 不读系统代理，直连会超时 */
function fetchViaCurl(url: string, proxy: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'curl',
      ['-sL', '--max-time', '45', '-A', UA, '-x', proxy, url],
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
 * 抓当天的日榜与周榜。
 * 允许一个失败（另一个仍可写入），两个都失败才算整体失败。
 */
export async function collectGithubTrending(): Promise<{
  daily: TrendingRepo[];
  weekly: TrendingRepo[];
}> {
  const [dailyRes, weeklyRes] = await Promise.allSettled([
    collectOne(DAILY_URL, '日榜'),
    collectOne(WEEKLY_URL, '周榜'),
  ]);

  const daily = dailyRes.status === 'fulfilled' ? dailyRes.value : [];
  const weekly = weeklyRes.status === 'fulfilled' ? weeklyRes.value : [];

  if (dailyRes.status === 'rejected' && weeklyRes.status === 'rejected') {
    throw new Error(
      `日榜与周榜均抓取失败：${(dailyRes.reason as Error).message} / ${(weeklyRes.reason as Error).message}`,
    );
  }
  if (dailyRes.status === 'rejected') {
    console.warn(`  [trending] 日榜失败，仅写入周榜：${(dailyRes.reason as Error).message}`);
  }
  if (weeklyRes.status === 'rejected') {
    console.warn(`  [trending] 周榜失败，仅写入日榜：${(weeklyRes.reason as Error).message}`);
  }

  return {
    daily: daily.sort((a, b) => b.starsDelta - a.starsDelta).map((r, i) => ({ ...r, rank: i + 1 })),
    weekly: weekly.sort((a, b) => b.starsDelta - a.starsDelta).map((r, i) => ({ ...r, rank: i + 1 })),
  };
}
