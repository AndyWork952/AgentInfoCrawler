/**
 * 媒体「标签页 / 专题页」信源 —— 拿媒体的产品标签当作更新流。
 *
 * 典型是 IT之家：`https://www.ithome.com/tag/doubao/` 下就是这个产品被报道的全部稿件，
 * 列表自带精确到秒的发布时间（`data-ot`，带 +08:00），比 RSS 回溯更长，
 * 也比「全站关键词扫描」精确得多——列表里每一条本来就是讲这个产品的。
 *
 * 对「官网抓不到、公众号也拿不到历史文章列表」的厂商，这是性价比最高的一条路。
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http';
import { beijingIso } from '../lib/dates';
import type { VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';

export interface TagPage {
  /** 媒体名，会写进条目的「来源」标签 */
  label: string;
  url: string;
}

/** IT之家「豆包」标签页 —— 豆包目前唯一稳定可抓的高频信息流 */
export const ITHOME_DOUBAO: TagPage = {
  label: 'IT之家',
  url: 'https://www.ithome.com/tag/doubao/',
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * `data-ot="2026-10-09T09:07:51.1230000+08:00"` —— 小数位有 7 位，
 * 直接丢给 Date.parse 不稳定，所以手动取到分钟再按北京时间拼。
 */
function parseAttrTime(raw: string): string | null {
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  return beijingIso(+m[1], +m[2], +m[3], +m[4], +m[5]);
}

export async function collectTagPage(
  page: TagPage,
  vendorId: VendorId,
  ctx: CollectContext,
): Promise<RawItem[]> {
  const $ = cheerio.load(await fetchText(page.url));
  const out: RawItem[] = [];

  // 每条稿件一个 <div class="c" data-ot="...">，里面 h2>a 是标题、div.m 是摘要
  $('div.c[data-ot]').each((_, el) => {
    const $c = $(el);
    const iso = parseAttrTime($c.attr('data-ot') ?? '');
    if (!iso) return;
    const ts = Date.parse(iso);
    if (Number.isNaN(ts) || ts < ctx.sinceMs) return;

    const $a = $c.find('h2 a').first();
    const href = ($a.attr('href') ?? '').trim();
    const title = clean($a.attr('title') || $a.text());
    if (!title || !href) return;

    out.push({
      vendorId,
      title,
      url: href,
      publishedAt: iso,
      summary: SHORT(clean($c.find('div.m').first().text())),
      lang: 'zh',
      sourceName: page.label,
    });
  });

  return out;
}
