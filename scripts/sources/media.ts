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
import { fetchText, fetchJson, postJson } from '../lib/http';
import { parseFeed } from './rss';
import { parseFeedDate } from '../lib/dates';
import type { TopicId, VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';
import type { FeedEntry } from './rss';
import { classifyMediaModelType } from './model-type';

export interface MediaFeed {
  /** 媒体名，会写进条目的「来源」标签 */
  label: string;
  url: string;
  lang: 'zh' | 'en';
  /**
   * 加载方式，默认 rss。
   * Readhub 没有 RSS，只有公开 JSON 接口；36氪 的 RSS 已全线撤下
   * （所有 feed 路径都返回首页空壳），只能走官方网关的 POST JSON 接口。两者各单列一种。
   */
  kind?: 'rss' | 'readhub' | '36kr';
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
  // 开源中国偏开发 / 开源，对「AI 编程」「大模型更新」的开源动态补充较好
  { label: '开源中国', url: 'https://www.oschina.net/news/rss', lang: 'zh' },
  // Readhub 是科技资讯聚合器，没有 RSS、只有公开 JSON 接口（见下方 loadReadhub）
  { label: 'Readhub', url: 'https://api.readhub.cn/news', lang: 'zh', kind: 'readhub' },
  // 36氪的 RSS 已全线撤下，改走官方网关 POST 接口取「24 小时热榜」（见下方 load36kr）
  {
    label: '36氪',
    url: 'https://gateway.36kr.com/api/mis/nav/home/nav/rank/hot',
    lang: 'zh',
    kind: '36kr',
  },
];

/** 海外科技媒体的 AI 频道 RSS（给 ChatGPT / Claude / Gemini 这类海外厂商补英文一手报道） */
export const MEDIA_FEEDS_EN: MediaFeed[] = [
  { label: 'TechCrunch', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', lang: 'en' },
  { label: 'The Verge', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', lang: 'en' },
  { label: 'Ars Technica', url: 'https://arstechnica.com/ai/feed/', lang: 'en' },
  { label: 'Wired', url: 'https://www.wired.com/feed/tag/ai/latest/rss', lang: 'en' },
  // TechRadar 综合科技源（非纯 AI 频道，靠关键词过滤，命中偏少但能覆盖消费级 AI 产品）
  { label: 'TechRadar', url: 'https://www.techradar.com/feeds.xml', lang: 'en' },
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
 *
 * 缓存的是「进行中的 Promise」而不是最终结果：信源在 crawl.ts 里是 Promise.all 并发跑的，
 * 若只缓存结果，8 家厂商会同时发起 8 次请求（一个挂掉的源就被超时重试 8 遍）。
 * 共享同一个 Promise 才能让它们真正只请求一次，失败也一并缓存。
 */
const feedCache = new Map<string, Promise<FeedEntry[] | null>>();

/** Readhub 公开 JSON 接口的响应形状（只声明用得到的字段） */
interface ReadhubResponse {
  data?: {
    title?: string;
    summary?: string;
    url?: string;
    siteName?: string;
    language?: string;
    publishDate?: string;
  }[];
}

/**
 * Readhub 没有 RSS，只有 JSON 接口。
 * 注意：它返回的是「最新一批综合科技资讯」（约 20 条），并非独立 AI 频道——
 * 这里只做格式转换，是否属于某厂商仍由上层关键词规则决定。
 */
async function loadReadhub(feed: MediaFeed): Promise<FeedEntry[]> {
  const json = await fetchJson<ReadhubResponse>(feed.url);
  // 标题里常带零宽连字符 / BOM，展示时会变成看不见的脏字符，先剥掉
  const stripInvisible = (s: string) => s.replace(/[\u200b-\u200d\ufeff]/g, '').trim();
  return (json.data ?? [])
    .filter((it) => it.title && it.url)
    .map((it) => ({
      title: stripInvisible(it.title!),
      link: it.url!.trim(),
      pubDate: it.publishDate ?? '',
      description: (it.summary ?? '').trim(),
      categories: [],
    }));
}

/** 36氪网关 hot 接口的响应形状（只声明用得到的字段） */
interface Kr36Response {
  code?: number;
  data?: {
    hotRankList?: {
      itemId?: number;
      templateMaterial?: { widgetTitle?: string; publishTime?: number };
    }[];
  };
}

/**
 * 36氪官方 RSS 已全部下线，改走网关的「24 小时热榜」POST 接口（实测无需签名）。
 *
 * 三个要点：
 *   1. 热榜没有摘要、只有标题，所以 description 留空（卡片会自然省略摘要行）；
 *   2. 时间取 publishTime（毫秒）——它是稿件发布时间，不是「上榜时间」，
 *      用上榜时间会让旧稿反复重回窗口；
 *   3. 接口返回全站热点（非 AI 垂直），是否属于某厂商仍由上层关键词规则决定；
 *      上面的 COLUMN_RE 与 isRoundup 两道过滤能挡掉「8点1氪」这类拼盘早报。
 */
async function load36kr(feed: MediaFeed): Promise<FeedEntry[]> {
  const json = await postJson<Kr36Response>(feed.url, {
    partner_id: 'wap',
    param: { siteId: 1, platformId: 2 },
    timestamp: Date.now(),
  });

  const out: FeedEntry[] = [];
  for (const it of json.data?.hotRankList ?? []) {
    const title = (it.templateMaterial?.widgetTitle ?? '').trim();
    const ts = it.templateMaterial?.publishTime;
    if (!title || !it.itemId || !ts) continue;
    out.push({
      title,
      link: `https://36kr.com/p/${it.itemId}`,
      pubDate: new Date(ts).toISOString(),
      description: '',
      categories: [],
    });
  }
  return out;
}

function loadFeed(feed: MediaFeed, vendorId: VendorId): Promise<FeedEntry[] | null> {
  const cached = feedCache.get(feed.url);
  if (cached) return cached;

  const task = (async (): Promise<FeedEntry[] | null> => {
    try {
      return feed.kind === 'readhub'
        ? await loadReadhub(feed)
        : feed.kind === '36kr'
          ? await load36kr(feed)
          : parseFeed(await fetchText(feed.url));
    } catch (err) {
      // 单个媒体源挂掉不影响整个厂商；失败也进缓存，同一轮里不再重试
      console.warn(`  [${vendorId}] 媒体源失败 ${feed.label}: ${(err as Error).message}`);
      return null;
    }
  })();

  feedCache.set(feed.url, task);
  return task;
}

export interface MediaRule {
  vendorId: VendorId;
  /** 标题（或标题+摘要）命中任意一个即视为该厂商相关。只用产品名，别用公司名 */
  keywords?: string[];
  /**
   * 标题必须匹配的正则。与 keywords 二选一或并用：
   * 模型发布的标题是「Claude Opus 4.5」这类「品牌 + 版本号」结构，
   * 用 includes 关键词列不全，改成正则表达（复用 models.ts 的 MODEL_RELEASE_RES）。
   */
  includeRe?: RegExp;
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
  /**
   * 条目级主题覆盖（写进 RawItem.topicId）。
   * 给「模型厂商」的媒体规则标 llm-update：官方更新稀疏的国产模型，
   * 媒体报道是主要消息来源，条目应落「大模型更新」而不是缺省的「AI 工作台」。
   */
  topicId?: TopicId;
  /**
   * 只扫指定的媒体源（按 label 精确匹配，如 ['36氪']）。
   *
   * 用于「某个源独家覆盖某类厂商」的精准补充：36氪热榜里的 AI 报道大多是海外大模型厂商
   * （Claude / Gemini / Codex / Muse），但海外厂商默认只扫英文源，会系统性漏掉它们。
   * 靠这个字段把它们单独接上 36氪，而不必把一堆中文源整个灌给海外厂商。
   */
  only?: string[];
  /** 来源标签显示名；缺省按 locale 取「科技媒体 / 海外媒体」 */
  label?: string;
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
  const feeds = (
    locale === 'en' ? MEDIA_FEEDS_EN : locale === 'both' ? [...MEDIA_FEEDS, ...MEDIA_FEEDS_EN] : MEDIA_FEEDS
  ).filter((f) => !rule.only || rule.only.includes(f.label));

  for (const feed of feeds) {
    const entries = await loadFeed(feed, rule.vendorId);
    if (!entries) continue;

    for (const e of entries) {
      if (!e.link || seen.has(e.link)) continue;
      if (COLUMN_RE.test(e.title)) continue;
      if (isRoundup(e.title)) continue;
      if (rule.exclude?.test(e.title)) continue;

      const haystack = matchIn === 'title' ? e.title : `${e.title} ${e.description}`;
      if (rule.keywords && !rule.keywords.some((k) => haystack.includes(k))) continue;
      if (rule.includeRe && !rule.includeRe.test(e.title)) continue;

      const iso = parseFeedDate(e.pubDate);
      if (!iso) continue;
      const ts = Date.parse(iso);
      if (Number.isNaN(ts) || ts < ctx.sinceMs) continue;

      seen.add(e.link);
      // 只有「发布动作 + 具体模型版本」同时命中的稿子才带类型标签，其余留空——
      // 详见 model-type.ts 里两档严格度的说明
      const tags = classifyMediaModelType(e.title, e.description);
      out.push({
        vendorId: rule.vendorId,
        title: e.title,
        url: e.link,
        publishedAt: iso,
        summary: SHORT(e.description),
        lang: feed.lang,
        sourceName: feed.label,
        ...(tags.length ? { tags } : {}),
        ...(rule.topicId ? { topicId: rule.topicId } : {}),
      });
    }
  }

  return out;
}
