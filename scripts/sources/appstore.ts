/**
 * 「AI 移动端」信源 —— App Store 版本更新。
 *
 * 移动端产品的「更新」不是新闻稿，而是版本号 + 发布说明；官网通常没有更新日志，
 * App Store 反而是最规整、最及时的一手源：
 *
 *   GET https://itunes.apple.com/lookup?id=<trackId>&country=cn
 *
 * 返回 version / currentVersionReleaseDate / releaseNotes，免费、免鉴权、不封 IP，
 * 也不用解析 HTML——比大部分厂商官网的更新日志还好抓。
 *
 * 两个必须说清楚的局限：
 *   1) **只返回当前版本**，拿不到历史。某天 CI 没跑、而那期间又发了版，那个版本就永久丢了
 *      （官网更新日志可以通过宽窗口回补，这里不行）。
 *   2) 发布说明由开发者自己填，「修复了一些问题」「进行了一些体验优化」这类占位文案信息量为零。
 *      我们照实展示、不臆造内容——版本号本身至少能说明「今天发过版」。
 */
import { fetchJson } from '../lib/http';
import type { VendorId } from '../../lib/types';
import type { CollectContext, RawItem } from './types';

export interface AppMeta {
  vendorId: VendorId;
  /** App Store 的 trackId（数字 id，不是 bundle id） */
  id: number;
  /** 商店区域：cn = 中国区，us = 美区（国内未上架的海外产品） */
  country: 'cn' | 'us';
}

interface LookupResponse {
  resultCount: number;
  results?: Array<{
    version?: string;
    currentVersionReleaseDate?: string;
    releaseNotes?: string;
    trackViewUrl?: string;
  }>;
}

/**
 * 串行闸门。
 *
 * 抓取入口是并发跑所有信源的，而这里一家厂商一条请求、十几条全部打在
 * itunes.apple.com 上——实测并发时会随机有一两条被限流（同一 App 单独跑就正常）。
 * 所以这里把 App Store 的请求排成一条队、每次间隔 200ms，代价只有两秒左右，
 * 换来的是「不会天天随机挂一个信源」。
 */
let gate: Promise<void> = Promise.resolve();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function throughGate<T>(task: () => Promise<T>): Promise<T> {
  const run = gate.then(task, task);
  // 无论成功还是失败都要放行下一个，并留出间隔
  gate = run.then(
    () => sleep(200),
    () => sleep(200),
  );
  return run;
}

/** 发布说明按行拆开：App Store 用 \n 分段，空行、前后空白、行首的项目符号都要清掉 */
function noteLines(raw: string): string[] {
  return raw
    .replace(/\r/g, '')
    .split('\n')
    .map((line) =>
      line
        .replace(/\s+/g, ' ')
        // 「- 修复问题」「• 优化体验」「1. 新增功能」这类行首标记对卡片没意义
        .replace(/^\s*(?:[-–—•·*]|\d+[.)])\s*/, '')
        .trim(),
    )
    .filter(Boolean);
}

export async function collectAppStore(meta: AppMeta, ctx: CollectContext): Promise<RawItem[]> {
  const data = await throughGate(() =>
    fetchJson<LookupResponse>(
      `https://itunes.apple.com/lookup?id=${meta.id}&country=${meta.country}`,
    ),
  );
  const app = data.results?.[0];
  if (!app?.version || !app.currentVersionReleaseDate) return [];

  const publishedAt = app.currentVersionReleaseDate;
  const ts = Date.parse(publishedAt);
  if (Number.isNaN(ts) || ts < ctx.sinceMs) return [];

  const [lead, ...rest] = noteLines(app.releaseNotes ?? '');
  // 标题带上版本号：发布说明常常只有一句「体验优化」，光看它分不清是哪一版
  const title = lead
    ? `v${app.version} · ${lead.length > 60 ? `${lead.slice(0, 60)}…` : lead}`
    : `v${app.version} 版本更新`;

  // App Store 详情页对同一个 App 是固定地址，必须带上版本号——
  // 条目 id 由 url 哈希而来，不带版本号的话历次发版会被去重塌缩成一条。
  // trackViewUrl 自带 ?uo=4，所以分隔符要看原地址有没有查询串。
  const storeUrl = app.trackViewUrl ?? `https://apps.apple.com/${meta.country}/app/id${meta.id}`;
  const versionParam = `${storeUrl.includes('?') ? '&' : '?'}v=${app.version}`;

  return [
    {
      vendorId: meta.vendorId,
      title,
      url: `${storeUrl}${versionParam}`,
      // 摘要只放「第一行之外」的内容：单行说明时标题已经含全部信息，
      // 再原样写一遍就是白白占一行（实测 9 个 App 里 6 个是单行）
      summary: rest.length > 0 ? rest.join(' · ') : lead ? '' : '开发者未填写本次更新的说明。',
      publishedAt,
      lang: meta.country === 'cn' ? 'zh' : 'en',
      sourceName: 'App Store 版本',
    },
  ];
}

/**
 * 要追踪的 App 清单。
 *
 * 选品口径是「有独立版本节奏的移动优先产品」，而不是「所有有 App 的 AI 产品」：
 *   夸克 / 纳米AI / 秘塔 是没有 Web 端主入口的移动优先产品，本来就无处可放；
 *   豆包 / 千问 / 文心 / Kimi / DeepSeek 在其它主题里已按「产品动态 / 模型发布」跟踪过，
 *   这里用「App」后缀单列，只看版本迭代。
 *
 * 秘塔近三个月没发版（2.5.6 停在 2026-08），会长期空着——保留是因为它是移动优先
 * 搜索里少数有独立 App 迭代的产品，一旦发版就是有效信号。
 */
export const APPSTORE_APPS: AppMeta[] = [
  // 阿里系
  { vendorId: 'quark', id: 1160172628, country: 'cn' },
  { vendorId: 'qwen-app', id: 6466733523, country: 'cn' },
  { vendorId: 'qoder-app', id: 6768317705, country: 'cn' },
  // 字节系
  { vendorId: 'doubao-app', id: 6459478672, country: 'cn' },
  { vendorId: 'coze-app', id: 6747420043, country: 'cn' },
  { vendorId: 'jimeng', id: 6503676563, country: 'cn' },
  { vendorId: 'doubao-study', id: 6469102455, country: 'cn' },
  { vendorId: 'maoxiang', id: 6475000292, country: 'cn' },
  { vendorId: 'trae-app', id: 6761400733, country: 'cn' },
  // 腾讯系
  { vendorId: 'yuanbao', id: 6480446430, country: 'cn' },
  { vendorId: 'workbuddy-app', id: 6761374913, country: 'cn' },
  { vendorId: 'ima', id: 6737188438, country: 'cn' },
  // 其他
  { vendorId: 'ernie-app', id: 6446882473, country: 'cn' },
  { vendorId: 'kimi-app', id: 6474233312, country: 'cn' },
  { vendorId: 'deepseek-app', id: 6737597349, country: 'cn' },
  { vendorId: 'nami-ai', id: 6737763506, country: 'cn' },
  { vendorId: 'metaso', id: 6478196963, country: 'cn' },
  { vendorId: 'perplexity', id: 1668000334, country: 'us' },
  { vendorId: 'kling', id: 6670396916, country: 'cn' },
  { vendorId: 'xingye', id: 6463076337, country: 'cn' },
];
