/**
 * Meta Muse / Muse Spark 信源。
 *
 * 背景：Meta 的 AI 原创内容主要发在两个站——
 *   · ai.meta.com（AI 博客，Muse / Muse Spark 的技术长文都在这里）
 *   · about.fb.com（Meta Newsroom，全公司新闻稿）
 *
 * 实测 ai.meta.com 与 developer.meta.com 在本机与部分网络下完全打不开
 * （DNS 正常解析到 185.45.5.35，但连接一路超时），而 about.fb.com 的官方 RSS
 * 稳定可用。好在 Muse / Muse Spark 的重要发布都会同步到 Newsroom，
 * 所以一手源以 Newsroom feed 为准，Muse 再挂 IT之家「Muse」标签页作补充。
 *
 * 补充：Newsroom 的 RSS 只保留最近 10 条，Muse Spark 这种「半年发一版」的模型
 * 很快就会滚出 feed，所以 Muse Spark 额外用 about.fb.com 的站点地图做一次历史回填
 * （站点地图只用来发现文章 URL，发布时间仍从文章页的 article:published_time 取，
 * 因为 sitemap 的 lastmod 是「最后修改时间」，可能远晚于发布时间）。
 *
 * 两个产品分属两个主题（一个是「智能体产品」、一个是「底层模型」）：
 *   · Muse        —— Meta 的个人 AI 智能体 App        → AI 工作台
 *   · Muse Spark  —— Meta 超级智能实验室的旗舰大模型   → 大模型更新
 * 因此这里导出各自的 collector，只挑属于自己产品的条目，避免两个主题重复。
 */
import { fetchText } from '../lib/http';
import { parseFeedDate } from '../lib/dates';
import { parseFeed, type FeedEntry } from './rss';
import { collectFromMedia, type MediaRule } from './media';
import { classifyModelType } from './models';
import type { VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';

const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);
const inWindow = (iso: string | null, ctx: CollectContext): iso is string =>
  !!iso && !Number.isNaN(Date.parse(iso)) && Date.parse(iso) >= ctx.sinceMs;

/**
 * Meta Newsroom 的三个 feed：主 feed 覆盖全部新闻，另两个是「产品新闻 / 技术创新」分类，
 * Muse 与 Muse Spark 的公告基本都落在这两类里。三者内容有重叠，靠 URL 去重。
 */
const NEWS_FEEDS = [
  'https://about.fb.com/news/category/product-news/feed/',
  'https://about.fb.com/news/category/technology-and-innovation/feed/',
  'https://about.fb.com/news/feed/',
];

/** 用词边界匹配，免得 Museum / MuseScore 这类词被误伤 */
const MUSE_RE = /\bmuse\b/i;
/**
 * Meta 的「模型」系列：Muse Spark（旗舰多模态）与 Muse Wonder / Muse Wonder Full（视频生成）。
 * 这些是模型，归「大模型更新」主题（meta-muse-spark 信源）；
 * AI 工作台视角只留 Muse App 产品动态，所以两边都以这条正则做互斥。
 */
const MUSE_MODEL_RE = /\bmuse\s+(spark|wonder)\b/i;
const MUSE_SPARK_RE = MUSE_MODEL_RE;

/**
 * feed 缓存：两个 collector 都要读同一批 Newsroom feed，缓存 promise 可以把
 * 「并发抓取时的重复请求」也一起去掉（只发一轮）。
 */
const feedCache = new Map<string, Promise<FeedEntry[]>>();

function loadFeed(url: string, vendorId: VendorId): Promise<FeedEntry[]> {
  let pending = feedCache.get(url);
  if (!pending) {
    pending = fetchText(url)
      .then(parseFeed)
      .catch((err) => {
        console.warn(`  [${vendorId}] Newsroom feed 失败 ${url}: ${(err as Error).message}`);
        return [] as FeedEntry[];
      });
    feedCache.set(url, pending);
  }
  return pending;
}

/** 遍历三个 Newsroom feed，逐条交给 pick 判断 */
async function scanNewsroom(
  vendorId: VendorId,
  ctx: CollectContext,
  pick: (entry: FeedEntry) => boolean,
): Promise<RawItem[]> {
  const out: RawItem[] = [];
  const seen = new Set<string>();

  for (const url of NEWS_FEEDS) {
    for (const e of await loadFeed(url, vendorId)) {
      if (!e.link || seen.has(e.link)) continue;
      if (!pick(e)) continue;
      const iso = parseFeedDate(e.pubDate);
      if (!inWindow(iso, ctx)) continue;
      seen.add(e.link);
      out.push({
        vendorId,
        title: e.title,
        url: e.link,
        publishedAt: iso,
        summary: SHORT(e.description),
        lang: 'en',
      });
    }
  }

  return out;
}

/* ─────────────── Muse（个人 AI 智能体 App） ─────────────── */

/**
 * AI 工作台视角的 Muse：Meta Newsroom 里提到 Muse 的稿件。
 * 标题或摘要命中 `Muse` 即收——Newsroom 是 Meta 自家站，这里出现的 Muse 不会指别的。
 * 但「Muse Spark」的模型发布归「大模型更新」主题，这里按标题排掉，避免两边重复。
 */
export async function collectMetaMuse(ctx: CollectContext): Promise<RawItem[]> {
  return scanNewsroom('meta-muse', ctx, (e) => {
    if (MUSE_SPARK_RE.test(e.title)) return false;
    return MUSE_RE.test(`${e.title} ${e.description}`);
  });
}

/* ─────────────── Muse Spark（旗舰大模型） ─────────────── */

/** 媒体补充：中英媒体都扫。「Muse Spark」是专有名词，误报极少，所以只认标题命中 */
const SPARK_MEDIA_RULE: MediaRule = {
  vendorId: 'meta-muse-spark',
  keywords: ['Muse Spark', 'Muse Wonder'],
  matchIn: 'title',
  locale: 'both',
};

/**
 * 模型类型标签。
 * Muse Spark 被 Meta 明确以「natively multimodal」定位（原生多模态推理模型），
 * 但发布标题里通常不会出现「多模态」字样，直接跑关键词分类会落到「大语言模型」，
 * 与事实不符。所以这里：只有明确是世界模型方向才归世界模型，其余一律归多模态。
 */
function museSparkTags(title: string, summary = ''): string[] {
  return classifyModelType(title, summary)[0] === 'world' ? ['world'] : ['multimodal'];
}

/* ── 站点地图历史回填（Muse Spark 专用） ── */

const SITEMAP_URL = 'https://about.fb.com/sitemap.xml';
/** 单次最多进几篇详情页，防止站点地图异常变大时拖慢整轮抓取 */
const MAX_SITEMAP_POSTS = 20;

const decodeEntities = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();

/** 文章页的真实发布时间。Newsroom 的文章都带 `article:published_time`，标题取 og:title */
async function articleMeta(url: string): Promise<{ title: string; iso: string } | null> {
  let html: string;
  try {
    html = await fetchText(url);
  } catch {
    return null;
  }
  const published = html.match(
    /<meta[^>]+property=["']article:published_time["'][^>]*content=["']([^"']+)["']/i,
  )?.[1];
  const iso = published ? parseFeedDate(published) : null;
  if (!iso) return null;

  const ogTitle = html.match(
    /<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i,
  )?.[1];
  const fromSlug = decodeURIComponent(url.replace(/\/+$/, '').split('/').pop() ?? '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { title: decodeEntities(ogTitle ?? '') || fromSlug, iso };
}

/**
 * 用站点地图按 URL slug 找出匹配的文章，再逐篇取真实发布时间。
 * 只把站点地图当「文章索引」，不用它的 lastmod 当发布时间（那是最后修改时间）。
 */
async function collectFromSitemap(
  ctx: CollectContext,
  vendorId: VendorId,
  slugRe: RegExp,
): Promise<RawItem[]> {
  let xml: string;
  try {
    xml = await fetchText(SITEMAP_URL);
  } catch (err) {
    console.warn(`  [${vendorId}] 站点地图失败: ${(err as Error).message}`);
    return [];
  }

  const candidates = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)]
    .map((m) => m[1])
    .filter((u) => slugRe.test(u))
    .slice(0, MAX_SITEMAP_POSTS);

  const out: RawItem[] = [];
  for (const url of candidates) {
    const meta = await articleMeta(url);
    if (!meta || !inWindow(meta.iso, ctx)) continue;
    out.push({
      vendorId,
      title: meta.title,
      url,
      publishedAt: meta.iso,
      lang: 'en',
    });
  }
  return out;
}

/** 官方发布：Meta Newsroom 里带「Muse Spark / Muse Wonder」的公告 + 站点地图历史回填 */
export async function collectMetaMuseSpark(ctx: CollectContext): Promise<RawItem[]> {
  const out = await scanNewsroom('meta-muse-spark', ctx, (e) =>
    MUSE_MODEL_RE.test(`${e.title} ${e.description}`),
  );
  const seen = new Set(out.map((it) => it.url));
  for (const it of await collectFromSitemap(ctx, 'meta-muse-spark', /muse-(spark|wonder)/i)) {
    if (seen.has(it.url)) continue;
    seen.add(it.url);
    out.push(it);
  }
  return out.map((it) => ({ ...it, tags: museSparkTags(it.title, it.summary ?? '') }));
}

/** 媒体补充：科技媒体里的 Muse Spark / Muse Wonder 报道，同样打模型类型标签 */
export async function collectMetaMuseSparkMedia(ctx: CollectContext): Promise<RawItem[]> {
  const items = await collectFromMedia(SPARK_MEDIA_RULE, ctx);
  return items.map((it) => ({ ...it, tags: museSparkTags(it.title, it.summary ?? '') }));
}
