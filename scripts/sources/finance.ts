/**
 * 「财务 AI」信源 —— 财务 / 费控 / 月结 / ERP 方向的 AI 工作台。
 *
 * 这个主题的产品有个共同点：官网更新页几乎都不是标准化 feed（要么是营销式资源中心，
 * 要么是 Next.js 前端渲染的 changelog），逐个定制解析的成本远高于收益。
 * 所以这里只提供两种通用采集方式：
 *   feed  能拿到 RSS/Atom 的（WordPress 博客类），直接读 feed，最稳
 *   list  只有列表页的：按 href 正则圈定文章链接，再往上找最近的日期文本
 *
 * 只认「能解析出日期」的条目：财务类站点常有大量没有日期的营销卡，
 * 拿不到日期就无法判定是否落在窗口内，宁可漏掉也不臆造发布时间。
 */
import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { fetchText } from '../lib/http';
import { parseDate, parseFeedDate, partsToIso } from '../lib/dates';
import type { VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * 列表卡片的标题：标题元素 > title 属性 > 链接文本。
 * 直接取链接文本会把整张卡（含摘要、日期）都卷进来（每刻的卡片就是这样），
 * 所以优先找卡内的标题元素。
 */
function linkTitle($: CheerioAPI, el: Parameters<CheerioAPI>[0]): string {
  const $a = $(el);
  const heading = clean($a.find('h1,h2,h3,h4,h5,.title').first().text());
  const raw = heading || clean($a.attr('title') ?? '') || clean($a.text());
  return raw.slice(0, 120);
}

/** 详情页里的发布时间：JSON-LD 的 datePublished / og:article:published_time / <time datetime> */
function detailDate(html: string): string | null {
  const raw =
    html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] ??
    html.match(/article:published_time["']\s+content=["']([^"']+)/)?.[1] ??
    html.match(/<time[^>]+datetime=["']([^"']+)/)?.[1] ??
    html.match(/"publishedAt"\s*:\s*"([^"]+)"/)?.[1];
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? parseFeedDate(raw) : new Date(ts).toISOString();
}

/** 标题：列表页的链接文本太短时，退回详情页 og:title */
function detailTitle(html: string): string {
  const t = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)/i)?.[1];
  return clean(t ?? '');
}

/** 列表页拿不到日期时，进详情页取发布时间（最多看 limit 篇，控制请求数） */
export function collectFinanceDetail(
  vendorId: VendorId,
  spec: FinanceListSpec,
  lang: 'zh' | 'en',
): (ctx: CollectContext) => Promise<RawItem[]> {
  return async (ctx) => {
    const $ = cheerio.load(await fetchText(spec.url));
    const seen = new Set<string>();
    const candidates: { href: string; title: string }[] = [];

    for (const el of $('a[href]').toArray()) {
      if (candidates.length >= (spec.limit ?? 12)) break;
      const $a = $(el);
      const href = ($a.attr('href') ?? '').trim();
      if (!href || !spec.href.test(href) || seen.has(href)) continue;
      const title = linkTitle($, el);
      if (title.length < 6) continue;
      seen.add(href);
      candidates.push({ href, title });
    }

    const out: RawItem[] = [];
    for (const c of candidates) {
      const url = c.href.startsWith('http') ? c.href : new URL(c.href, spec.url).toString();
      try {
        const html = await fetchText(url);
        const iso = detailDate(html);
        // 拿不到日期就不收：宁可漏，也不把「不知道是哪天发的」条目塞进时间流
        if (!iso || Date.parse(iso) < ctx.sinceMs) continue;
        out.push({
          vendorId,
          title: c.title.length >= 12 ? c.title : detailTitle(html) || c.title,
          url,
          publishedAt: iso,
          lang,
        });
      } catch (err) {
        console.warn(`  [${vendorId}] 详情页失败 ${url}: ${(err as Error).message}`);
      }
    }
    return out;
  };
}

export interface FinanceListSpec {
  url: string;
  /** 只把这些链接当文章（留空 = 页面上所有链接） */
  href: RegExp;
  /** 列表页上最多看多少条，避免把导航 / 页脚链接也扫一遍 */
  limit?: number;
}

/**
 * 站点自己的日期写法：合思的博客卡片是「4 11 月, 2026」（日在前、月在后），
 * 通用 parseDate 只认「2026年11月4日」这种顺序，这里单独补一条。
 */
function parseSiteDate(text: string): string | null {
  const m = text.match(/(\d{1,2})\s+(\d{1,2})\s*月\s*,?\s*(20\d{2})/);
  if (m) {
    const y = +m[3];
    const mo = +m[2];
    const d = +m[1];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return partsToIso({ y, m: mo, d, precision: 'day' });
  }
  const parts = parseDate(text);
  return parts ? partsToIso(parts) : null;
}

/** 从某个节点往上爬，找最近的日期（`time[datetime]` 或文本里的日期） */
function nearestDate($: CheerioAPI, el: Parameters<CheerioAPI>[0]): string | null {
  let $n = $(el);
  for (let depth = 0; depth < 4 && $n.length; depth++) {
    const dt = $n.find('time[datetime]').first().attr('datetime');
    if (dt) {
      const iso = parseFeedDate(dt);
      if (iso) return iso;
    }
    const iso = parseSiteDate(clean($n.text()));
    if (iso) return iso;
    $n = $n.parent();
  }
  return null;
}

/** 只有列表页的信源：链接 + 就近日期 */
export function collectFinanceList(
  vendorId: VendorId,
  spec: FinanceListSpec,
  lang: 'zh' | 'en',
): (ctx: CollectContext) => Promise<RawItem[]> {
  return async (ctx) => {
    const $ = cheerio.load(await fetchText(spec.url));
    const out: RawItem[] = [];
    const seen = new Set<string>();

    for (const el of $('a[href]').toArray()) {
      if (out.length >= (spec.limit ?? 40)) break;
      const $a = $(el);
      const href = ($a.attr('href') ?? '').trim();
      if (!href || !spec.href.test(href) || seen.has(href)) continue;

      const title = linkTitle($, el);
      if (title.length < 6) continue;

      const iso = nearestDate($, el);
      if (!iso || Date.parse(iso) < ctx.sinceMs) continue;

      seen.add(href);
      out.push({
        vendorId,
        title,
        url: href.startsWith('http') ? href : new URL(href, spec.url).toString(),
        publishedAt: iso,
        lang,
      });
    }

    return out;
  };
}
