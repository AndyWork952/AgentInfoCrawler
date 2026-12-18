/**
 * 信源注册表 —— 全部厂商 / 信源的抓取实现都在这。
 *
 * 元信息（状态 / 名称 / 地址）来自 lib/source-status.ts，页面也会读同一份配置；
 * 这里只负责「怎么抓」。策略：
 *   rss       直接读 RSS/Atom（最稳，优先）
 *   headings  更新日志类页面，靠「标题里带日期」的 h2 切段
 *   table     表格型的模型上架记录
 *   cards     新闻列表卡片（链接 + 标题 + time）
 *   插件      各家自己的抓取实现（qoder 详情页 meta、财富号作者接口，见 caifuhao.ts）
 *   补充来源  IT之家产品标签页 + 科技媒体关键词聚合（本文件下方 ITHOME_TAG_SOURCES / MEDIA_SOURCES）
 *
 * 每个厂商可以有 1 条「一手官方」信源 + N 条「补充媒体」信源，页面上按来源筛选。
 * 新增厂商：lib/catalog.ts 加厂商 → lib/source-status.ts 加状态 → 这里加一条 SourceDef。
 */
import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { VENDOR_SOURCES } from '../../lib/source-status';
import type { VendorId } from '../../lib/types';
import { fetchText } from '../lib/http';
import { parseDate, partsToIso, parseFeedDate, beijingIso } from '../lib/dates';
import { parseFeed, stripHtml } from './rss';
import { collectFromMedia, MEDIA_FEEDS, MEDIA_FEEDS_EN, type MediaRule } from './media';
import { collectTagPage, ITHOME_TAGS, type TagPage } from './ithome-tag';
import { collectMiaoxiang } from './caifuhao';
import { collectAiDrama } from './dataeye';
import { collectDeepSeek, collectKimi, collectZhipu, collectMiniMax, collectHunyuan, collectErnie, collectWorldLabs, collectXaiGrok, collectXaiGrokMedia, collectStepFun, classifyModelType } from './models';
import { collectCursor, collectTrae, collectClaudeCode, collectCopilot, collectVscode, collectReplit, collectCodex, collectAntigravity, collectDevinDesktop } from './coding';
import { collectMetaMuse, collectMetaMuseSpark, collectMetaMuseSparkMedia } from './meta';
import { collectKukuRelease } from './kuku';
import { collectBaiduDazi, collectManus, collectPerplexityComputer, collectKimiWork } from './workbench';
import { collectFinanceDetail, collectFinanceList } from './finance';
import { collectAppStore, APPSTORE_APPS } from './appstore';
import type { CollectContext, RawItem, SourceDef } from './types';

const SHORT = (s: string, n = 600) => (s.length > n ? `${s.slice(0, n)}…` : s);
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const decodeEntities = (s: string) =>
  s
    // RSS 里常见的数字实体（如 &#8217; 弯引号），先转成字符再处理命名实体
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();

/** 抽取 <meta property="..." content="..."> 的值 */
function metaContent(html: string, key: string): string {
  const tag = html.match(new RegExp(`<meta[^>]*(?:property|name)=["']${key}["'][^>]*>`, 'i'))?.[0];
  if (!tag) return '';
  return decodeEntities(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '');
}

/** Qoder 博客最多进详情页的篇数（列表倒序，取最近的若干篇足够覆盖抓取窗口） */
const MAX_BLOG_POSTS = 12;

/**
 * OpenAI 的 news feed 是「产品公告 + 客户案例 + 政策/研究/安全」混在一起的，
 * 一个 7 天窗口里七成是「XX 公司用 ChatGPT 做了什么」这类客户故事，对竞品情报站是噪音。
 * 实测只有 category=Product 才是真正的产品更新，其余（含无分类的客户案例）一律丢掉。
 */
const OPENAI_PRODUCT_CATEGORY = 'product';

/** 判断时间戳是否落在抓取窗口内 */
function inWindow(iso: string | null, ctx: CollectContext): iso is string {
  if (!iso) return false;
  const ts = Date.parse(iso);
  return !Number.isNaN(ts) && ts >= ctx.sinceMs;
}

async function load(url: string): Promise<CheerioAPI> {
  return cheerio.load(await fetchText(url));
}

/** 取 hN 标题切段：标题 + 直到下一个同级或更高级标题之前的所有正文 */
function headingSections(
  $: CheerioAPI,
  level: number,
): { title: string; id: string; body: string }[] {
  const out: { title: string; id: string; body: string }[] = [];
  $(`h${level}`).each((_, el) => {
    const $el = $(el);
    const title = clean($el.text());
    if (!title) return;
    const id = ($el.attr('id') ?? '').trim();
    const parts: string[] = [];
    let $n = $el.next();
    while ($n.length) {
      const tag = ($n.prop('tagName') ?? '').toLowerCase();
      if (/^h[1-5]$/.test(tag)) break;
      const t = clean($n.text());
      if (t) parts.push(t);
      $n = $n.next();
    }
    out.push({ title, id, body: SHORT(parts.join(' ')) });
  });
  return out;
}

/* ═══════════════ 补充来源（一手官方之外的第二条路） ═══════════════
 *
 * 官方博客 / 更新日志是「一手但稀疏」：厂商不怎么更新，或者只更新重要节点。
 * 为了看得更广，给每家再挂两类媒体来源。它们的条目 sourceType 统一记成 media，
 * 页面上的「来源」下拉可以把它们和官方来源分开看。
 */

/** 补充来源 A：IT之家产品标签页。列表本身就是「该产品的新闻流」，精确、回溯深 */
const ITHOME_TAG_SOURCES: SourceDef[] = (Object.entries(ITHOME_TAGS) as [VendorId, TagPage][]).map(
  ([vendorId, page]) => ({
    vendorId,
    status: 'active',
    label: page.label,
    url: page.url,
    sourceType: 'media',
    collect: (ctx) => collectTagPage(page, vendorId, ctx),
  }),
);

/**
 * 补充来源 B：科技媒体关键词聚合。
 * 关键词只用产品名（不用公司名），且只认标题命中——详见 media.ts 的精度说明。
 * 海外厂商走英文媒体源（TechCrunch / The Verge / Ars Technica / Wired）拿一手报道；
 * 国内厂商走国内科技媒体源。
 */
const MEDIA_RULES: MediaRule[] = [
  /* 海外四家（OpenAI / Anthropic / Google / 通义）：都是模型厂商，整条线归「大模型更新」，
   * 不再拆「产品向 / 模型向」两条互斥规则——同一个 Tab 分流只会让同一条新闻两边打架。 */
  {
    vendorId: 'openai',
    locale: 'en',
    matchIn: 'title',
    topicId: 'llm-update',
    keywords: ['ChatGPT', 'GPT-', 'OpenAI'],
    exclude: /Codex/i,
  },
  { vendorId: 'codex', locale: 'en', matchIn: 'title', topicId: 'ai-coding', keywords: ['Codex'] },
  { vendorId: 'cursor', locale: 'en', matchIn: 'title', keywords: ['Cursor'] },
  {
    vendorId: 'anthropic',
    locale: 'en',
    matchIn: 'title',
    topicId: 'llm-update',
    keywords: ['Claude', 'Anthropic'],
  },
  // Meta Muse 是海外产品，媒体侧走英文源；`Muse` 本身是常用词，排掉音乐 / 博物馆语境，
  // 模型系列（Muse Spark / Wonder）归「大模型更新」的 meta-muse-spark 信源
  {
    vendorId: 'meta-muse',
    locale: 'en',
    matchIn: 'title',
    keywords: ['Muse'],
    exclude: /museum|muse\s*score|muse\s+(spark|wonder)|\bmuse\b\s*(?:band|album|tour|concert|festival)/i,
  },
  { vendorId: 'google', locale: 'en', matchIn: 'title', topicId: 'llm-update', keywords: ['Gemini', 'Gemma', 'DeepMind'] },
  { vendorId: 'tencent-workbuddy', locale: 'zh', matchIn: 'title', keywords: ['WorkBuddy'] },
  { vendorId: 'bytedance-doubao', locale: 'zh', matchIn: 'title', keywords: ['豆包', 'Doubao'], exclude: /扣子|Coze|豆包爱学/ },
  { vendorId: 'bytedance-coze', locale: 'zh', matchIn: 'title', keywords: ['扣子', 'Coze'], exclude: /豆包/ },
  // 「千问办公」是独立于「通义千问」的办公产品，单独建 Tab —— 通义这边排掉它，免得一条稿子归两家。
  // 通义千问是模型品牌，整条线只归「大模型更新」。
  {
    vendorId: 'alibaba-qwen',
    locale: 'zh',
    matchIn: 'title',
    topicId: 'llm-update',
    keywords: ['通义', '千问', 'Qwen'],
    exclude: /千问办公|QwenWork/i,
  },
  { vendorId: 'qoderwake', locale: 'zh', matchIn: 'title', keywords: ['Qoder'] },
  { vendorId: 'xiaomi-mimo', locale: 'zh', matchIn: 'title', keywords: ['MiMo'] },
  { vendorId: 'qwen-office', locale: 'zh', matchIn: 'title', keywords: ['千问办公', 'QwenWork'] },
  /* 国产模型四家：官方更新稀疏，媒体报道反而是主要发布渠道
   * （实测极客公园 RSS 一周内就有 Kimi×2、DeepSeek×2）。关键词只用产品名，
   * 「Kimi」「DeepSeek」「MiniMax」辨识度足够；智谱用「GLM」系列名 +「智谱」。
   * 澎湃新闻 RSS 已下线，它的稿件由 Readhub 聚合兜底。
   * 都是模型厂商 → 条目落「大模型更新」（topicId 覆盖缺省的 AI 工作台）。 */
  {
    vendorId: 'moonshot-kimi',
    locale: 'zh',
    matchIn: 'title',
    topicId: 'llm-update',
    keywords: ['Kimi', '月之暗面'],
    // 桌面 Agent 产品动态归「AI 工作台 · Kimi Work」，这里排掉避免两边抢同一条
    exclude: /Kimi\s*Work|Kimi\s*Code/i,
  },
  {
    vendorId: 'kimi-work',
    locale: 'zh',
    matchIn: 'title',
    keywords: ['Kimi Work'],
  },
  { vendorId: 'deepseek', locale: 'zh', matchIn: 'title', topicId: 'llm-update', keywords: ['DeepSeek', '深度求索'] },
  { vendorId: 'minimax', locale: 'zh', matchIn: 'title', topicId: 'llm-update', keywords: ['MiniMax'] },
  { vendorId: 'zhipu', locale: 'zh', matchIn: 'title', topicId: 'llm-update', keywords: ['智谱', 'GLM'] },
  // 库库AI 官方站是纯前端 SPA、没有更新日志，媒体侧是它唯一能讲「改了什么」的补充；
  // 「库库」单独两个字会命中「小库」「库库商城」这类无关主体，只用完整产品名与英文名
  {
    vendorId: 'baidu-kuku',
    locale: 'zh',
    matchIn: 'title',
    keywords: ['库库AI', '库库 AI', 'GenFlow', 'Kooko'],
    exclude: /小库|库库商城/,
  },
  {
    vendorId: 'baidu-dazi',
    locale: 'zh',
    matchIn: 'title',
    keywords: ['百度搭子', 'DuMate'],
  },
  {
    vendorId: 'wps-lingxi',
    locale: 'zh',
    matchIn: 'title',
    keywords: ['WPS 灵犀', 'WPS灵犀', 'WPS Comate', '灵犀专业版'],
    exclude: /灵犀系统|华为灵犀/,
  },
  {
    vendorId: 'manus',
    locale: 'zh',
    matchIn: 'title',
    keywords: ['Manus'],
  },
  {
    vendorId: 'manus',
    locale: 'en',
    matchIn: 'title',
    keywords: ['Manus'],
  },
  {
    vendorId: 'perplexity-computer',
    locale: 'en',
    matchIn: 'title',
    keywords: ['Perplexity Computer'],
  },
  {
    vendorId: 'google-antigravity',
    locale: 'en',
    matchIn: 'title',
    topicId: 'ai-coding',
    keywords: ['Antigravity'],
  },
  {
    vendorId: 'cognition-devin',
    locale: 'en',
    matchIn: 'title',
    topicId: 'ai-coding',
    keywords: ['Devin Desktop', 'Devin', 'Windsurf'],
    exclude: /scuba|ocean|windsurf\s*board/i,
  },

  /* 36氪热榜是中文媒体里 AI 报道密度最高的源之一，但内容以海外大模型厂商为主
   * （Claude / Gemini / Codex / Muse）；海外厂商默认只扫英文源，会整片漏掉。
   * 这里给它们各补一条「只扫 36氪」的规则。feedCache 保证 36氪一轮只请求一次，
   * 所以这几条规则的边际成本几乎为零，只是多算几次关键词匹配。 */
  { vendorId: 'openai', locale: 'zh', only: ['36氪'], label: '36氪', matchIn: 'title', keywords: ['ChatGPT'], exclude: /Codex/i },
  { vendorId: 'codex', locale: 'zh', only: ['36氪'], label: '36氪', matchIn: 'title', keywords: ['Codex'] },
  { vendorId: 'anthropic', locale: 'zh', only: ['36氪'], label: '36氪', matchIn: 'title', keywords: ['Claude'] },
  { vendorId: 'google', locale: 'zh', only: ['36氪'], label: '36氪', matchIn: 'title', keywords: ['Gemini', 'DeepMind'] },
  {
    vendorId: 'meta-muse',
    locale: 'zh',
    only: ['36氪'],
    label: '36氪',
    matchIn: 'title',
    keywords: ['Muse'],
    exclude: /音乐|博物馆|缪斯|muse\s*score|muse\s+(spark|wonder)/i,
  },

  /* AI 漫剧「行业情报」的媒体兜底：DataEye（澎湃号）从 2026-11 起在 Actions 的
   * 海外出口 IP 上时好时坏（间歇性连接 reset），科技媒体关键词检索做第二路信源——
   * DataEye 的稿件本来也常被这些媒体转载，行业政策 / 出海 / 融资类消息的覆盖只会更广。
   * 注意：漫剧榜单的热度指标（metrics）只在 DataEye 正文里有，这条兜底只覆盖情报类条目，
   * 所以是补充而不是替代；DataEye 主信源仍保留。 */
  {
    vendorId: 'ai-drama-insight',
    locale: 'zh',
    matchIn: 'title',
    keywords: ['短剧', '漫剧', '红果'],
  },

  /* 财务 AI：官网友好度低，媒体侧做兜底（Xero / Dynamics 365 已有官方 RSS，媒体只是补充）。 */
  { vendorId: 'xero', locale: 'en', matchIn: 'title', topicId: 'finance-ai', keywords: ['Xero'] },
  { vendorId: 'ms-dynamics', locale: 'en', matchIn: 'title', topicId: 'finance-ai', keywords: ['Dynamics 365'] },
];

const MEDIA_SOURCES: SourceDef[] = MEDIA_RULES.map((rule) => ({
  vendorId: rule.vendorId,
  status: 'active',
  label: rule.label ?? (rule.locale === 'en' ? '海外媒体' : '科技媒体'),
  url: (rule.locale === 'en' ? MEDIA_FEEDS_EN : MEDIA_FEEDS)[0].url,
  sourceType: 'media',
  collect: (ctx) => collectFromMedia(rule, ctx),
}));

/**
 * 「AI 移动端」：每个 App 一条信源，全部走 App Store 公开的 lookup 接口。
 * 一家厂商在这里只对应一个 App，所以不需要额外的补充媒体来源——
 * 版本发版本身就是最硬的信号。
 */
const APPSTORE_SOURCES: SourceDef[] = APPSTORE_APPS.map((app) => ({
  vendorId: app.vendorId,
  status: 'active',
  label: 'App Store 版本',
  url: `https://apps.apple.com/${app.country}/app/id${app.id}`,
  sourceType: 'release-note',
  topicId: 'ai-mobile',
  collect: (ctx) => collectAppStore(app, ctx),
}));

export const SOURCES: SourceDef[] = [
  /* ─────────────── 海外 · RSS ─────────────── */

  {
    vendorId: 'openai',
    ...VENDOR_SOURCES.openai,
    sourceType: 'official-blog',
    // OpenAI 只归「大模型更新」，模型发布与产品公告一起收（不再拆两条源）；
    // Codex 属「AI 编程」，同一 feed 里遇到 Codex 条目直接跳过，交给 collectCodex
    async collect(ctx) {
      const xml = await fetchText(this.url);
      const out: RawItem[] = [];
      for (const e of parseFeed(xml)) {
        // 只留产品类公告，滤掉客户案例 / 政策 / 研究
        if (!e.categories.some((c) => c.toLowerCase() === OPENAI_PRODUCT_CATEGORY)) continue;
        if (/\bcodex\b/i.test(e.title)) continue;
        const iso = parseFeedDate(e.pubDate);
        if (!inWindow(iso, ctx)) continue;
        out.push({
          vendorId: 'openai',
          title: e.title,
          url: e.link,
          publishedAt: iso,
          summary: SHORT(e.description, 400),
          lang: 'en',
          tags: classifyModelType(e.title, e.description),
        });
      }
      return out;
    },
  },

  {
    vendorId: 'codex',
    ...VENDOR_SOURCES.codex,
    sourceType: 'changelog',
    // Codex 是编程向产品，只归「AI 编程」
    topicId: 'ai-coding',
    // 复用 OpenAI 官方 feed，按标题关键词识别 Codex 相关条目；实现见 coding.ts
    collect: collectCodex,
  },

  {
    vendorId: 'google',
    ...VENDOR_SOURCES.google,
    sourceType: 'official-blog',
    // Google 只归「大模型更新」，Gemini / Gemma / DeepMind 一并收
    async collect(ctx) {
      const feeds = [
        'https://blog.google/technology/ai/rss/',
        'https://deepmind.google/blog/rss.xml',
      ];
      const out: RawItem[] = [];
      const seen = new Set<string>();
      for (const feed of feeds) {
        try {
          for (const e of parseFeed(await fetchText(feed))) {
            const iso = parseFeedDate(e.pubDate);
            if (!inWindow(iso, ctx) || seen.has(e.link)) continue;
            seen.add(e.link);
            out.push({
              vendorId: 'google',
              title: e.title,
              url: e.link,
              publishedAt: iso,
              summary: SHORT(e.description, 400),
              lang: 'en',
              tags: classifyModelType(e.title, e.description),
            });
          }
        } catch (err) {
          console.warn(`  [google] 子源失败 ${feed}: ${(err as Error).message}`);
        }
      }
      return out;
    },
  },

  {
    vendorId: 'anthropic',
    ...VENDOR_SOURCES.anthropic,
    sourceType: 'changelog',
    /**
     * 官方无 RSS，抓 newsroom 卡片列表。
     * 注意：头条用 <h2>、侧栏条目用 <h4>；侧栏的 <time> 在 <a> 内部，
     * 头条的 <time> 却在 <a> 的兄弟节点里——所以「含标题」+「找得到 time」两个条件缺一不可。
     * Anthropic 只归「大模型更新」，模型与产品公告一并收。
     */
    async collect() {
      const $ = await load(this.url);
      const out: RawItem[] = [];
      const seen = new Set<string>();

      $('a[href^="/"]').each((_, el) => {
        const $a = $(el);
        const $h = $a.find('h2, h3, h4').first();
        if (!$h.length) return;
        const href = ($a.attr('href') ?? '').trim();
        const title = clean($h.text());
        if (!title || !href || seen.has(href)) return;
        if (!/^\/[a-z0-9/-]+$/i.test(href)) return;

        let timeText = clean($a.find('time').first().text());
        if (!timeText) {
          let $p = $a.parent();
          for (let i = 0; i < 3 && $p.length && !timeText; i++) {
            timeText = clean($p.find('time').first().text());
            $p = $p.parent();
          }
        }
        const iso = timeText ? parseFeedDate(timeText) : null;
        if (!iso) return; // 没有日期的多半是导航链接

        seen.add(href);
        out.push({
          vendorId: 'anthropic',
          title,
          url: `https://www.anthropic.com${href}`,
          publishedAt: iso,
          summary: SHORT(clean($a.find('p').first().text()), 300),
          lang: 'en',
          tags: classifyModelType(title),
        });
      });

      return out;
    },
  },

  {
    /**
     * Meta 的 Muse（个人 AI 智能体 App）。
     * 官方 AI 博客 ai.meta.com 在部分网络下不可达，改读 Meta Newsroom 的官方 RSS，
     * 按标题/摘要里的 `Muse` 识别；媒体侧另有 IT之家「Muse」标签页与英文媒体关键词聚合。
     */
    vendorId: 'meta-muse',
    ...VENDOR_SOURCES['meta-muse'],
    sourceType: 'official-post',
    topicId: 'super-agent',
    collect: collectMetaMuse,
  },

  /* ─────────────── 国内 · 网页定点 ─────────────── */

  {
    vendorId: 'bytedance-coze',
    ...VENDOR_SOURCES['bytedance-coze'],
    sourceType: 'changelog',
    // 扣子既是智能体平台也在做 AI 编程（Coze 编程），两个主题都挂
    topicId: ['super-agent', 'ai-coding'],
    // 结构：h2 = 「2026 年 07 月」（月份），h3 = 条目标题，p = 正文（正文里往往有更精确的日期）
    async collect() {
      const $ = await load(this.url);
      const $root = $('[data-topic-doc-content]').first();
      if (!$root.length) return [];

      const out: RawItem[] = [];
      let currentMonth: { y: number; m: number } | null = null;
      let current: { title: string; id: string; body: string[] } | null = null;

      const flush = () => {
        if (!current) return;
        const body = SHORT(current.body.join(' '), 400);
        // 优先用正文里更精确的日期，否则退回月份（落到当月 1 号）
        let iso: string | null = null;
        const fromBody = parseDate(body);
        if (fromBody && fromBody.precision === 'day') iso = partsToIso(fromBody);
        else if (currentMonth) iso = beijingIso(currentMonth.y, currentMonth.m, 1, 0, 0);
        if (iso) {
          out.push({
            vendorId: 'bytedance-coze',
            title: current.title,
            url: current.id ? `${this.url}#${current.id}` : this.url,
            publishedAt: iso,
            summary: body,
            lang: 'zh',
          });
        }
        current = null;
      };

      $root.find('h2, h3').each((_, el) => {
        const $el = $(el);
        const text = clean($el.text());
        const id = ($el.attr('id') ?? '').trim();
        const tag = ($el.prop('tagName') ?? '').toLowerCase();

        if (tag === 'h2') {
          flush();
          const d = parseDate(text);
          currentMonth = d ? { y: d.y, m: d.m } : null;
          return;
        }
        flush();
        current = { title: text, id, body: [] };
        // 收集紧随其后的正文，直到下一个标题为止
        let $n = $el.next();
        while ($n.length) {
          const t = ($n.prop('tagName') ?? '').toLowerCase();
          if (/^h[1-5]$/.test(t)) break;
          const body = clean($n.text());
          if (body) current.body.push(body);
          $n = $n.next();
        }
      });
      flush();

      return out;
    },
  },

  {
    vendorId: 'tencent-workbuddy',
    ...VENDOR_SOURCES['tencent-workbuddy'],
    sourceType: 'changelog',
    // 标题形如「5.7.6 版本发布 🚀（2026-10-04）」
    async collect() {
      const $ = await load(this.url);
      const out: RawItem[] = [];
      for (const s of headingSections($, 2)) {
        const d = parseDate(s.title);
        if (!d) continue;
        out.push({
          vendorId: 'tencent-workbuddy',
          title: s.title.replace(/\s*\u200b\s*/g, ''),
          url: s.id ? `${this.url}#${s.id}` : this.url,
          publishedAt: partsToIso(d),
          summary: s.body,
          lang: 'zh',
        });
      }
      return out;
    },
  },

  {
    vendorId: 'xiaomi-mimo',
    ...VENDOR_SOURCES['xiaomi-mimo'],
    sourceType: 'changelog',
    // 标题形如「V0.1.0（2026-09-01）」
    async collect() {
      const $ = await load(this.url);
      const out: RawItem[] = [];
      for (const s of headingSections($, 2)) {
        const d = parseDate(s.title);
        if (!d) continue;
        out.push({
          vendorId: 'xiaomi-mimo',
          title: s.title,
          url: s.id ? `${this.url}#${s.id}` : this.url,
          publishedAt: partsToIso(d),
          summary: s.body,
          lang: 'zh',
        });
      }
      return out;
    },
  },

  {
    /**
     * 千问办公（阿里；2026-07 由 QoderWork + 悟空 + MuleRun 三合一而来）。
     * 官方更新日志是 Next.js SSR 直出，纯 fetch 就能解析：
     *   每期一个 <div class="update-container" id="YYYY-MM-DD">，内部按
     *   [data-component-part] 依次给出 update-label（2026年10月09日）、
     *   update-description（千问办公 1.2.5）、update-content（变更明细，含"产品功能更新/体验优化/问题修复"小节）。
     * 注意：页面只精确到「日」，没有时间，所以发布时间按当日北京时间 00:00 记。
     */
    vendorId: 'qwen-office',
    ...VENDOR_SOURCES['qwen-office'],
    sourceType: 'changelog',
    topicId: 'super-agent',
    async collect(ctx) {
      const $ = await load(this.url);
      const out: RawItem[] = [];

      $('.update-container[id]').each((_, el) => {
        const $el = $(el);
        const day = ($el.attr('id') ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!day) return;
        const [y, m, d] = [day[1], day[2], day[3]];
        const iso = beijingIso(+y, +m, +d, 0, 0);
        const ts = Date.parse(iso);
        if (Number.isNaN(ts) || ts < ctx.sinceMs) return;

        // 版本号自带产品名前缀（「千问办公 1.2.5」），卡片上厂商名已经是「千问办公」，去掉避免重复
        const version = clean($el.find('[data-component-part="update-description"]').first().text()).replace(
          /^千问办公\s*/,
          '',
        );
        const body = clean($el.find('[data-component-part="update-content"]').first().text());
        if (!version && !body) return;

        out.push({
          vendorId: 'qwen-office',
          title: version ? `${version}（${y}-${m}-${d}）` : `${y}-${m}-${d} 更新`,
          // 一页多期，URL 必须带锚点，否则会因 id 相同被去重塌缩成一条
          url: `${this.url}#${y}-${m}-${d}`,
          publishedAt: iso,
          summary: SHORT(body, 400),
          lang: 'zh',
        });
      });

      return out;
    },
  },

  {
    /**
     * 库库AI（原 GenFlow）：官网是纯前端 SPA，没有更新日志页，
     * 只能拿首页 meta 里的 app-version + build-time 当发版信号（详见 sources/kuku.ts）。
     */
    vendorId: 'baidu-kuku',
    ...VENDOR_SOURCES['baidu-kuku'],
    sourceType: 'changelog',
    topicId: 'super-agent',
    collect: collectKukuRelease,
  },

  {
    vendorId: 'baidu-dazi',
    ...VENDOR_SOURCES['baidu-dazi'],
    sourceType: 'changelog',
    topicId: 'super-agent',
    collect: collectBaiduDazi,
  },

  {
    vendorId: 'manus',
    ...VENDOR_SOURCES.manus,
    sourceType: 'official-blog',
    topicId: 'super-agent',
    collect: collectManus,
  },

  {
    vendorId: 'perplexity-computer',
    ...VENDOR_SOURCES['perplexity-computer'],
    sourceType: 'official-blog',
    topicId: 'super-agent',
    collect: collectPerplexityComputer,
  },

  {
    vendorId: 'kimi-work',
    ...VENDOR_SOURCES['kimi-work'],
    sourceType: 'changelog',
    topicId: 'super-agent',
    collect: collectKimiWork,
  },

  {
    vendorId: 'alibaba-qwen',
    ...VENDOR_SOURCES['alibaba-qwen'],
    sourceType: 'release-note',
    // 通义千问是模型品牌，整条线只归「大模型更新」
    topicId: 'llm-update',
    // 标准表格：模型类型 | 时间 | 模型ID | 功能说明。同一模型在多个地域表格里重复，按 模型ID+日期 去重
    async collect() {
      const $ = await load(this.url);
      const out: RawItem[] = [];
      const seen = new Set<string>();

      $('table').each((_, table) => {
        const $t = $(table);
        const headers = $t
          .find('thead th')
          .map((__, th) => clean($(th).text()))
          .get();
        const iTime = headers.findIndex((h) => h.includes('时间'));
        const iId = headers.findIndex((h) => h.includes('模型') && h.includes('ID'));
        const iType = headers.findIndex((h) => h.includes('类型'));
        const iDesc = headers.findIndex((h) => h.includes('说明'));
        if (iTime < 0 || iId < 0) return;

        $t.find('tbody tr').each((__, tr) => {
          const cells = $(tr)
            .find('td')
            .map((___, td) => clean($(td).text()))
            .get();
          if (cells.length <= Math.max(iTime, iId)) return;
          const d = parseDate(cells[iTime] ?? '');
          if (!d) return;
          const modelId = cells[iId];
          if (!modelId) return;
          const key = `${modelId}|${d.y}-${d.m}-${d.d}`;
          if (seen.has(key)) return;
          seen.add(key);
          const type = iType >= 0 ? (cells[iType] ?? '') : '';
          const title = type ? `${modelId}（${type}）` : modelId;
          const summary = iDesc >= 0 ? SHORT(stripHtml(cells[iDesc] ?? ''), 400) : '';
          out.push({
            vendorId: 'alibaba-qwen',
            title,
            // 同一页面上有多行，URL 必须带上模型标识，否则会因 id 相同被去重塌缩成一条
            url: `${this.url}#${modelId}`,
            publishedAt: partsToIso(d),
            summary,
            lang: 'zh',
            tags: classifyModelType(title, summary),
          });
        });
      });

      return out;
    },
  },

  {
    vendorId: 'qoderwake',
    ...VENDOR_SOURCES.qoderwake,
    sourceType: 'official-blog',
    // Qoder 系列既是 AI 工作台，也是 AI 编程赛道的主力，两个主题都挂
    topicId: ['super-agent', 'ai-coding'],
    /**
     * QoderWake 没有独立更新日志，只能借 Qoder 官方博客。
     * 坑：博客列表页不带日期；sitemap.xml 的 lastmod 是「全站构建时间」——
     * 303 个 URL 共用同一个值，拿来当发布时间会让一天凭空冒出 65 条"更新"。
     * 唯一可信的是详情页的 <meta property="article:published_time">。
     * 列表按时间倒序，所以取前若干篇逐篇进详情页，连续几篇都在窗口外就停。
     */
    async collect(ctx) {
      const $ = await load(this.url);
      const hrefs: string[] = [];
      $('a[href^="/blog/"]').each((_, el) => {
        const href = ($(el).attr('href') ?? '').trim();
        if (/^\/blog\/[a-z0-9-]+$/i.test(href) && !hrefs.includes(href)) hrefs.push(href);
      });

      const out: RawItem[] = [];
      let stale = 0;

      for (const href of hrefs.slice(0, MAX_BLOG_POSTS)) {
        let html: string;
        try {
          html = await fetchText(`https://qoder.com${href}`);
        } catch {
          continue;
        }
        const published = metaContent(html, 'article:published_time');
        const ts = Date.parse(published);
        if (Number.isNaN(ts)) continue;
        if (ts < ctx.sinceMs) {
          if (++stale >= 3) break;
          continue;
        }
        out.push({
          vendorId: 'qoderwake',
          title: metaContent(html, 'og:title') || href.replace('/blog/', ''),
          url: `https://qoder.com${href}`,
          publishedAt: new Date(ts).toISOString(),
          summary: SHORT(metaContent(html, 'og:description'), 300),
          lang: 'en',
        });
      }

      return out;
    },
  },

  /* ─────────────── 国内 · 官方入口不好抓，改走其他来源 ─────────────── */

  {
    /**
     * 妙想官网是纯前端 SPA、公众号拿不到文章列表，但东方财富财富号上的官方号
     * 有公开的作者文章接口，内容与公众号同步。见 caifuhao.ts 的注释。
     */
    vendorId: 'eastmoney-miaoxiang',
    ...VENDOR_SOURCES['eastmoney-miaoxiang'],
    sourceType: 'official-post',
    collect: collectMiaoxiang,
  },

  /* ── AI 移动端：App Store 版本更新 ── */
  ...APPSTORE_SOURCES,

  /* ── 补充来源 A：IT之家产品标签页 ── */
  ...ITHOME_TAG_SOURCES,

  /* ── 补充来源 B：科技媒体关键词聚合 ── */
  ...MEDIA_SOURCES,

  /* ═══════════════ AI 漫剧 ═══════════════ */

  {
    /**
     * AI 漫剧主题的主信源：DataEye 短剧观察（澎湃号）。
     *
     * 红果 / 抖音 / 快手的漫剧榜单都没有公开接口；红果的网页版还是第三方聚合站，
     * 详情页里的点赞 / 收藏 / 热度全是 0。这里取行业数据机构 DataEye 的榜单与观察，
     * 里面有真实的站内热度与播放增量，是目前唯一能稳定拿到的热度来源。
     *
     * 一个信源会产出多家厂商的条目（按正文提到的平台归类），所以这里的 vendorId
     * 只是个代表值，真正归属看每条 RawItem 自己的 vendorId。
     */
    vendorId: 'ai-drama-insight',
    status: 'active',
    label: 'DataEye',
    url: 'https://www.thepaper.cn/user_7241021',
    sourceType: 'ranking',
    topicId: 'ai-drama',
    collect: collectAiDrama,
  },

  /* ═══════════════ 大模型更新 ═══════════════ */

  {
    vendorId: 'deepseek',
    ...VENDOR_SOURCES.deepseek,
    sourceType: 'changelog',
    topicId: 'llm-update',
    collect: collectDeepSeek,
  },
  {
    vendorId: 'moonshot-kimi',
    ...VENDOR_SOURCES['moonshot-kimi'],
    sourceType: 'changelog',
    topicId: 'llm-update',
    collect: collectKimi,
  },
  {
    vendorId: 'zhipu',
    ...VENDOR_SOURCES.zhipu,
    sourceType: 'release-note',
    topicId: 'llm-update',
    collect: collectZhipu,
  },
  {
    vendorId: 'minimax',
    ...VENDOR_SOURCES.minimax,
    sourceType: 'official-blog',
    topicId: 'llm-update',
    collect: collectMiniMax,
  },
  {
    vendorId: 'tencent-hunyuan',
    ...VENDOR_SOURCES['tencent-hunyuan'],
    sourceType: 'media',
    topicId: 'llm-update',
    collect: collectHunyuan,
  },
  {
    vendorId: 'stepfun',
    ...VENDOR_SOURCES.stepfun,
    sourceType: 'media',
    topicId: 'llm-update',
    collect: collectStepFun,
  },
  {
    vendorId: 'baidu-ernie',
    ...VENDOR_SOURCES['baidu-ernie'],
    sourceType: 'official-blog',
    topicId: 'llm-update',
    collect: collectErnie,
  },
  {
    vendorId: 'worldlabs',
    ...VENDOR_SOURCES.worldlabs,
    sourceType: 'official-blog',
    topicId: 'llm-update',
    collect: collectWorldLabs,
  },
  {
    /**
     * xAI / Grok。一手源是官方 API 更新日志（日期精确到天，见 models.ts 注释）；
     * 主站 x.ai/news 有 Cloudflare 拦截，抓不了。
     */
    vendorId: 'xai-grok',
    ...VENDOR_SOURCES['xai-grok'],
    sourceType: 'release-note',
    topicId: 'llm-update',
    collect: collectXaiGrok,
  },
  {
    /** Grok 的媒体补充：官方日志偏 API，产品 / 舆论侧的动静靠媒体关键词兜 */
    vendorId: 'xai-grok',
    status: 'active',
    label: '科技媒体',
    url: MEDIA_FEEDS[0].url,
    sourceType: 'media',
    topicId: 'llm-update',
    collect: collectXaiGrokMedia,
  },
  {
    /**
     * Meta 的 Muse（个人 AI 智能体 App）与 Muse Spark / Wonder（模型）
     * 分属两个主题，走各自的采集器。
     */
    vendorId: 'meta-muse-spark',
    ...VENDOR_SOURCES['meta-muse-spark'],
    sourceType: 'release-note',
    topicId: 'llm-update',
    collect: collectMetaMuseSpark,
  },
  {
    /** Muse Spark 的媒体补充：中英科技媒体关键词「Muse Spark」，带模型类型标签 */
    vendorId: 'meta-muse-spark',
    status: 'active',
    label: '科技媒体',
    url: MEDIA_FEEDS[0].url,
    sourceType: 'media',
    topicId: 'llm-update',
    collect: collectMetaMuseSparkMedia,
  },

  /* ═══════════════ AI 编程 ═══════════════ */

  {
    vendorId: 'cursor',
    ...VENDOR_SOURCES.cursor,
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectCursor,
  },
  {
    vendorId: 'trae',
    ...VENDOR_SOURCES.trae,
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectTrae,
  },
  {
    vendorId: 'claude-code',
    ...VENDOR_SOURCES['claude-code'],
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectClaudeCode,
  },
  {
    vendorId: 'github-copilot',
    ...VENDOR_SOURCES['github-copilot'],
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectCopilot,
  },
  {
    vendorId: 'vscode',
    ...VENDOR_SOURCES.vscode,
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectVscode,
  },
  {
    vendorId: 'replit',
    ...VENDOR_SOURCES.replit,
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectReplit,
  },
  {
    vendorId: 'google-antigravity',
    ...VENDOR_SOURCES['google-antigravity'],
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectAntigravity,
  },
  {
    vendorId: 'cognition-devin',
    ...VENDOR_SOURCES['cognition-devin'],
    sourceType: 'changelog',
    topicId: 'ai-coding',
    collect: collectDevinDesktop,
  },

  /* ═══════════════ 财务 AI ═══════════════
   *
   * 这一主题的官网以营销页为主，实测绝大多数列表页**不写发布时间**，
   * 因此分两种抓法（见 finance.ts）：
   *   list    列表卡片自带日期（WordPress / Squarespace 博客）
   *   detail  列表只有链接，进详情页读 datePublished / og:published_time
   * 拿不到日期的一律丢弃——财务站点有大量没有日期的营销卡，不臆造发布时间。
   * 2026-11 逐个实测：金蝶 / 用友 / QuickBooks / FloQast 的列表与详情既无可靠日期、
   * 也无可用的 feed（QuickBooks 域名直接连接失败），故不接入；有报道时由媒体关键词兜底。
   * Xero / Dynamics 365 改用官方博客 RSS（自带 pubDate）。
   */

  {
    vendorId: 'hose',
    ...VENDOR_SOURCES.hose,
    sourceType: 'official-blog',
    topicId: 'finance-ai',
    collect: collectFinanceList('hose', { url: VENDOR_SOURCES.hose.url, href: /\/blog\/\d+\.html/, limit: 30 }, 'zh'),
  },
  {
    vendorId: 'maycur',
    ...VENDOR_SOURCES.maycur,
    sourceType: 'official-post',
    topicId: 'finance-ai',
    collect: collectFinanceList('maycur', { url: VENDOR_SOURCES.maycur.url, href: /news\/\d+/, limit: 30 }, 'zh'),
  },
  {
    vendorId: 'ramp',
    ...VENDOR_SOURCES.ramp,
    sourceType: 'changelog',
    topicId: 'finance-ai',
    // 产品更新按「月度版本」发在博客里（new-on-ramp-*-edition-*），列表无日期，进详情页取
    collect: collectFinanceDetail('ramp', { url: VENDOR_SOURCES.ramp.url, href: /\/blog\/new-on-ramp-/, limit: 12 }, 'en'),
  },
  {
    vendorId: 'onestream',
    ...VENDOR_SOURCES.onestream,
    sourceType: 'official-blog',
    topicId: 'finance-ai',
    collect: collectFinanceDetail('onestream', { url: VENDOR_SOURCES.onestream.url, href: /^\/blog\/[a-z0-9-]+$/, limit: 12 }, 'en'),
  },
  {
    vendorId: 'expensify',
    ...VENDOR_SOURCES.expensify,
    sourceType: 'official-blog',
    topicId: 'finance-ai',
    // Squarespace 列表卡片带 <time datetime>，不用进详情页
    collect: collectFinanceList('expensify', { url: VENDOR_SOURCES.expensify.url, href: /^\/blog\/[a-z0-9-]+$/, limit: 30 }, 'en'),
  },
  {
    vendorId: 'xero',
    ...VENDOR_SOURCES.xero,
    sourceType: 'official-blog',
    topicId: 'finance-ai',
    // changelog 是前端渲染，官方博客 RSS 有 pubDate；博客内容都围绕记账 / 对账，
    // 只滤掉纯活动类（roadshow / webinar / 奖项）稿件，不做产品关键词过滤
    async collect(ctx) {
      const noise = /\broadshow\b|\bwebinar\b|\bawards?\b|\bpodcast\b/i;
      const out: RawItem[] = [];
      for (const e of parseFeed(await fetchText(this.url))) {
        if (noise.test(e.title)) continue;
        const iso = parseFeedDate(e.pubDate);
        if (!inWindow(iso, ctx)) continue;
        out.push({
          vendorId: 'xero',
          title: decodeEntities(e.title),
          url: e.link,
          publishedAt: iso,
          summary: SHORT(decodeEntities(stripHtml(e.description)), 400),
          lang: 'en',
        });
      }
      return out;
    },
  },
  {
    vendorId: 'ms-dynamics',
    ...VENDOR_SOURCES['ms-dynamics'],
    sourceType: 'official-blog',
    topicId: 'finance-ai',
    // 官方博客覆盖整个 Dynamics 365（含 CRM / 客服），只留财务 / ERP 相关条目
    async collect(ctx) {
      const finance = /finance|accounting|\bERP\b|business central|ledger|invoice|payab|receivab|month-end|\bclose\b/i;
      const out: RawItem[] = [];
      for (const e of parseFeed(await fetchText(this.url))) {
        if (!finance.test(e.title)) continue;
        const iso = parseFeedDate(e.pubDate);
        if (!inWindow(iso, ctx)) continue;
        out.push({
          vendorId: 'ms-dynamics',
          title: decodeEntities(e.title),
          url: e.link,
          publishedAt: iso,
          summary: SHORT(decodeEntities(stripHtml(e.description)), 400),
          lang: 'en',
        });
      }
      return out;
    },
  },

  // 发现型信源（Product Hunt 日榜）已下线：CI 的数据中心 IP 段被 Cloudflare 拦，
  // 日榜拿不到名次与票数、只能回退 Atom feed（一天 40 多条无名次的新品，噪音大于信号）。
  // 「新玩家」这一路信号现在由 /trending 的「新项目」口径承担（GitHub 新仓，带真实增量）。
  // GitHub 热榜也早已迁出主题体系：不再是「某家厂商的信源」，而是一条独立数据线
  // （抓取在 sources/trending.ts，存储在 data/trending/，页面在 /trending）。
];
