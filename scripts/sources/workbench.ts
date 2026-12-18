/**
 * AI 工作台新增厂商的采集器。
 *
 *   · 百度搭子 —— 智能云文档中心的个人版更新动态（Gatsby page-data.json 里带完整 HTML）
 *   · Manus    —— 官方 Product 博客；列表无可靠日期，进详情页用 og:image 路径里的日期
 *   · Perplexity Computer —— 官方 hub 博客里标题含 Computer 的产品稿
 *   · Kimi Work —— 帮助中心发布日志（h2 = 版本号 + 日期）
 *
 * WPS 灵犀没有稳定可抓的公开更新日志，走 registry 里的媒体关键词聚合。
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http';
import { parseDate, partsToIso, beijingIso } from '../lib/dates';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);
const inWindow = (iso: string | null, ctx: CollectContext): iso is string =>
  !!iso && !Number.isNaN(Date.parse(iso)) && Date.parse(iso) >= ctx.sinceMs;

function metaContent(html: string, key: string): string {
  const tag = html.match(new RegExp(`<meta[^>]*(?:property|name)=["']${key}["'][^>]*>`, 'i'))?.[0];
  if (!tag) return '';
  return clean(
    (tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, '&'),
  );
}

/* ─────────────── 百度搭子 ─────────────── */

const DAZI_PAGE =
  'https://cloud.baidu.com/doc/Dumate/s/cmmu7shvw';
const DAZI_PAGE_DATA =
  'https://bce.bdstatic.com/p3m/bce-doc/online/Dumate/doc/Dumate/s/page-data/cmmu7shvw/page-data.json';

/**
 * 标题形如「v1.0.102（2026/12/11 上线）」；正文在同级 h2 之间。
 * 官网是 Gatsby SPA，直接抓 HTML 几乎是空壳，改读 page-data.json 里的 markdownRemark.html。
 */
export async function collectBaiduDazi(ctx: CollectContext): Promise<RawItem[]> {
  const raw = await fetchText(DAZI_PAGE_DATA);
  const html: string = JSON.parse(raw)?.result?.data?.markdownRemark?.html ?? '';
  if (!html) return [];

  const $ = cheerio.load(html);
  const out: RawItem[] = [];

  $('h2').each((_, el) => {
    const $h = $(el);
    const heading = clean($h.text());
    const d = parseDate(heading);
    if (!d || d.precision !== 'day') return;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) return;

    const parts: string[] = [];
    let $n = $h.next();
    while ($n.length) {
      const tag = ($n.prop('tagName') ?? '').toLowerCase();
      if (/^h[1-3]$/.test(tag)) break;
      const t = clean($n.text());
      if (t) parts.push(t);
      $n = $n.next();
    }
    const body = parts.join(' ');
    // 纯「优化了众多体验问题」的小版本噪音太大，只留带实质变更说明的条目
    if (!body || /^优化了众多体验问题\.?$/.test(body)) return;

    const version = heading.match(/v?\d+(?:\.\d+)+/i)?.[0] ?? heading;
    const anchor = $h.attr('id') ? `#${$h.attr('id')}` : '';
    out.push({
      vendorId: 'baidu-dazi',
      title: `百度搭子 ${version}`,
      url: `${DAZI_PAGE}${anchor}`,
      publishedAt: iso,
      summary: SHORT(body),
      lang: 'zh',
    });
  });

  return out;
}

/* ─────────────── Kimi Work ─────────────── */

const KIMI_WORK_NOTES = 'https://www.kimi.com/help/kimi-work/release-notes';

/**
 * 帮助中心发布日志：每个版本一个 `<h2>3.2.33（2026-12-10）</h2>`，正文在同级 h2 之间。
 * 页面服务端直出，cheerio 可直接切段。
 */
export async function collectKimiWork(ctx: CollectContext): Promise<RawItem[]> {
  const $ = cheerio.load(await fetchText(KIMI_WORK_NOTES));
  const out: RawItem[] = [];

  $('h2').each((_, el) => {
    const $h = $(el);
    const heading = clean($h.text());
    const d = parseDate(heading);
    if (!d || d.precision !== 'day') return;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) return;

    const parts: string[] = [];
    let $n = $h.next();
    while ($n.length) {
      const tag = ($n.prop('tagName') ?? '').toLowerCase();
      if (/^h[1-3]$/.test(tag)) break;
      const t = clean($n.text());
      if (t) parts.push(t);
      $n = $n.next();
    }
    const body = parts.join(' ');
    if (!body) return;

    const version = heading.match(/\d+(?:\.\d+)+/)?.[0] ?? heading;
    const anchor = $h.attr('id') ? `#${$h.attr('id')}` : '';
    out.push({
      vendorId: 'kimi-work',
      title: `Kimi Work ${version}`,
      url: `${KIMI_WORK_NOTES}${anchor}`,
      publishedAt: iso,
      summary: SHORT(body),
      lang: 'zh',
    });
  });

  return out;
}

/* ─────────────── Manus ─────────────── */

const MANUS_ORIGIN = 'https://manus.im';
const MANUS_PRODUCT = `${MANUS_ORIGIN}/blog/product`;
const MAX_MANUS_POSTS = 40;

/** 从 og:image 路径 `/2026/09/28/` 或正文里的英文日期取发布时间 */
function manusPublished(html: string): string | null {
  const fromPath = html.match(/\/materials\/(20\d{2})\/(\d{2})\/(\d{2})\//);
  if (fromPath) return beijingIso(+fromPath[1], +fromPath[2], +fromPath[3], 0, 0);
  const meta = metaContent(html, 'article:published_time') || metaContent(html, 'og:image');
  if (meta) {
    const fromMeta = meta.match(/(20\d{2})\/(\d{2})\/(\d{2})/);
    if (fromMeta) return beijingIso(+fromMeta[1], +fromMeta[2], +fromMeta[3], 0, 0);
  }
  const d = parseDate(cheerio.load(html)('body').text().slice(0, 800));
  return d && d.precision === 'day' ? partsToIso(d) : null;
}

/**
 * Product 博客是 Next.js：`<a href>` 经常不在可解析 DOM 里，但 RSC payload
 * 里有完整 `/blog/<slug>` 路径。用正则抽 slug，再进详情页取日期与标题。
 */
export async function collectManus(ctx: CollectContext): Promise<RawItem[]> {
  const html = await fetchText(MANUS_PRODUCT);
  const hrefs: string[] = [];
  const skip = new Set(['product', 'blog', 'company', 'engineering', 'customer-stories']);
  for (const m of html.matchAll(/\/blog\/([a-z0-9-]+)/gi)) {
    const slug = m[1].toLowerCase();
    if (skip.has(slug)) continue;
    const href = `/blog/${slug}`;
    if (!hrefs.includes(href)) hrefs.push(href);
  }

  // RSC 里的 slug 顺序不一定按时间，先取一批详情再按窗口过滤，不能靠「连续出窗就停」
  const out: RawItem[] = [];
  for (const href of hrefs.slice(0, MAX_MANUS_POSTS)) {
    let page: string;
    try {
      page = await fetchText(`${MANUS_ORIGIN}${href}`);
    } catch {
      continue;
    }
    const iso = manusPublished(page);
    if (!inWindow(iso, ctx)) continue;
    const title = metaContent(page, 'og:title') || href.replace('/blog/', '');
    out.push({
      vendorId: 'manus',
      title,
      url: `${MANUS_ORIGIN}${href}`,
      publishedAt: iso,
      summary: SHORT(metaContent(page, 'og:description'), 300),
      lang: 'en',
    });
  }

  return out;
}

/* ─────────────── Perplexity Computer ─────────────── */

const PPLX_BLOG = 'https://www.perplexity.ai/hub/blog';
const MAX_PPLX_POSTS = 20;

/**
 * hub 博客在部分网络下会直接失败；能通时从列表 / RSC 里抽 Computer 相关 slug，
 * 进详情页读 meta。列表失败时至少试官方首发文。
 */
export async function collectPerplexityComputer(ctx: CollectContext): Promise<RawItem[]> {
  const hrefs: string[] = [];
  try {
    const html = await fetchText(PPLX_BLOG);
    for (const m of html.matchAll(/\/hub\/blog\/([a-z0-9-]+)/gi)) {
      const slug = m[1];
      if (!/computer/i.test(slug)) continue;
      const path = `/hub/blog/${slug}`;
      if (!hrefs.includes(path)) hrefs.push(path);
    }
  } catch (err) {
    console.warn(`  [perplexity-computer] 博客列表失败: ${(err as Error).message}`);
  }
  if (!hrefs.includes('/hub/blog/introducing-perplexity-computer')) {
    hrefs.unshift('/hub/blog/introducing-perplexity-computer');
  }

  const out: RawItem[] = [];
  for (const path of hrefs.slice(0, MAX_PPLX_POSTS)) {
    let detail: string;
    try {
      detail = await fetchText(`https://www.perplexity.ai${path}`);
    } catch {
      continue;
    }
    const published =
      metaContent(detail, 'article:published_time') ||
      metaContent(detail, 'og:updated_time') ||
      (() => {
        const d = parseDate(cheerio.load(detail)('body').text().slice(0, 1200));
        return d && d.precision === 'day' ? partsToIso(d) : '';
      })();
    if (!published) continue;
    const iso = Number.isNaN(Date.parse(published))
      ? null
      : new Date(published).toISOString();
    if (!inWindow(iso, ctx)) continue;

    const title = metaContent(detail, 'og:title') || path.split('/').pop() || 'Perplexity Computer';
    if (!/computer/i.test(title) && !/computer/i.test(path)) continue;

    out.push({
      vendorId: 'perplexity-computer',
      title,
      url: `https://www.perplexity.ai${path}`,
      publishedAt: iso,
      summary: SHORT(metaContent(detail, 'og:description'), 300),
      lang: 'en',
    });
  }

  return out;
}
