/**
 * DataEye 短剧观察（澎湃号）—— AI 漫剧主题的主信源。
 *
 * 为什么是它：
 *   红果 / 抖音 / 快手的漫剧榜单都没有公开接口。红果的网页版还是第三方聚合站，
 *   详情页里的点赞 / 收藏 / 热度全是 0——互动数据根本不在公开页面里。
 *   DataEye 是行业数据机构，其「短剧 & 漫剧日榜」与行业观察里带真实的站内热度、
 *   播放增量与热力值，是目前唯一能稳定拿到的热度来源。
 *
 * 抓取链路（两跳，两个坑都在鉴权上）：
 *   1. 文章列表：先访问移动端作者页拿 `route` cookie，
 *      再 POST /comment/userComment/list/wap。
 *      —— 缺 cookie 返回 code:10000，缺 `client-type` 头返回 code:99998，两者都要。
 *      翻页不是 pageNum 而是 contStartTime 游标（传上一页最后一条的时间戳）。
 *   2. 详情页：`www.thepaper.cn/newsDetail_forward_{id}` 的 __NEXT_DATA__ 里有正文，
 *      正文是 SSR 直出的 <p> 文本，不用浏览器渲染就能解析。
 *
 * 归类：正文里出现的平台词决定它算哪家（红果 / 抖音 / 快手），都不沾的归「行业情报」。
 */
import type { Metric, VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';

const PPH_USER_ID = '7241021';
const MOBILE_AUTHOR_URL = `https://m.thepaper.cn/user_${PPH_USER_ID}`;
const LIST_API = 'https://api.thepaper.cn/comment/userComment/list/wap';
const detailUrl = (id: number) => `https://www.thepaper.cn/newsDetail_forward_${id}`;

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** 最多翻几页（每页 20），足够覆盖 30 天回填 */
const MAX_PAGES = 5;
const PAGE_SIZE = 20;
/** 最多进出详情页的篇数。列表上限是 MAX_PAGES × PAGE_SIZE = 100，
 *  设成 100 就能覆盖全部——长回填窗口里的「日榜 / 月榜」文也才能解析出热度指标。
 *  日更窗口通常只有个位数条目，远达不到这个数。 */
const MAX_DETAIL = 100;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 带 timeout + retry 的 fetch。
 *
 * 为什么不用 scripts/lib/http.ts：那套 fetchText 只回文本，这里一跳要拿 Set-Cookie、
 * 一跳要拿 Response 解析 JSON，得在 Response 层做重试。
 *
 * 为什么需要 retry：澎湃对海外数据中心出口 IP 的拦截是间歇性的——
 * 2026-11 起 GitHub Actions 同一天的轮次里时好时坏（连接层直接 reset，
 * undici 只报一句 "fetch failed"）。重试 + 多轮 cron 能显著提高命中率，
 * 所以这里把 cause 里的网络错误码（ETIMEDOUT / ECONNRESET…）挖出来，
 * 让 CI 日志和 health 台账能分辨「被 reset」和「超时」。
 */
async function fetchWithRetry(url: string, init: RequestInit, retries = 3): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(1_000 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  const code = (lastErr as { cause?: { code?: string } })?.cause?.code;
  throw new Error(`fetch failed${code ? ` (${code})` : ''}：${url} — ${msg}`);
}

/* ─────────────── 一跳：文章列表 ─────────────── */

/** 列表接口返回的原始条目（字段名是澎湃自己的） */
interface RawPaperItem {
  contId: number;
  name?: string;
  createTimeLong?: number;
  pic?: string;
}

/** 归一化后的文章 */
interface PaperArticle {
  contId: number;
  title: string;
  publishedAt: string;
}

/** 列表接口需要 cookie —— 先访问作者页拿一次 */
async function fetchCookie(): Promise<string> {
  const res = await fetchWithRetry(MOBILE_AUTHOR_URL, {
    headers: { 'user-agent': UA, accept: 'text/html,*/*' },
  });
  // Node 20+ 有 getSetCookie；拿不到就是空串（后面接口会明确报错，好过静默失败）
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

async function fetchListPage(cookie: string, cursor: number): Promise<RawPaperItem[]> {
  const res = await fetchWithRetry(LIST_API, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'client-type': '1',
      origin: 'https://m.thepaper.cn',
      referer: 'https://m.thepaper.cn/',
      'user-agent': UA,
      cookie,
      accept: 'application/json, text/plain, */*',
    },
    body: JSON.stringify({
      commentStartTime: 0,
      commentType: 0,
      contStartTime: cursor,
      pph: true,
      pageNum: 1,
      pageSize: PAGE_SIZE,
      userId: PPH_USER_ID,
    }),
  });

  const json = (await res.json()) as {
    code?: number;
    data?: { list?: RawPaperItem[]; hasNext?: boolean };
  };
  if (json.code !== 200 || !json.data?.list) {
    throw new Error(`澎湃列表接口异常 code=${json.code}`);
  }
  return json.data.list;
}

/** 拉取窗口内的文章（按时间倒序，翻页到整页都落在窗口外为止） */
async function fetchArticles(ctx: CollectContext, cookie: string): Promise<PaperArticle[]> {
  const out: PaperArticle[] = [];
  const seen = new Set<number>();
  let cursor = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const raw = await fetchListPage(cookie, cursor);
    if (raw.length === 0) break;

    // 真实发布时间在 createTimeLong（毫秒时间戳）上
    const list: PaperArticle[] = raw
      .map((a) => ({
        contId: a.contId,
        title: clean(a.name ?? ''),
        publishedAt: a.createTimeLong ? new Date(a.createTimeLong).toISOString() : '',
      }))
      .filter((a) => a.title && a.publishedAt && !Number.isNaN(Date.parse(a.publishedAt)));

    let inWindow = 0;
    for (const a of list) {
      if (seen.has(a.contId)) continue;
      seen.add(a.contId);
      if (Date.parse(a.publishedAt) < ctx.sinceMs) continue;
      inWindow++;
      out.push(a);
    }

    // 整页都落在窗口外 → 后面只会更旧，停
    if (list.length > 0 && inWindow === 0) break;
    if (raw.length < PAGE_SIZE) break;

    const lastTs = raw[raw.length - 1]?.createTimeLong;
    if (!lastTs) break;
    cursor = lastTs;
  }

  return out;
}

/* ─────────────── 二跳：文章正文 ─────────────── */

interface ArticleDetail {
  body: string;
  summary: string;
  title: string;
  url: string;
}

async function fetchDetail(contId: number): Promise<ArticleDetail | null> {
  const url = detailUrl(contId);
  const res = await fetchWithRetry(url, {
    headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*' },
  });
  if (!res.ok) return null;
  const html = await res.text();

  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;

  try {
    const data = JSON.parse(m[1]) as {
      props?: {
        pageProps?: {
          detailData?: { contentDetail?: { content?: string; summary?: string; name?: string } };
        };
      };
    };
    const cd = data.props?.pageProps?.detailData?.contentDetail;
    if (!cd?.content) return null;
    return {
      body: clean(cd.content.replace(/<[^>]+>/g, ' ')),
      summary: clean(cd.summary ?? ''),
      title: clean(cd.name ?? ''),
      url,
    };
  } catch {
    return null;
  }
}

/* ─────────────── 榜单解析 ─────────────── */

/**
 * 榜单文章里「剧名 + 热度」的写法不止一种，实测至少两大类：
 *   A. 数值在指标名之前：《谁说纨绔不能当状元》以 25.79亿 播放增量登顶
 *   B. 数值在指标名之后：《好雨知时节》… 日均热度达 6976.9W / 《五十岁隐藏身份…》，热力值达 1027.2万
 * 指标名也五花八门：播放增量 / 峰值热度 / 日均热度 / 热力值 / 播放量 / 热度。
 * 两个句式各跑一遍，按在正文里的出现顺序合并去重（越靠前通常排名越高）。
 */
const VALUE = String.raw`([0-9][0-9.,]*\s*[Ww万亿]?)`;
const METRIC_WORD = String.raw`(播放增量|峰值热度|日均热度|热力值|播放量|热度)`;
const RE_VALUE_BEFORE = new RegExp(
  String.raw`《([^》]{2,32})》[^。！？；]{0,12}?以\s*${VALUE}\s*${METRIC_WORD}`,
  'g',
);
const RE_VALUE_AFTER = new RegExp(
  String.raw`《([^》]{2,32})》[^。！？；]{0,40}?${METRIC_WORD}(?:达|为|突破|超)\s*${VALUE}`,
  'g',
);

function extractMetrics(body: string): Metric[] {
  const found: { at: number; label: string; value: string }[] = [];
  const seen = new Set<string>();

  const add = (at: number, name: string, kind: string, raw: string) => {
    // 正文里偶有「《《剧名》」这种多打一个左括号的写法，统一剥掉首尾书名号再入表
    const n = clean(name)
      .replace(/^[《【]+/, '')
      .replace(/[》】]+$/, '')
      .trim();
    // 单位统一：W / w → 万，避免同一部剧出现「7200W」「7200万」两条重复
    const v = raw.replace(/\s+/g, '').replace(/[Ww]$/, '万');
    if (!n || !v || seen.has(n)) return;
    seen.add(n);
    found.push({ at, label: `《${n}》`, value: `${kind} ${v}` });
  };

  for (const m of body.matchAll(RE_VALUE_BEFORE)) add(m.index ?? 0, m[1], m[3], m[2]);
  for (const m of body.matchAll(RE_VALUE_AFTER)) add(m.index ?? 0, m[1], m[2], m[3]);

  return found
    .sort((a, b) => a.at - b.at)
    .slice(0, 8)
    .map(({ label, value }) => ({ label, value }));
}

/* ─────────────── 平台归类 ─────────────── */

/**
 * 一篇文章只能归一家，所以优先看标题（标题里点的平台最准），
 * 再退到正文里各平台词的出现次数。都不沾的算「行业情报」。
 */
function classifyVendor(title: string, body: string): VendorId {
  const pick = (text: string): VendorId | null => {
    if (/红果/.test(text)) return 'hongguo';
    if (/抖音|端原生/.test(text)) return 'douyin-drama';
    if (/快手|可灵/.test(text)) return 'kuaishou-drama';
    return null;
  };

  const fromTitle = pick(title);
  if (fromTitle) return fromTitle;

  const counts: Record<string, number> = {
    hongguo: (body.match(/红果/g) ?? []).length,
    'douyin-drama': (body.match(/抖音|端原生/g) ?? []).length,
    'kuaishou-drama': (body.match(/快手|可灵/g) ?? []).length,
  };
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > 0 ? (top[0] as VendorId) : 'ai-drama-insight';
}

/* ─────────────── 对外的 collect ─────────────── */

export async function collectAiDrama(ctx: CollectContext): Promise<RawItem[]> {
  const cookie = await fetchCookie();
  const articles = await fetchArticles(ctx, cookie);

  const out: RawItem[] = [];
  let detailCount = 0;

  for (const a of articles) {
    let detail: ArticleDetail | null = null;
    if (detailCount < MAX_DETAIL) {
      detailCount++;
      try {
        detail = await fetchDetail(a.contId);
      } catch {
        detail = null;
      }
    }

    const title = clean(detail?.title || a.title);
    if (!title) continue;
    const body = detail?.body ?? '';
    const metrics = extractMetrics(body);

    out.push({
      vendorId: classifyVendor(title, body),
      title,
      url: detailUrl(a.contId),
      publishedAt: a.publishedAt,
      // 正文首段比站点自带的那句 80 字 summary 更有信息量，优先用正文
      summary: SHORT(body || detail?.summary || '', 320),
      lang: 'zh',
      sourceName: 'DataEye',
      metrics: metrics.length > 0 ? metrics : undefined,
    });
  }

  return out;
}
