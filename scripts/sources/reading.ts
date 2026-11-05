/**
 * 「AI 圈在读」信源 —— WaytoAGI 的「近 7 日更新日志」。
 *
 * 它不是一家厂商、也不属于任何主题，而是一路独立的信号：
 * 「中文 AI 圈这两天在读什么」。所以它**不产出** RawItem / NewsItem，
 * 而是产出 ReadingEntry，写进独立的 data/reading/ 快照，前端由 /reading 独立页呈现，
 * 不参与任何主题、厂商 Tab 与「来源」筛选。
 *
 * 来源：WaytoAGI 飞书知识库首页的「🎏 近 7 日更新日志」区块。结构是
 *   h3（11 月 4 日）→ ul → 每条 li 里「《标题》摘要」，标题自身带 wiki 链接。
 *
 * 为什么从 waytoagi.com/zh/blog 换过来：
 *   站点的「知识库精选」主列表 2026-10-21 之后就断更了（详情页/列表都不再新增），
 *   而飞书知识库还在每天更新，且同事的导航站同样是直接读这里。两边的口径都是
 *   「一天一批值得读的文章」，换成飞书后数据能跟上当天。
 *
 * 抓取要点（改之前先看）：
 *   1) 飞书文档对普通请求只回登录壳，**必须用 Googlebot UA** 才能拿到 SSR 正文；
 *   2) 走 `docs.feishu.cn/v/wiki/<token>/a<n>` 这个 SSR 网关：不带页码后缀直接 404
 *      （a1 就够，整段更新日志在同一页里）；
 *   3) 不要改去请求 `waytoagi.feishu.cn`：那页 Googlebot 也能拿到，但 1.2MB 的
 *      SSR payload 里正文是压缩过的 document JSON，解析成本远高于这个 23KB 的干净 HTML。
 *
 * 窗口：页面只保留最近约 7~10 天，所以不做日期下限——抓到什么收什么；
 * 历史期数靠 data/reading/ 的旧快照 + 按 id 合并保留。
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http';
import { beijingDayKey } from '../../lib/format';
import type { ReadingEntry } from '../../lib/types';

/** 人点开卡片时跳转的知识库首页（公开分享页） */
const WIKI_URL = 'https://waytoagi.feishu.cn/wiki/QPe5w5g7UisbEkkow8XcDmOpn8e';
/**
 * 机读入口：飞书的 SSR 网关。必须带页码 `/a1`，且必须用 Googlebot UA。
 * 普通 UA 会 302 到登录页，匿名 wiki API 返回 `{"code":5,"msg":"Login Required"}`。
 */
const SSR_URL = `https://docs.feishu.cn/v/wiki/QPe5w5g7UisbEkkow8XcDmOpn8e/a1`;
const GOOGLEBOT_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
/** 区块标题（不含 emoji 也能匹配） */
const SECTION = '近 7 日更新日志';

/** 飞书正文里偶有双重转义（`Lenny&#39;s`），把残留的数字实体还原成字符 */
const decodeEntities = (s: string) =>
  s.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));

const clean = (s: string) => decodeEntities(s.replace(/\s+/g, ' ').trim());

/**
 * 「11 月 4 日」→ `2026-11-04`。
 *
 * 页面不写年份，按「离今天最近」推断：默认今年，若因此落在未来（1 月看到 12 月 31 日），
 * 说明是去年。更新日志只覆盖最近一周多，这个推断足够稳。
 */
function dateFromHeading(text: string, nowMs: number): string | null {
  const m = clean(text).match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const today = beijingDayKey(new Date(nowMs).toISOString());
  const year = Number(today.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${year}-${pad(month)}-${pad(day)}`;
  return date > today ? `${year - 1}-${pad(month)}-${pad(day)}` : date;
}

/** 解析「近 7 日更新日志」区块：h3 日期 → 其后 ul 里的文章清单 */
function parseLog(html: string, nowMs: number): ReadingEntry[] {
  const $ = cheerio.load(html);

  const heading = $('h1')
    .filter((_, el) => clean($(el).text()).includes(SECTION))
    .first();
  if (!heading.length) throw new Error(`未找到「${SECTION}」区块 —— 飞书页面结构可能变了`);

  const out: ReadingEntry[] = [];
  let current: ReadingEntry | null = null;

  // 顺序扫区块后面的兄弟节点：遇到下一个大标题（h1/h2）就收尾，避免把正文其它部分误收
  heading.nextAll().each((_, el) => {
    const tag = (el as unknown as { tagName?: string }).tagName?.toLowerCase();
    if (tag === 'h1' || tag === 'h2') return false;
    if (tag === 'h3') {
      const date = dateFromHeading($(el).text(), nowMs);
      current = date
        ? { id: `waytoagi:${date}`, date, url: WIKI_URL, posts: [], links: [], source: 'WaytoAGI' }
        : null;
      if (current) out.push(current);
      return;
    }
    if (tag === 'ul' && current) {
      const posts: string[] = [];
      const links: string[] = [];
      $(el)
        .find('li')
        .each((__, li) => {
          // 标题优先取 li 内的链接文本（形如《标题》），没有链接时退回《…》里的内容
          const $li = $(li);
          const $a = $li.find('a').first();
          const linked = clean($a.text());
          const fallback = clean($li.text()).match(/《([^》]+)》/);
          const title = linked || (fallback ? clean(fallback[1]) : '');
          if (title) {
            posts.push(title);
            links.push(($a.attr('href') ?? '').trim());
          }
        });
      // 同一天分多个 ul 时累加；同一条重复出现则跳过（两个数组保持同下标）
      for (let i = 0; i < posts.length; i++) {
        if (current.posts.includes(posts[i])) continue;
        current.posts.push(posts[i]);
        current.links!.push(links[i]);
      }
    }
  });

  // 没有文章的空段（例如当天只留了日期）不收，避免页面上出现 0 篇的卡
  return out.filter((e) => e.posts.length > 0).sort((a, b) => b.date.localeCompare(a.date));
}

export async function collectWaytoagi(nowMs: number): Promise<ReadingEntry[]> {
  const html = await fetchText(SSR_URL, {
    headers: {
      'user-agent': GOOGLEBOT_UA,
      accept: 'text/html,application/xhtml+xml',
    },
  });
  return parseLog(html, nowMs);
}
