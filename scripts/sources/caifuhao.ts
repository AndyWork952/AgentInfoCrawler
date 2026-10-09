/**
 * 东方财富「财富号」作者文章接口 —— 妙想官方号的公开文章列表。
 *
 * 为什么绕到这里：妙想官网 ai.eastmoney.com 是纯前端 SPA，
 * 公众号「妙想大模型」没有公开的历史文章列表接口（profile_ext 要微信客户端 cookie，
 * 搜狗微信有反爬），所以「官网 + 公众号」两条常规路都断了。
 * 但妙想在东方财富财富号上的官方号有一个公开的作者文章接口，
 * 内容与公众号同步（同一篇文章 id 前缀就是发布时间戳），可以稳定拿到标题与发布时间。
 *
 * 坑：这个号同时高频发每日行情点评（「妙想Choice每日复盘」这类），
 * 对竞品情报站是纯噪音，必须按标题过滤，只留产品 / 生态类更新。
 */
import { fetchJson } from '../lib/http';
import { stripHtml } from './rss';
import { beijingIso } from '../lib/dates';
import type { CollectContext, RawItem } from './types';

/** 妙想官方号在东方财富的 uid（取自文章页 accountInfo.uid） */
const MIAOXIANG_UID = '3786016976785808';

const LIST_API = 'https://caifuhao.eastmoney.com/gbapi/AuthorCFHList';
const ARTICLE_BASE = 'https://caifuhao.eastmoney.com/news/';

/** 接口返回一页的条数；每页 30 条足够覆盖日常窗口 */
const PAGE_SIZE = 30;
/** 最多翻几页（产品类文章稀疏，翻太多页只是浪费请求） */
const MAX_PAGES = 5;

/**
 * 产品 / 生态类更新的信号词：标题里既有「妙想」又带上这些词，才算产品动作。
 * 反例「妙想Choice每日复盘 9·28」只有品牌名、没有任何动作词，会被滤掉。
 */
const PRODUCT_RE =
  /(Work|Claw|MCP|Skill|大模型|上线|发布|入驻|携手|联手|联合|接入|开放|升级|登陆|重磅|首发|指标监控|生态|合作)/i;

interface CfhArticle {
  post_title?: string;
  post_content?: string;
  post_publish_time?: string;
  post_source_id?: string;
}

interface CfhResponse {
  re?: CfhArticle[];
  count?: number;
}

const SHORT = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * 把「2026-10-09 07:05:58」按**北京时间**解析成 ISO。
 * 不能直接用 Date.parse——那是按运行环境的本地时区解释的，
 * CI 跑在 UTC 机器上会整体偏移 8 小时，窗口过滤就错了。
 */
function parseBeijingTime(raw: string): string | null {
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  return beijingIso(+m[1], +m[2], +m[3], +m[4], +m[5]);
}

export async function collectMiaoxiang(ctx: CollectContext): Promise<RawItem[]> {
  const out: RawItem[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const data = await fetchJson<CfhResponse>(
      `${LIST_API}?listName=web&ps=${PAGE_SIZE}&p=${page}&uid=${MIAOXIANG_UID}`,
      { headers: { referer: 'https://caifuhao.eastmoney.com/' } },
    );
    const items = data.re ?? [];
    if (items.length === 0) break;

    let oldestMs = Number.POSITIVE_INFINITY;

    for (const a of items) {
      const iso = a.post_publish_time ? parseBeijingTime(a.post_publish_time) : null;
      if (!iso) continue;
      const ts = Date.parse(iso);
      if (Number.isNaN(ts)) continue;
      oldestMs = Math.min(oldestMs, ts);

      // 列表按时间倒序，早于窗口的直接留着给下面的翻页判断用
      if (ts < ctx.sinceMs) continue;

      const title = stripHtml(a.post_title ?? '');
      if (!title.includes('妙想') || !PRODUCT_RE.test(title)) continue;

      const id = a.post_source_id ?? '';
      out.push({
        vendorId: 'eastmoney-miaoxiang',
        title,
        // 文章 id 唯一，直接当详情页地址（不带 id 会被去重塌缩成一条）
        url: id ? `${ARTICLE_BASE}${id}` : 'https://caifuhao.eastmoney.com/cfhyl',
        publishedAt: iso,
        summary: SHORT(stripHtml(a.post_content ?? '')),
        lang: 'zh',
      });
    }

    // 本页最旧的一条都已经在窗口外 → 再往前翻也没有窗口内的内容了
    if (oldestMs < ctx.sinceMs) break;
    if (data.count != null && page * PAGE_SIZE >= data.count) break;
  }

  return out;
}
