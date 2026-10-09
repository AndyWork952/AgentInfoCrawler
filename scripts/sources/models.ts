/**
 * 大模型更新主题的信源集合。
 *
 * 这一主题要的是「模型发版」而不是「产品公告」，所以除了各家的更新日志，
 * 还会给每条打一个「模型类型」标签（大语言模型 / 多模态 / 世界模型），
 * 让前端可以按类型筛。分类只做关键词启发——宁可少标也不要乱标。
 *
 * 三家海外头部（OpenAI / Anthropic / Google）复用它们在「超级智能体」下的同一份
 * 官方源，只是换一个主题挂在「模型公告」下，两边关注的点不同但抓的是同一个 feed。
 */
import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import type { VendorId } from '../../lib/types';
import { fetchText } from '../lib/http';
import { parseDate, partsToIso, parseFeedDate, beijingIso } from '../lib/dates';
import { parseFeed } from './rss';
import { collectFromMedia, type MediaRule } from './media';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** 「2026-8-19」这种不补零的日期 id → 北京时间当天零点 */
function ymdToIso(y: string | number, m: string | number, d: string | number): string {
  return beijingIso(+y, +m, +d, 0, 0);
}

/** 从 `YYYY-M-D` 形式的 id 得到发布时间（容忍尾部去重后缀 `-2`），非日期返回 null */
function idDate(id: string): string | null {
  const m = id.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:-\d+)?$/);
  return m ? ymdToIso(m[1], m[2], m[3]) : null;
}

function inWindow(iso: string | null, ctx: CollectContext): iso is string {
  return !!iso && !Number.isNaN(Date.parse(iso)) && Date.parse(iso) >= ctx.sinceMs;
}

/**
 * 按标题/摘要猜模型类型，优先级：世界模型 > 多模态 > 大语言模型。
 * 只在标题和摘要里找，不去翻正文——正文里的「视频」可能只是举例，容易误判。
 */
export function classifyModelType(title: string, summary = ''): string[] {
  const t = `${title} ${summary}`.toLowerCase();
  if (
    /世界模型|world\s*model|spatial intelligence|空间智能|world\s*labs|genie|世界生成|三维世界|3d 世界/.test(
      t,
    )
  ) {
    return ['world'];
  }
  if (
    /多模态|multimodal|omni|vision|visual|视觉|图像|图片|画质|video|视频|语音|音频|audio|speech|音乐|music|vlm|tts|文生图|图像生成|text-to-image|image generation/.test(
      t,
    )
  ) {
    return ['multimodal'];
  }
  return ['llm'];
}

/** 从详情页拿发布日期：meta > time[datetime] > JSON-LD > 正文首段可见日期 */
async function detailDate(url: string): Promise<string | null> {
  let html: string;
  try {
    html = await fetchText(url);
  } catch {
    return null;
  }
  const meta = html.match(
    /<meta[^>]+(?:property|name)=["'](?:article:published_time|datePublished|pubdate)["'][^>]*content=["']([^"']+)["']/i,
  )?.[1];
  if (meta) {
    const iso = parseFeedDate(meta);
    if (iso) return iso;
  }
  const timeAttr = html.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1];
  if (timeAttr) {
    const iso = parseFeedDate(timeAttr);
    if (iso) return iso;
  }
  const ld = html.match(/"datePublished"\s*:\s*"([^"]+)"/);
  if (ld) {
    const iso = parseFeedDate(ld[1]);
    if (iso) return iso;
  }
  // 兜底：不少博客（Trae / World Labs / Kimi 等）没有 meta/time 标签，
  // 日期就明晃晃印在正文头部。取正文前 1200 字里的第一处日期。
  const text = clean(cheerio.load(html)('body').text()).slice(0, 1200);
  const parts = parseDate(text);
  return parts ? partsToIso(parts) : null;
}

/** 通用「博客列表 → 逐篇取详情页日期」 */
async function collectBlog(
  ctx: CollectContext,
  opts: {
    vendorId: VendorId;
    listUrl: string;
    /** 匹配文章链接（返回 href 或 null 表示不收） */
    matchLink: (href: string) => string | null;
    /** 取标题 */
    pickTitle: ($: CheerioAPI, $a: ReturnType<CheerioAPI>) => string;
    /** 列表里若自带日期可直接返回，免去详情页 */
    pickListDate?: ($: CheerioAPI, $a: ReturnType<CheerioAPI>) => string | null;
    maxDetail: number;
  },
): Promise<RawItem[]> {
  const $ = cheerio.load(await fetchText(opts.listUrl));
  const candidates: { href: string; title: string }[] = [];
  const seen = new Set<string>();

  $('a[href]').each((_, el) => {
    const $a = $(el);
    const full = opts.matchLink(($a.attr('href') ?? '').trim());
    if (!full || seen.has(full)) return;
    const title = clean(opts.pickTitle($, $a));
    if (!title || title.length < 4) return;
    seen.add(full);
    candidates.push({ href: full, title });
  });

  const out: RawItem[] = [];
  for (const c of candidates.slice(0, opts.maxDetail)) {
    const iso = await detailDate(c.href);
    if (!inWindow(iso, ctx)) continue;
    out.push({
      vendorId: opts.vendorId,
      title: c.title,
      url: c.href,
      publishedAt: iso,
      lang: 'en',
      tags: classifyModelType(c.title),
    });
  }
  return out;
}

/* ─────────────── DeepSeek ─────────────── */

/**
 * 官方 API 更新日志（Docusaurus）。
 * 结构：`<h2>时间: 2026-09-10</h2>` 记日期，`<h3>DeepSeek-V4.1-Flash 发布</h3>` 是条目。
 */
export async function collectDeepSeek(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://api-docs.deepseek.com/zh-cn/updates';
  const $ = cheerio.load(await fetchText(url));
  const out: RawItem[] = [];

  let dateIso: string | null = null;
  let pending: { title: string; iso: string | null; body: string[] } | null = null;

  const flush = () => {
    if (!pending) return;
    const { title, iso, body } = pending;
    pending = null;
    if (!iso || !inWindow(iso, ctx)) return;
    const text = body.join(' ');
    out.push({
      vendorId: 'deepseek',
      title,
      url: `${url}#${encodeURIComponent(title)}`,
      publishedAt: iso,
      summary: SHORT(text),
      lang: 'zh',
      tags: classifyModelType(title, text),
    });
  };

  $('h2, h3').each((_, el) => {
    const $el = $(el);
    const text = clean($el.text());
    const tag = ($el.prop('tagName') ?? '').toLowerCase();

    if (tag === 'h2') {
      flush();
      const d = parseDate(text);
      dateIso = d && d.precision === 'day' ? partsToIso(d) : null;
      return;
    }

    flush();
    pending = { title: text, iso: dateIso, body: [] };
    let $n = $el.next();
    while ($n.length) {
      const t = ($n.prop('tagName') ?? '').toLowerCase();
      if (/^h[1-3]$/.test(t)) break;
      const b = clean($n.text());
      if (b) pending.body.push(b);
      $n = $n.next();
    }
  });
  flush();

  return out;
}

/* ─────────────── Kimi ─────────────── */

/** 官方博客 `kimi.com/blog`：卡片的发布时间在详情页 */
export async function collectKimi(ctx: CollectContext): Promise<RawItem[]> {
  return collectBlog(ctx, {
    vendorId: 'moonshot-kimi',
    listUrl: 'https://www.kimi.com/blog/',
    matchLink: (href) => {
      const m = href.match(/^\/blog\/([a-z0-9-]+)\/?$/i);
      return m ? `https://www.kimi.com/blog/${m[1]}` : null;
    },
    pickTitle: ($, $a) => {
      const h = $a.find('h1,h2,h3,h4').first().text();
      return h || $a.text();
    },
    maxDetail: 12,
  });
}

/* ─────────────── 智谱 GLM ─────────────── */

/**
 * 官方文档站的「模型与产品发布记录」（Mintlify 文档站）。
 * 每个发布是一个 `div.update[id="2026-8-19"]`：
 *   · [data-component-part=update-label]        —— 日期按钮
 *   · [data-component-part=update-description]  —— 条目标题（如「GLM-5.3 新一代旗舰模型上线」）
 *   · [data-component-part=update-content]      —— 正文
 * 旧入口 open.bigmodel.cn/dev/updates 已 301 到文档首页，这里改用新地址。
 */
export async function collectZhipu(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://docs.bigmodel.cn/cn/update/new-releases';
  const $ = cheerio.load(await fetchText(url));
  const out: RawItem[] = [];

  $('div.update[id]').each((_, el) => {
    const $el = $(el);
    const id = ($el.attr('id') ?? '').trim();
    const iso = idDate(id);
    if (!iso || !inWindow(iso, ctx)) return;
    const title = clean($el.find('[data-component-part="update-description"]').first().text());
    if (!title) return;
    const body = clean($el.find('[data-component-part="update-content"]').first().text());
    out.push({
      vendorId: 'zhipu',
      title,
      url: `${url}#${id}`,
      publishedAt: iso,
      summary: SHORT(body),
      lang: 'zh',
      tags: classifyModelType(title, body),
    });
  });

  return out;
}

/* ─────────────── MiniMax ─────────────── */

/**
 * 官方博客 minimax.cn/blog（Next.js，但列表是服务端直出的，不用进详情页）。
 * 每张卡片是一个 `a[href="/blog/<slug>"]`，里面 `<h3>` 是标题、
 * 日期在卡片右上角的 `<span>` 里（形如 2026-08-13）。
 * 官网新闻页 /news 是纯客户端渲染，抓不到列表，所以走博客。
 */
export async function collectMiniMax(ctx: CollectContext): Promise<RawItem[]> {
  const origin = 'https://www.minimax.cn';
  const $ = cheerio.load(await fetchText(`${origin}/blog`));
  const out: RawItem[] = [];
  const seen = new Set<string>();

  $('a[href^="/blog/"]').each((_, el) => {
    const $a = $(el);
    const href = ($a.attr('href') ?? '').trim();
    if (!/^\/blog\/[a-z0-9_-]+$/i.test(href) || seen.has(href)) return;
    const title = clean($a.find('h3').first().text() || $a.find('h2').first().text());
    if (!title) return;

    let ymd: RegExpMatchArray | null = null;
    $a.find('span').each((__, s) => {
      if (ymd) return;
      const t = clean($(s).text());
      const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) ymd = m;
    });
    if (!ymd) return;
    const iso = ymdToIso(ymd[1], ymd[2], ymd[3]);
    if (!inWindow(iso, ctx)) return;

    seen.add(href);
    out.push({
      vendorId: 'minimax',
      title,
      url: `${origin}${href}`,
      publishedAt: iso,
      lang: 'zh',
      tags: classifyModelType(title),
    });
  });

  return out;
}

/* ─────────────── 腾讯混元 ─────────────── */

/**
 * 腾讯云混元：官方产品动态文档（product/1729）早已下线、官网无可静态抓取的发布页；
 * 曾补挂的 IT之家「混元」标签页也在 2026-10 的标签重组中 404（连 /tags/混元/ 都没了）。
 * 因此改走科技媒体关键词聚合（只用产品名「混元 / Hunyuan」），再补一个模型类型标签。
 */
const HUNYUAN_MEDIA_RULE: MediaRule = {
  vendorId: 'tencent-hunyuan',
  keywords: ['混元', 'Hunyuan'],
  matchIn: 'title',
  locale: 'zh',
};

export async function collectHunyuan(ctx: CollectContext): Promise<RawItem[]> {
  const items = await collectFromMedia(HUNYUAN_MEDIA_RULE, ctx);
  return items.map((it) => ({ ...it, tags: classifyModelType(it.title, it.summary ?? '') }));
}

/* ─────────────── 百度文心 ERNIE ─────────────── */

/**
 * 官方博客（Hugo）。列表页把正文塞在客户端渲染的卡片里不好解析，
 * 但 Hugo 自带标准 RSS：`/blog/index.xml`（18 条，title/link/pubDate/description 齐全），
 * 直接吃 feed 最稳。注意 RSS 里的 link 是站内相对路径，要补成绝对地址。
 */
export async function collectErnie(ctx: CollectContext): Promise<RawItem[]> {
  const site = 'https://ernie.baidu.com';
  const xml = await fetchText(`${site}/blog/index.xml`);
  const out: RawItem[] = [];
  for (const e of parseFeed(xml)) {
    const iso = parseFeedDate(e.pubDate);
    if (!inWindow(iso, ctx)) continue;
    out.push({
      vendorId: 'baidu-ernie',
      title: e.title,
      url: e.link.startsWith('http') ? e.link : `${site}${e.link}`,
      publishedAt: iso,
      summary: SHORT(e.description, 400),
      lang: 'en',
      tags: classifyModelType(e.title, e.description),
    });
  }
  return out;
}

/* ─────────────── World Labs（世界模型） ─────────────── */

/** 官方 Research & Insights。卡片标题在封面图 alt 上 */
export async function collectWorldLabs(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://www.worldlabs.ai/blog';
  const $ = cheerio.load(await fetchText(url));
  const out: RawItem[] = [];
  const seen = new Set<string>();

  $('a[href^="/blog"]').each((_, el) => {
    const $a = $(el);
    const href = ($a.attr('href') ?? '').trim();
    if (!/^\/blog\/[a-z0-9-]+$/i.test(href) || seen.has(href)) return;
    const imgAlt = clean($a.find('img').first().attr('alt') ?? '');
    const heading = clean($a.find('h1,h2,h3,h4').first().text());
    const title = heading || imgAlt;
    if (!title || title.length < 4) return;
    seen.add(href);
    out.push({
      vendorId: 'worldlabs',
      title,
      url: `https://www.worldlabs.ai${href}`,
      publishedAt: '',
      lang: 'en',
      tags: ['world'],
    });
  });

  const result: RawItem[] = [];
  for (const item of out.slice(0, 10)) {
    const iso = await detailDate(item.url);
    if (!inWindow(iso, ctx)) continue;
    result.push({ ...item, publishedAt: iso });
  }
  return result;
}

/* ─────────────── 海外三家 · 模型公告 ─────────────── */

/** OpenAI 官方 feed，只留 product 类（模型发布都在这一类） */
export async function collectOpenAiModels(ctx: CollectContext): Promise<RawItem[]> {
  const xml = await fetchText('https://openai.com/news/rss.xml');
  const out: RawItem[] = [];
  for (const e of parseFeed(xml)) {
    if (!e.categories.some((c) => c.toLowerCase() === 'product')) continue;
    if (/\bcodex\b/i.test(e.title)) continue; // Codex 归 AI 编程主题
    const iso = parseFeedDate(e.pubDate);
    if (!inWindow(iso, ctx)) continue;
    out.push({
      vendorId: 'openai',
      title: e.title,
      url: e.link,
      publishedAt: iso,
      summary: SHORT(e.description, 400),
      lang: 'en',
      tags: classifyModelType(e.title, e.description),
    });
  }
  return out;
}

/** Anthropic Newsroom（无官方 RSS，抓列表页） */
export async function collectAnthropicModels(ctx: CollectContext): Promise<RawItem[]> {
  const $ = cheerio.load(await fetchText('https://www.anthropic.com/news'));
  const out: RawItem[] = [];
  const seen = new Set<string>();

  $('a[href^="/"]').each((_, el) => {
    const $a = $(el);
    const href = ($a.attr('href') ?? '').trim();
    if (!/^\/[a-z0-9/-]+$/i.test(href) || seen.has(href)) return;
    const $h = $a.find('h2, h3, h4').first();
    if (!$h.length) return;
    const title = clean($h.text());
    if (!title) return;

    let timeText = clean($a.find('time').first().text());
    if (!timeText) {
      let $p = $a.parent();
      for (let i = 0; i < 3 && $p.length && !timeText; i++) {
        timeText = clean($p.find('time').first().text());
        $p = $p.parent();
      }
    }
    const iso = timeText ? parseFeedDate(timeText) : null;
    if (!inWindow(iso, ctx)) return;

    seen.add(href);
    out.push({
      vendorId: 'anthropic',
      title,
      url: `https://www.anthropic.com${href}`,
      publishedAt: iso,
      summary: SHORT(clean($a.find('p').first().text()), 300),
      lang: 'en',
      tags: classifyModelType(title),
    });
  });

  return out;
}

/** Google AI 博客 + DeepMind 博客 */
export async function collectGoogleModels(ctx: CollectContext): Promise<RawItem[]> {
  const feeds = ['https://blog.google/technology/ai/rss/', 'https://deepmind.google/blog/rss.xml'];
  const out: RawItem[] = [];
  const seen = new Set<string>();

  for (const feed of feeds) {
    try {
      for (const e of parseFeed(await fetchText(feed))) {
        const iso = parseFeedDate(e.pubDate);
        if (!inWindow(iso, ctx) || seen.has(e.link)) continue;
        seen.add(e.link);
        out.push({
          vendorId: 'google',
          title: e.title,
          url: e.link,
          publishedAt: iso,
          summary: SHORT(e.description, 400),
          lang: 'en',
          tags: classifyModelType(e.title, e.description),
        });
      }
    } catch (err) {
      console.warn(`  [google·模型] 子源失败 ${feed}: ${(err as Error).message}`);
    }
  }
  return out;
}
