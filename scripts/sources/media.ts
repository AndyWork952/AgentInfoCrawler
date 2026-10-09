/**
 * 媒体关键词聚合信源 —— 「官网抓不到 / 想看得更广」的补充来源。
 *
 * 有些厂商根本给不出可抓的公开更新入口：
 *   火山引擎「豆包」公告页、doubao.com/work、ai.eastmoney.com 都是纯前端渲染；
 *   微信公众号没有公开的文章列表接口（profile_ext 需要微信客户端 cookie，
 *   搜狗微信有反爬），拿不到「账号 → 历史文章」这条链路。
 *
 * 对这类厂商，以及「官方更新太稀疏、想看媒体怎么讲」的厂商，改走科技媒体检索：
 * 抓一批实测稳定可访问的媒体 RSS，按厂商关键词挑出相关条目。
 * 代价是二手来源、时效略滞后；好处是覆盖面明显变宽，且不依赖和反爬对抗。
 *
 * 精准度靠三条约束：
 *   1. 关键词只用「产品名」不要用「公司名」（「OpenAI」会捞到一堆公司新闻，「ChatGPT」不会）；
 *   2. `matchIn: 'title'` 只认标题命中，避免摘要里顺带提一句的稿件混进来；
 *   3. 过滤掉「早报 / 盘点」栏目稿与「一条串 N 件事」的拼盘稿。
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
  lang: 'zh' | 'en';
}

/** 实测可稳定抓取的国内科技媒体 RSS（对国内大厂产品动态覆盖较好） */
export const MEDIA_FEEDS: MediaFeed[] = [
  { label: '爱范儿', url: 'https://www.ifanr.com/feed', lang: 'zh' },
  { label: 'IT之家', url: 'https://www.ithome.com/rss/', lang: 'zh' },
  { label: '量子位', url: 'https://www.qbitai.com/feed', lang: 'zh' },
  { label: '雷峰网', url: 'https://www.leiphone.com/feed', lang: 'zh' },
  { label: '钛媒体', url: 'https://www.tmtpost.com/rss', lang: 'zh' },
  { label: '极客公园', url: 'https://www.geekpark.net/rss', lang: 'zh' },
  { label: 'InfoQ 中文', url: 'https://www.infoq.cn/feed', lang: 'zh' },
  { label: '新浪科技', url: 'https://rss.sina.com.cn/tech/rollnews.xml', lang: 'zh' },
  { label: '少数派', url: 'https://sspai.com/feed', lang: 'zh' },
];

/** 海外科技媒体的 AI 频道 RSS（给 ChatGPT / Claude / Gemini 这类海外厂商补英文一手报道） */
export const MEDIA_FEEDS_EN: MediaFeed[] = [
  { label: 'TechCrunch', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', lang: 'en' },
  { label: 'The Verge', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', lang: 'en' },
  { label: 'Ars Technica', url: 'https://arstechnica.com/ai/feed/', lang: 'en' },
  { label: 'Wired', url: 'https://www.wired.com/feed/tag/ai/latest/rss', lang: 'en' },
];

/**
 * 媒体里常见的「栏目化」稿件：早报 / 早知道 / 盘点 / 造物 这类一条带过 N 条资讯，
 * 或者主题根本不是产品更新的固定专栏。命中关键词也只是顺带提一句，放进竞品情报站就是噪音。
 */
const COLUMN_RE =
  /(早报|晚报|日报|周报|早知道|快讯|盘点|一览|速览|汇总|一周|每周|每日|造物|上新|播报|前瞻|榜单|荐读|圆桌|图赏|视频号)/;

/**
 * 「拼盘稿」：一条标题里用分号 / 竖线串起 N 件事（如「谷歌云发布 Gemini Agent；Manus 融资；小鹏上线 Robotaxi」）。
 * 这类稿件里命中的厂商往往只是被顺带提一句，不是稿件主角，对竞品情报站是噪音。
 * 判据：标题里的分隔符 ≥ 2 个（正常标题极少出现两个以上）。
 */
function isRoundup(title: string): boolean {
  return (title.match(/[；;｜|]/g)?.length ?? 0) >= 2;
}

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
  /** 标题（或标题+摘要）命中任意一个即视为该厂商相关。只用产品名，别用公司名 */
  keywords: string[];
  /** 命中则丢弃，用来排掉已知的噪音（例如同一情报站里的兄弟品牌） */
  exclude?: RegExp;
  /**
   * 关键词命中范围：
   *   title = 只认标题（精确，误报少）
   *   both  = 标题 + 摘要（召回高，但摘要里顺带一提的稿件会被误收，默认）
   */
  matchIn?: 'title' | 'both';
  /** 用哪一批媒体源：zh=国内媒体，en=海外媒体，both=两批都扫 */
  locale?: 'zh' | 'en' | 'both';
}

/**
 * 扫一遍媒体源，按规则挑出某个厂商的条目。
 * 用「来源 URL」跨媒体去重——同一篇稿子常被多家转载。
 */
export async function collectFromMedia(rule: MediaRule, ctx: CollectContext): Promise<RawItem[]> {
  const out: RawItem[] = [];
  const seen = new Set<string>();
  const matchIn = rule.matchIn ?? 'both';
  const locale = rule.locale ?? 'zh';
  const feeds =
    locale === 'en' ? MEDIA_FEEDS_EN : locale === 'both' ? [...MEDIA_FEEDS, ...MEDIA_FEEDS_EN] : MEDIA_FEEDS;

  for (const feed of feeds) {
    const entries = await loadFeed(feed, rule.vendorId);
    if (!entries) continue;

    for (const e of entries) {
      if (!e.link || seen.has(e.link)) continue;
      if (COLUMN_RE.test(e.title)) continue;
      if (isRoundup(e.title)) continue;
      if (rule.exclude?.test(e.title)) continue;

      const haystack = matchIn === 'title' ? e.title : `${e.title} ${e.description}`;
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
        lang: feed.lang,
        sourceName: feed.label,
      });
    }
  }

  return out;
}
