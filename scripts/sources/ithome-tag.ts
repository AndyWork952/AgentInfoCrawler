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
 * 例如豆包用 doubao、Claude 用 anthropic。
 *
 * ⚠️ 2026-10 起 IT之家做了一次标签重组，产品标签的可用性变化很大。
 * 2026-10 逐 slug 复核（curL 实测最终状态码）——
 *   仍返回 200：doubao / chatgpt / anthropic / claude / copilot / tongyi /
 *               glm / zhipu / wenxin / gemini / openai / muse
 *   已 404：cursor / qwen / hunyuan（连 /tags/混元/ 都没有）/ 混元 / deepseek /
 *           kimi / minimax / ernie / trae / vscode / replit / worldlabs /
 *           mimo / workbuddy / codex / coze / 智谱
 * 注意 slug 会被换名：通义是 tongyi 不是 qwen、文心是 wenxin 不是 ernie。
 * 不要拿「公司词」兜底——实测 `google` 标签全是 Passkey / Bing / Edge 这类公司新闻、
 * `xiaomi` 全是家电开售、`openai` / `tencent` 也偏公司新闻，加进来只会污染情报站。
 * 这些厂商的媒体侧广度改由 media.ts 的关键词聚合承担（混元就是一例，见 models.ts）。
 *
 * 本表只登记「官方标签页」这一路。
 */
export const ITHOME_TAGS: Partial<Record<VendorId, TagPage>> = {
  'bytedance-doubao': ithome('doubao'),
  openai: ithome('chatgpt'),
  anthropic: ithome('anthropic'),
  // Meta 的 Muse 已经有独立标签页（实测 17 条，全在讲 Muse），是它最靠谱的媒体来源
  'meta-muse': ithome('muse'),
  // 千问办公有独立标签页（实测 13 条，全部在讲千问办公），是它最靠谱的媒体来源
  'qwen-office': ithome('qianwenbangong'),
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
