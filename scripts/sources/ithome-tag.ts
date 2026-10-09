/**
 * 媒体「标签页 / 专题页」信源 —— 拿媒体的产品标签当作更新流。
 *
 * 典型是 IT之家：`https://www.ithome.com/tag/doubao/` 下就是这个产品被报道的全部稿件，
 * 列表自带精确到秒的发布时间（`data-ot`，带 +08:00），比 RSS 回溯更长，
 * 也比「全站关键词扫描」精确得多——列表里每一条本来就是讲这个产品的。
 * （注意：IT之家标签页只有一页、约 20 条，不翻页，所以更适合日更窗口而非长回填。）
 *
 * 对「官网更新稀疏、公众号拿不到历史文章列表」的厂商，这是性价比最高的一条补充来源。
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

const ithome = (slug: string): TagPage => ({
  label: 'IT之家',
  url: `https://www.ithome.com/tag/${slug}/`,
});

/**
 * 各厂商在 IT之家对应的产品标签页。
 * slug 选取原则：用该站在用的「产品词」而不是「公司词」——
 * 例如豆包用 doubao、Claude 用 claude、Gemini 用 gemini；
 * 通义千问用 qwen（比 tongyi 更新更勤）；QoderWake 用 qoder。
 * 没有标签页或标签页内容过窄的厂商（扣子 Coze、妙想 Work）不在此列。
 */
export const ITHOME_TAGS: Partial<Record<VendorId, TagPage>> = {
  'bytedance-doubao': ithome('doubao'),
  openai: ithome('chatgpt'),
  codex: ithome('codex'),
  anthropic: ithome('claude'),
  google: ithome('gemini'),
  'tencent-workbuddy': ithome('workbuddy'),
  'alibaba-qwen': ithome('qwen'),
  qoderwake: ithome('qoder'),
  'xiaomi-mimo': ithome('mimo'),
};

/** 兼容旧引用：豆包标签页常量 */
export const ITHOME_DOUBAO = ITHOME_TAGS['bytedance-doubao']!;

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
