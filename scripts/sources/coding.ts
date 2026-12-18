/**
 * AI 编程主题的信源集合。
 *
 * 这一主题盯的是「AI 编程助手 / 代码 Agent 的版本迭代」，各家的日志页结构差别很大：
 *   · Cursor    —— 每个条目一个 <time datetime> + 一个 h1>a
 *   · Copilot   —— <article> 里 <time datetime> + a.ChangelogItem-title
 *   · VS Code   —— 整页就是「当前这一期」，h1 是版本号、p.release-metadata 里有日期
 *   · Trae      —— 博客列表，日期在详情页
 *   · Claude Code —— 官方 CHANGELOG.md（GitHub 原始文件）
 *   · Replit    —— 更新入口按月份分组，日期在链接路径里（/updates/YYYY/MM/DD/changelog）
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http';
import { parseDate, partsToIso, parseFeedDate, beijingIso } from '../lib/dates';
import { parseFeed } from './rss';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);
const inWindow = (iso: string | null, ctx: CollectContext): iso is string =>
  !!iso && !Number.isNaN(Date.parse(iso)) && Date.parse(iso) >= ctx.sinceMs;

const decodeEntities = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();

/** 抽取 <meta property="..." content="..."> 的值（Replit 详情页标题要用） */
function metaContent(html: string, key: string): string {
  const tag = html.match(new RegExp(`<meta[^>]*(?:property|name)=["']${key}["'][^>]*>`, 'i'))?.[0];
  if (!tag) return '';
  return decodeEntities(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '');
}

/* ─────────────── Cursor ─────────────── */

export async function collectCursor(ctx: CollectContext): Promise<RawItem[]> {
  const origin = 'https://cursor.com';
  const $ = cheerio.load(await fetchText(`${origin}/changelog`));
  const map = new Map<string, { date?: string; title?: string }>();

  $('a[href^="/changelog/"]').each((_, el) => {
    const $a = $(el);
    const href = ($a.attr('href') ?? '').trim();
    if (!/^\/changelog\/[a-z0-9-]+$/i.test(href)) return;

    const cur = map.get(href) ?? {};
    const dt =
      $a.find('time').attr('datetime') ??
      $a.parent().find('time').attr('datetime') ??
      $a.closest('p').find('time').attr('datetime');
    if (dt) cur.date = dt;

    // 标题：链接本身在 h1 里，或者链接内部包着 h1
    const isHeadingLink = /^h[1-4]$/i.test(($a.parent().prop('tagName') ?? '').toLowerCase());
    const hasHeading = $a.find('h1,h2,h3,h4').length > 0;
    const text = clean($a.text());
    if (!cur.title && text && (isHeadingLink || hasHeading)) cur.title = text;

    map.set(href, cur);
  });

  const out: RawItem[] = [];
  for (const [href, e] of map) {
    if (!e.title || !e.date) continue;
    const iso = new Date(e.date).toISOString();
    if (!inWindow(iso, ctx)) continue;
    out.push({
      vendorId: 'cursor',
      title: e.title,
      url: `${origin}${href}`,
      publishedAt: iso,
      lang: 'en',
    });
  }
  return out;
}

/* ─────────────── GitHub Copilot ─────────────── */

export async function collectCopilot(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://github.blog/changelog/label/copilot/';
  const $ = cheerio.load(await fetchText(url));
  const out: RawItem[] = [];

  $('article').each((_, el) => {
    const $a = $(el);
    const iso = $a.find('time[datetime]').first().attr('datetime') ?? '';
    if (!inWindow(iso, ctx)) return;
    const title = clean($a.find('a.ChangelogItem-title').first().text());
    const href = $a.find('a.ChangelogItem-title').first().attr('href') ?? url;
    if (!title) return;
    const kind = clean($a.find('time[datetime]').first().parent().find('span').first().text());
    out.push({
      vendorId: 'github-copilot',
      title: kind ? `[${kind}] ${title}` : title,
      url: href,
      publishedAt: new Date(iso).toISOString(),
      lang: 'en',
    });
  });

  return out;
}

/* ─────────────── VS Code ─────────────── */

/** 更新页整页就是「当前这一期」，所以一次最多产出一条 */
export async function collectVscode(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://code.visualstudio.com/updates';
  const $ = cheerio.load(await fetchText(url));
  const version = clean($('h1').first().text());
  const meta = clean($('p.release-metadata').first().text());
  const d = parseDate(meta);
  if (!version || !d || d.precision !== 'day') return [];
  const iso = partsToIso(d);
  if (!inWindow(iso, ctx)) return [];

  const highlight = clean($('section.release-highlights').first().text());
  return [
    {
      vendorId: 'vscode',
      title: version,
      url,
      publishedAt: iso,
      summary: SHORT(highlight, 400),
      lang: 'en',
    },
  ];
}

/* ─────────────── Trae ─────────────── */

/**
 * Trae 的官方更新日志。
 * 坑：主站 trae.ai 在部分网络下会直接超时（不是反爬，是路由不通），
 * 但国内域名 docs.trae.cn 秒开且内容一致，所以走 docs.trae.cn。
 * 结构：每期一个 `<h2>2026 年 09 月 15 日（Hotfix）</h2>`，标题里带日期与类型。
 */
export async function collectTrae(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://docs.trae.cn/ide/changelog';
  const $ = cheerio.load(await fetchText(url));
  const out: RawItem[] = [];

  $('h2').each((_, el) => {
    const $el = $(el);
    const text = clean($el.text());
    const d = parseDate(text);
    if (!d || d.precision !== 'day') return;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) return;

    // 正文：h2 之后、下一个标题之前
    const parts: string[] = [];
    let $n = $el.next();
    while ($n.length) {
      const tag = ($n.prop('tagName') ?? '').toLowerCase();
      if (/^h[1-3]$/.test(tag)) break;
      const t = clean($n.text());
      if (t) parts.push(t);
      $n = $n.next();
    }
    if (parts.length === 0) return;

    // 标题带上版本号更好认（正文首段形如「TRAE v3.3.101 版本正式发布」）
    const body = parts.join(' ');
    const vm = body.match(/TRAE\s+(v?[\d.]+)/i);
    const version = vm ? (vm[1].startsWith('v') ? vm[1] : `v${vm[1]}`) : '';
    out.push({
      vendorId: 'trae',
      title: version ? `TRAE ${version} · ${text}` : text,
      url: `${url}#${$el.attr('id') ?? encodeURIComponent(text)}`,
      publishedAt: iso,
      summary: SHORT(body),
      lang: 'zh',
    });
  });

  return out;
}

/* ─────────────── Claude Code ─────────────── */

/**
 * 官方 CHANGELOG.md（GitHub 原始文件）。
 * 格式：`## 2.0.14` 一级版本标题，下面跟 `- 说明` 列表。
 * 注意：GitHub 在本地/沙箱里可能不可达，抓不到就当本轮没数据，不影响其它信源。
 */
export async function collectClaudeCode(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md';
  let md: string;
  try {
    md = await fetchText(url, { retries: 1 });
  } catch {
    return [];
  }

  const out: RawItem[] = [];
  const lines = md.split('\n');
  let cur: { version: string; body: string[] } | null = null;

  const flush = () => {
    if (!cur) return;
    const version = cur.version;
    const body = cur.body.join(' ');
    cur = null;
    // CHANGELOG 不带日期，用「今天」兜底没意义，宁可跳过：
    // 这里靠版本号里偶尔带的日期，或者标题上的日期来定位。
    const d = parseDate(version) ?? parseDate(body);
    if (!d || d.precision !== 'day') return;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) return;
    out.push({
      vendorId: 'claude-code',
      title: `Claude Code ${version}`,
      url: `${url}#${version.replace(/\s+/g, '-')}`,
      publishedAt: iso,
      summary: SHORT(body),
      lang: 'en',
    });
  };

  for (const line of lines) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) {
      flush();
      cur = { version: clean(h[1]), body: [] };
      continue;
    }
    if (cur && /^[-*]\s+/.test(line)) {
      cur.body.push(clean(line.replace(/^[-*]\s+/, '')));
    }
  }
  flush();

  return out;
}

/* ─────────────── Replit ─────────────── */

/**
 * Replit 更新日志。
 *
 * ⚠️ 2026-10 起 docs.replit.com/updates 改版：原来正文里用「YYYY年M月D日」当分段标题，
 * 现在标题退化成月份分组（`October 2026`），日期只存在于每条链接的路径里——
 * `/updates/2026/10/23/changelog`。旧解析从此恒为 0（页面有更新、抓不到）。
 *
 * 现在按链接路径取日期，标题则要进详情页拿（列表上的文字统一是 "Changelog"，没有信息量）。
 * 列表按时间倒序，只对窗口内的条目取详情页，正常一天只有 0~1 篇。
 */
export async function collectReplit(ctx: CollectContext): Promise<RawItem[]> {
  const origin = 'https://docs.replit.com';
  const $ = cheerio.load(await fetchText(`${origin}/updates`));
  const out: RawItem[] = [];
  const seen = new Set<string>();

  const candidates: { url: string; iso: string }[] = [];
  $('a[href*="/updates/"]').each((_, el) => {
    const href = ($(el).attr('href') ?? '').trim();
    const m = href.match(/^\/updates\/(\d{4})\/(\d{2})\/(\d{2})\/changelog\/?$/);
    if (!m || seen.has(href)) return;
    const iso = beijingIso(+m[1], +m[2], +m[3], 0, 0);
    if (!inWindow(iso, ctx)) return;
    seen.add(href);
    candidates.push({ url: `${origin}${href}`, iso });
  });

  for (const c of candidates) {
    // 标题取详情页 h1 / og:title；拿不到就退回日期，至少不丢条目
    let title = '';
    try {
      const html = await fetchText(c.url, { retries: 0 });
      const $d = cheerio.load(html);
      title =
        clean(metaContent(html, 'og:title')) ||
        clean($d('h1').first().text()) ||
        clean($d('main h2').first().text());
    } catch {
      // 详情页失败不影响条目本身
    }
    out.push({
      vendorId: 'replit',
      title: title || `Replit 更新（${c.iso.slice(0, 10)}）`,
      url: c.url,
      publishedAt: c.iso,
      summary: '',
      lang: 'en',
    });
  }

  return out;
}

/* ─────────────── Codex（复用 OpenAI feed） ─────────────── */

export async function collectCodex(ctx: CollectContext): Promise<RawItem[]> {
  const xml = await fetchText('https://openai.com/news/rss.xml');
  const out: RawItem[] = [];
  for (const e of parseFeed(xml)) {
    if (!/\bcodex\b/i.test(e.title)) continue;
    if (!e.categories.some((c) => c.toLowerCase() === 'product')) continue;
    const iso = parseFeedDate(e.pubDate);
    if (!inWindow(iso, ctx)) continue;
    out.push({
      vendorId: 'codex',
      title: e.title,
      url: e.link,
      publishedAt: iso,
      summary: SHORT(e.description, 400),
      lang: 'en',
    });
  }
  return out;
}

/* ─────────────── Google Antigravity ─────────────── */

/**
 * 官方 changelog 提供 Markdown（/docs/changelog.md），比 HTML 稳。
 * 结构：`### [v2.42.0](...)` → 日期 → `### 短标题` → 正文 bullet。
 */
export async function collectAntigravity(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://antigravity.google/docs/changelog.md';
  const md = await fetchText(url);
  const out: RawItem[] = [];
  const blocks = md.split(/\n(?=###\s+\[v)/);

  for (const block of blocks) {
    const head = block.match(/^###\s+\[(v[\d.]+)\]\(([^)]+)\)/);
    if (!head) continue;
    const version = head[1];
    const d = parseDate(block.slice(0, 400));
    if (!d || d.precision !== 'day') continue;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) continue;

    const titleMatch = block.match(/\n###\s+(?!\[)(.+)\n/);
    const titleLine = titleMatch ? clean(titleMatch[1]) : '';

    const body = SHORT(
      block
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('*') || l.startsWith('-'))
        .map((l) => l.replace(/^[-*]\s+/, ''))
        .join(' '),
    );

    out.push({
      vendorId: 'google-antigravity',
      title: titleLine ? `Antigravity ${version} · ${titleLine}` : `Antigravity ${version}`,
      url: `https://antigravity.google/docs/changelog/#${version}`,
      publishedAt: iso,
      summary: body,
      lang: 'en',
    });
  }

  return out;
}

/* ─────────────── Devin Desktop ─────────────── */

/**
 * Mintlify 文档站提供 Markdown：docs.devin.ai/desktop/changelog.md
 * 结构：`**v3.17.21**` + `December 15, 2026` + New/Fixed 列表。
 * 发版极勤，过滤掉只有「A release was made.」的空版本。
 */
export async function collectDevinDesktop(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://docs.devin.ai/desktop/changelog.md';
  const md = await fetchText(url);
  const out: RawItem[] = [];
  const blocks = md.split(/\n(?=\*\*v[\d.]+\*\*)/);

  for (const block of blocks) {
    const vm = block.match(/^\*\*(v[\d.]+)\*\*/);
    if (!vm) continue;
    const version = vm[1];
    const d = parseDate(block.slice(0, 300));
    if (!d || d.precision !== 'day') continue;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) continue;

    const bullets = block
      .split('\n')
      .map((l) => l.trim())
      // 版本标题是 `**v3.17.20**`，也会以 * 开头，必须排掉
      .filter((l) => (/^[-*]\s+/.test(l) || l.startsWith('- ')) && !/^\*\*v[\d.]+\*\*$/.test(l))
      .map((l) => l.replace(/^[-*]\s+/, '').replace(/^\[([^\]]+)\]\([^)]+\)/, '$1'))
      .filter((l) => l && !/^Download\b/i.test(l) && !/^A release was made\.?$/i.test(l));
    if (bullets.length === 0) continue;

    out.push({
      vendorId: 'cognition-devin',
      title: `Devin Desktop ${version}`,
      url: `https://docs.devin.ai/desktop/changelog#${version}`,
      publishedAt: iso,
      summary: SHORT(bullets.join(' ')),
      lang: 'en',
    });
  }

  return out;
}
