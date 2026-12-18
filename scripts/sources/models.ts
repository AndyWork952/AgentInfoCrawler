/**
 * 大模型更新主题的信源集合。
 *
 * 这一主题要的是「模型发版 / 模型厂商动态」，所以除了各家的更新日志，
 * 还会给每条打一个「模型类型」标签（大语言模型 / 多模态 / 世界模型），
 * 让前端可以按类型筛。分类只做关键词启发——宁可少标也不要乱标。
 *
 * 三家海外头部（OpenAI / Anthropic / Google）的官方源只挂在这一主题下，
 * 采集实现见 registry.ts；它们的产品公告与模型发布不再拆成两条互相排除的信源。
 */
import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import type { VendorId } from '../../lib/types';
import { fetchText } from '../lib/http';
import { parseDate, partsToIso, parseFeedDate, beijingIso } from '../lib/dates';
import { collectFromMedia, type MediaRule } from './media';
import { classifyModelType } from './model-type';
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

/** 分类逻辑本身在 model-type.ts，这里转出去给 registry / meta 用 */
export { classifyModelType } from './model-type';

/**
 * 从详情页拿发布日期：meta > time[datetime] > JSON-LD > 正文首段可见日期。
 *
 * `scanChars` 是兜底方案的扫描长度。多数站点的日期就在正文最前面，1200 字足够；
 * 但 Kimi 这类站点的正文前面压着很长的产品导航（实测日期落在第 1373 字），
 * 需要放宽扫描范围，否则会「页面明明有日期、解析结果却是空」。
 */
async function detailDate(url: string, scanChars = 1200): Promise<string | null> {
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
  // 日期就明晃晃印在正文头部。取正文前 scanChars 字里的第一处日期。
  const text = clean(cheerio.load(html)('body').text()).slice(0, scanChars);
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
    /** 详情页兜底取日期时的正文扫描长度，见 detailDate 注释 */
    dateScanChars?: number;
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
    const iso = await detailDate(c.href, opts.dateScanChars);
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

/**
 * 官方博客。
 *
 * ⚠️ 2026-10 起 kimi.com 改版：文章列表迁到 `/en/blog`，链接形如 `/en/blog/kimi-k3-1-pro`，
 * 原先的 `/blog/<slug>` 规则一条都匹配不上，抓取静默失效（页面有更新、解析结果恒为 0）。
 * 现在两种路径都认，中英两个列表页各扫一遍再合并去重。
 *
 * 另一个坑：详情页没有 meta/time/JSON-LD，日期印在正文里，
 * 但正文前面压着整段产品导航，日期落在第 1300 字之后——默认 1200 字的扫描窗口够不到，
 * 所以这里显式放宽到 4000 字。
 */
export async function collectKimi(ctx: CollectContext): Promise<RawItem[]> {
  const results = await Promise.all(
    ['https://www.kimi.com/en/blog/', 'https://www.kimi.com/blog/'].map((listUrl) =>
      collectBlog(ctx, {
        vendorId: 'moonshot-kimi',
        listUrl,
        matchLink: (href) => {
          const m = href.match(/^\/(?:en\/)?blog\/([a-z0-9-]+)\/?$/i);
          return m ? `https://www.kimi.com/en/blog/${m[1]}` : null;
        },
        pickTitle: ($, $a) => {
          const h = $a.find('h1,h2,h3,h4').first().text();
          return h || $a.text();
        },
        maxDetail: 12,
        dateScanChars: 4000,
      }).catch((err: Error) => {
        console.warn(`  [kimi] 列表页失败 ${listUrl}: ${err.message}`);
        return [] as RawItem[];
      }),
    ),
  );

  // 两个列表页会有重合文章，按 URL 去重
  const seen = new Set<string>();
  const out: RawItem[] = [];
  for (const it of results.flat()) {
    if (seen.has(it.url)) continue;
    seen.add(it.url);
    out.push(it);
  }
  return out;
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
 * 官方博客 minimax.cn/blog（Next.js，列表服务端直出，不用进详情页）。
 *
 * ⚠️ 2026-10 起卡片结构变了，旧解析（在 `a[href^="/blog/"]` 里找 h3 和日期 span）恒为 0：
 *   · 日期 span 挪到了 `a` 外面的 `<section>` 里
 *   · 部分卡片的 href 是绝对地址（`https://www.minimax.cn/blog/...`），按 `^/blog/` 匹配会漏
 *   · slug 带数字后缀（`/blog/minimax-code-mini-app-1792650729`）
 * 现在的做法反过来：以标题 h3 为锚点，往外层找所属卡片，
 * 链接取 h3 最近的 `<a>`，日期取卡片 section 里第一个 `YYYY-MM-DD`。
 */
export async function collectMiniMax(ctx: CollectContext): Promise<RawItem[]> {
  const origin = 'https://www.minimax.cn';
  const $ = cheerio.load(await fetchText(`${origin}/blog`));
  const out: RawItem[] = [];
  const seen = new Set<string>();

  $('h3').each((_, el) => {
    const $h = $(el);
    const title = clean($h.text());
    if (!title) return;

    const href = ($h.closest('a').attr('href') ?? $h.parent().closest('a').attr('href') ?? '').trim();
    if (!/\/blog\//.test(href)) return;

    const card = $h.closest('section').length ? $h.closest('section') : $h.parent();
    let ymd: RegExpMatchArray | null = null;
    card.find('span, time').each((__, s) => {
      if (ymd) return;
      const t = clean($(s).text());
      const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) ymd = m;
    });
    if (!ymd) return;

    const iso = ymdToIso(ymd[1], ymd[2], ymd[3]);
    if (!inWindow(iso, ctx)) return;

    const url = href.startsWith('http') ? href : `${origin}${href}`;
    if (seen.has(url)) return;
    seen.add(url);

    out.push({
      vendorId: 'minimax',
      title,
      url,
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

/* ─────────────── 阶跃星辰 StepFun ─────────────── */

/**
 * 官网 /news 与详情页都是纯前端 SPA，静态抓取拿不到正文与日期。
 * 与腾讯混元同策略：科技媒体关键词聚合（「阶跃星辰 / StepFun / Step 5」），再打模型类型标签。
 */
const STEPFUN_MEDIA_RULE: MediaRule = {
  vendorId: 'stepfun',
  keywords: ['阶跃星辰', 'StepFun', 'Step 5', 'Step-5'],
  matchIn: 'title',
  locale: 'zh',
  exclude: /WorkBuddy|千问办公|TRAE/,
};

export async function collectStepFun(ctx: CollectContext): Promise<RawItem[]> {
  const items = await collectFromMedia(STEPFUN_MEDIA_RULE, ctx);
  return items.map((it) => ({ ...it, tags: classifyModelType(it.title, it.summary ?? '') }));
}

/* ─────────────── 百度文心 ERNIE ─────────────── */

/**
 * 官方博客：2026-11 官网改版后改用 `/research/` 列表页（服务端直出）。
 * 精选卡与文章卡共用 `a.article-link`，日期在 `<time datetime>`、标题在 h2/h3；
 * 站内相对链接补齐为绝对地址。
 */
export async function collectErnie(ctx: CollectContext): Promise<RawItem[]> {
  const site = 'https://ernie.baidu.com';
  // 2026-11 官网改版：旧 Hugo RSS（/blog/index.xml）已 404。新站 /research/ 服务端直出，
  // 卡片（精选 + 列表）都带 <time datetime>，标题在 h2/h3，正文摘要取自 p.description 或 data-text。
  const $ = cheerio.load(await fetchText(`${site}/research/`));
  const out: RawItem[] = [];
  $('a.article-link').each((_, el) => {
    const $a = $(el);
    const href = ($a.attr('href') ?? '').trim();
    const iso = ($a.find('time').attr('datetime') ?? '').trim();
    if (!href || !inWindow(iso, ctx)) return;

    const title = clean($a.find('h2, h3').first().text());
    if (!title) return;
    // 精选卡有 p.description；列表卡把全文塞在 data-text 属性里
    const desc = clean(
      $a.find('p.description').first().text() || $a.attr('data-text') || '',
    );

    out.push({
      vendorId: 'baidu-ernie',
      title,
      url: href.startsWith('http') ? href : `${site}${href}`,
      publishedAt: iso,
      summary: SHORT(desc, 400),
      lang: 'en',
      tags: classifyModelType(title, desc),
    });
  });
  return out;
}

/* ─────────────── xAI / Grok ─────────────── */

const MONTH_INDEX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** 「October」/「Oct 27」这类月份写法 → 月份序号，认不出来返回 null */
function monthOf(word: string): number | null {
  return MONTH_INDEX[word.slice(0, 3).toLowerCase()] ?? null;
}

/**
 * xAI 官方 API 更新日志（docs.x.ai/docs/release-notes）。
 *
 * 页面结构：`<h2>October</h2>` 是月份分组（跨年的旧分组写成 `December 2025`），
 * 每条更新是一个 grid，左列是「October 27」这样的日期标签，右列是 h3 标题 + 正文。
 * 两处拼起来才有完整日期：年份从 h2 分组推、月日在左列。
 *
 * 两个坑：
 *   1. x.ai 主站（x.ai/news）有 Cloudflare 拦截，本机实测 403、也没有 RSS，
 *      所以一手源只能用文档站；
 *   2. 最早那几条（2024 年 API 公测期）的日期标签用月份缩写（`Dec 14`），
 *      按全称匹配会得到 NaN，这里统一按前三个字母取月份。
 */
export async function collectXaiGrok(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://docs.x.ai/docs/release-notes';
  return parseXaiReleaseNotes(await fetchText(url), url, ctx);
}

/**
 * 解析逻辑单独拆出来，方便拿存量 HTML 离线验（x.ai 在部分网络下不可达，
 * 不能每次都靠「跑一遍看有没有结果」来判断解析对不对）。
 */
export function parseXaiReleaseNotes(html: string, url: string, ctx: CollectContext): RawItem[] {
  const $ = cheerio.load(html);
  const out: RawItem[] = [];

  let year: number | null = null;
  let month: number | null = null;
  let sawExplicitYear = false;

  $('h2, h3').each((_, el) => {
    const $el = $(el);
    const tag = ($el.prop('tagName') ?? '').toLowerCase();
    const text = clean($el.text());

    if (tag === 'h2') {
      const m = text.match(/^([A-Za-z]+)(?:\s+(\d{4}))?$/);
      const mi = m ? monthOf(m[1]) : null;
      if (!mi) {
        month = null;
        return;
      }
      month = mi;
      if (m?.[2]) {
        year = +m[2];
        sawExplicitYear = true;
      } else if (!sawExplicitYear) {
        // 开头那些不带年份的分组就是当年
        year = new Date(ctx.nowMs).getFullYear();
      }
      return;
    }

    // h3：标题；日期在它所属 grid 的左列
    const label = clean($el.closest('div.min-w-0').prev().text());
    const dm = label.match(/^([A-Za-z]+)\s+(\d{1,2})$/);
    const mi = dm ? monthOf(dm[1]) : null;
    if (!dm || !mi || !year) return;

    const iso = beijingIso(year, mi, +dm[2], 0, 0);
    if (!inWindow(iso, ctx)) return;

    const body = clean($el.parent().nextAll('p').first().text());
    out.push({
      vendorId: 'xai-grok',
      title: text,
      // 同一页多期，URL 带锚点才能各自独立、不被去重塌缩
      url: `${url}#${($el.attr('id') ?? '').trim() || encodeURIComponent(text)}`,
      publishedAt: iso,
      summary: SHORT(body),
      lang: 'en',
      tags: classifyModelType(text, body),
    });
  });

  return out;
}

/** Grok 的媒体补充：官方日志只覆盖 API 侧，产品向动作靠媒体兜一层 */
const GROK_MEDIA_RULE: MediaRule = {
  vendorId: 'xai-grok',
  keywords: ['Grok'],
  matchIn: 'title',
  locale: 'both',
  // 「Grok」也常作普通英文动词出现在标题里，排掉明显的非产品语境
  exclude: /grok(?:k)?ing\b(?!\s+(?:4|3|AI|Bot))/i,
};

export async function collectXaiGrokMedia(ctx: CollectContext): Promise<RawItem[]> {
  const items = await collectFromMedia(GROK_MEDIA_RULE, ctx);
  return items.map((it) => ({ ...it, tags: classifyModelType(it.title, it.summary ?? '') }));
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

/* ─────────────── 海外三家 ─────────────── */

/**
 * 海外三家的官方源现在只服务「大模型更新」一个主题（见 registry.ts），
 * 采集逻辑直接在 registry 里做，这里只保留模型类型打标能力。
 */

