/**
 * 媒体关键词聚合信源 —— 「官网抓不到，就换个来源」的兜底策略。
 *
 * 有些厂商根本给不出可抓的公开更新入口：
 *   火山引擎「豆包」公告页、doubao.com/work、ai.eastmoney.com 都是纯前端渲染；
 *   微信公众号没有公开的文章列表接口（profile_ext 需要微信客户端 cookie，
 *   搜狗微信有反爬），拿不到「账号 → 历史文章」这条链路。
 *
 * 对这类厂商改走「科技媒体检索」：抓一批实测稳定可访问的国内科技媒体 RSS，
 * 按厂商关键词过滤出相关条目。代价是二手来源、时效略滞后；
 * 好处是终于能覆盖上，且不依赖和反爬对抗。
 *
 * 新增厂商：在 lib/catalog.ts 加厂商 → lib/source-status.ts 加状态 →
 * registry.ts 里用 collectFromMedia 挂一条规则即可。
 */
import { fetchText } from '../lib/http';
import { parseFeed } from './rss';
import { parseFeedDate } from '../lib/dates';
import type { VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';
import type { FeedEntry } from './rss';

export interface MediaFeed {
  /** 媒体名，会写进条目的「来源」标签 */
  label: string;
  url: string;
}

/** 实测可稳定抓取的科技媒体 RSS（对国内大厂产品动态覆盖较好） */
export const MEDIA_FEEDS: MediaFeed[] = [
  { label: '爱范儿', url: 'https://www.ifanr.com/feed' },
  { label: 'IT之家', url: 'https://www.ithome.com/rss/' },
  { label: '量子位', url: 'https://www.qbitai.com/feed' },
  { label: '雷峰网', url: 'https://www.leiphone.com/feed' },
  { label: '钛媒体', url: 'https://www.tmtpost.com/rss' },
  { label: '极客公园', url: 'https://www.geekpark.net/rss' },
  { label: 'InfoQ 中文', url: 'https://www.infoq.cn/feed' },
  { label: '新浪科技', url: 'https://rss.sina.com.cn/tech/rollnews.xml' },
  { label: '少数派', url: 'https://sspai.com/feed' },
];

/**
 * 媒体里常见的「栏目化」稿件：早报 / 早知道 / 盘点 / 造物 这类一条带过 N 条资讯，
 * 或者主题根本不是产品更新的固定专栏。命中关键词也只是顺带提一句，放进竞品看板就是噪音。
 */
const COLUMN_RE =
  /(早报|晚报|日报|周报|早知道|快讯|盘点|一览|速览|汇总|一周|每周|每日|造物|上新|播报|前瞻|榜单|荐读|圆桌|图赏|视频号)/;

const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * 一次抓取里同一批媒体只会被扫一遍，但可能同时服务多家厂商
 * （例如豆包和妙想都要读这几个 feed）。这里做进程内缓存，避免重复请求。
 */
const feedCache = new Map<string, FeedEntry[]>();

async function loadFeed(feed: MediaFeed, vendorId: VendorId): Promise<FeedEntry[] | null> {
  const cached = feedCache.get(feed.url);
  if (cached) return cached;
  try {
    const entries = parseFeed(await fetchText(feed.url));
    feedCache.set(feed.url, entries);
    return entries;
  } catch (err) {
    // 单个媒体源挂掉不影响整个厂商
    console.warn(`  [${vendorId}] 媒体源失败 ${feed.label}: ${(err as Error).message}`);
    return null;
  }
}

export interface MediaRule {
  vendorId: VendorId;
  /** 标题或摘要命中任意一个即视为该厂商相关 */
  keywords: string[];
  /** 命中则丢弃，用来排掉已知的噪音（例如同看板里的兄弟品牌） */
  exclude?: RegExp;
}

/**
 * 扫一遍全部媒体源，按规则挑出某个厂商的条目。
 * 用「来源 URL」跨媒体去重——同一篇稿子常被多家转载。
 */
export async function collectFromMedia(rule: MediaRule, ctx: CollectContext): Promise<RawItem[]> {
  const out: RawItem[] = [];
  const seen = new Set<string>();

  for (const feed of MEDIA_FEEDS) {
    const entries = await loadFeed(feed, rule.vendorId);
    if (!entries) continue;

    for (const e of entries) {
      if (!e.link || seen.has(e.link)) continue;
      if (COLUMN_RE.test(e.title)) continue;
      if (rule.exclude?.test(e.title)) continue;

      const haystack = `${e.title} ${e.description}`;
      if (!rule.keywords.some((k) => haystack.includes(k))) continue;

      const iso = parseFeedDate(e.pubDate);
      if (!iso) continue;
      const ts = Date.parse(iso);
      if (Number.isNaN(ts) || ts < ctx.sinceMs) continue;

      seen.add(e.link);
      out.push({
        vendorId: rule.vendorId,
        title: e.title,
        url: e.link,
        publishedAt: iso,
        summary: SHORT(e.description),
        lang: 'zh',
        sourceName: feed.label,
      });
    }
  }

  return out;
}
