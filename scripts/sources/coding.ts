/**
 * AI 编程主题的信源集合。
 *
 * 这一主题盯的是「AI 编程助手 / 代码 Agent 的版本迭代」，各家的日志页结构差别很大：
 *   · Cursor    —— 每个条目一个 <time datetime> + 一个 h1>a
 *   · Copilot   —— <article> 里 <time datetime> + a.ChangelogItem-title
 *   · VS Code   —— 整页就是「当前这一期」，h1 是版本号、p.release-metadata 里有日期
 *   · Trae      —— 博客列表，日期在详情页
 *   · Claude Code —— 官方 CHANGELOG.md（GitHub 原始文件）
 *   · Replit    —— 侧栏按日期分组，正文里是条目
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http';
import { parseDate, partsToIso, parseFeedDate } from '../lib/dates';
import { parseFeed } from './rss';
import type { CollectContext, RawItem } from './types';

const clean = (s: string) => s.replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);
const inWindow = (iso: string | null, ctx: CollectContext): iso is string =>
  !!iso && !Number.isNaN(Date.parse(iso)) && Date.parse(iso) >= ctx.sinceMs;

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

/** 侧栏列了所有日期，正文按日期分段。抓每条日期 + 其后的小标题 */
export async function collectReplit(ctx: CollectContext): Promise<RawItem[]> {
  const url = 'https://docs.replit.com/updates';
  const $ = cheerio.load(await fetchText(url));
  const out: RawItem[] = [];

  // 每个日期是一个 <div>YYYY年M月D日</div> 风格的块标题
  $('h1, h2, h3').each((_, el) => {
    const $el = $(el);
    const text = clean($el.text());
    const d = parseDate(text);
    if (!d || d.precision !== 'day') return;
    const iso = partsToIso(d);
    if (!inWindow(iso, ctx)) return;
    out.push({
      vendorId: 'replit',
      title: text,
      url: `${url}#${encodeURIComponent(text)}`,
      publishedAt: iso,
      summary: '',
      lang: 'en',
    });
  });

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
