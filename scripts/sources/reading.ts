/**
 * 「AI 圈在读」信源 —— WaytoAGI 每日精选。
 *
 * 它不是一家厂商、也不属于任何主题，而是一路独立的信号：
 * 「中文 AI 圈这两天在读什么」。所以它**不产出** RawItem / NewsItem，
 * 而是产出 ReadingEntry，写进独立的 data/reading/ 快照，前端由 /reading 独立页呈现，
 * 不参与任何主题、厂商 Tab 与「来源」筛选。
 *
 * 来源：waytoagi.com 的**主列表页** /zh/blog（服务端直出，一页约 32 期，覆盖一个月）。
 *
 * 为什么**只**认主列表、不并采首页：
 *   首页的「知识库精选」模块曾挂着一张 2026-10-12 的卡（图片、标题、5 篇标题清单俱全，
 *   href 指向 /zh/blog/news-20261012），但该详情页实测 **HTTP 404**——而同期的
 *   10-09 / 10-10 / 10-11 / 10-13 / 10-14 详情页全部 200。也就是说那是源头自己的一张
 *   坏卡（配图都传了，页面上线环节没走完）。
 *   更关键的是：**主列表本身也跳过了 10-12**（…10-14 → 10-13 → 10-11 → 10-10…）。
 *   所以主列表才是站点自己的权威索引，它不收的期我们也不收 —— 否则页面上会出现
 *   一张「点了打不开」的卡。这里刻意不做逐条可达性探测：既省掉每天几十次多余请求，
 *   也不去猜测源站的发布状态，跟它的索引保持一致即可。
 *
 * 注意窗口策略与厂商信源不同：精选按「天」打包、发布时刻不固定，
 * 用主流程那个逐小时窗口容易整期漏掉，所以这里固定回看若干天，靠 id 跨批次去重兜底。
 * 回看天数取 30 而不是 3：列表页第一页就铺到一个月前（约 32 期），一次抓取即可补齐历史；
 * 且即便 CI 连续几周抓失败，也不会像窄窗口那样把漏掉的期数永久丢掉。
 *
 * 另外：WaytoAGI 的精选**不是每天都有**（周末、节假日常停更），所以「今天没有」是正常状态，
 * 前端对应有「这个范围内还没有精选」的空态。
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http';
import { beijingDayKey } from '../../lib/format';
import type { ReadingEntry } from '../../lib/types';

const SITE = 'https://www.waytoagi.com';
/** 唯一信源：站点自己的精选索引列表（服务端直出） */
const LIST_URL = `${SITE}/zh/blog`;
/** 回看天数：日报按天打包、发布时刻不定，窗口留宽一点更稳（列表页一页约 32 期，够覆盖 30 天） */
const LOOKBACK_DAYS = 30;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** 从 `/blog/news-20261011` 这类 href 里取日期；不是这个形态的直接跳过 */
function dateFromHref(href: string): string | null {
  const m = href.match(/\/blog\/news-(\d{4})(\d{2})(\d{2})\/?$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** 从列表页 HTML 里解析出「知识库精选」各期 */
function parseList(html: string, floorDay: string): ReadingEntry[] {
  const $ = cheerio.load(html);
  const out: ReadingEntry[] = [];

  $('a[href*="/blog/news-"]').each((_, el) => {
    const $a = $(el);
    const href = ($a.attr('href') ?? '').trim();
    const date = dateFromHref(href);
    if (!date || date < floorDay) return;

    // 只要「知识库精选」日报：列表页还混着翻译、一图胜千言等其它栏目。
    // 选择器用宽松的 .font-bold：主列表是 text-lg font-bold，
    // 下面再用「标题含知识库精选」兜底，选错了也不会误收。
    const title = clean($a.find('.font-bold').first().text());
    if (!title.includes('知识库精选')) return;

    // 卡面正文就是当天的文章标题清单，形如「《A》 《B》 《C》」
    const listText = clean($a.find('.line-clamp-2').first().text());
    const posts = [...listText.matchAll(/《([^》]+)》/g)].map((m) => clean(m[1])).filter(Boolean);
    if (posts.length === 0) return;

    out.push({
      id: `waytoagi:${date}`,
      date,
      // 链接取自卡片自身的 href（是源站给的地址，不是我们拼的），保证「卡点得开」
      url: href.startsWith('http') ? href : `${SITE}${href}`,
      posts,
      source: 'WaytoAGI',
    });
  });

  return out;
}

export async function collectWaytoagi(nowMs: number): Promise<ReadingEntry[]> {
  const floorDay = beijingDayKey(new Date(nowMs - LOOKBACK_DAYS * 86400 * 1000).toISOString());
  return parseList(await fetchText(LIST_URL), floorDay).sort((a, b) => b.date.localeCompare(a.date));
}
