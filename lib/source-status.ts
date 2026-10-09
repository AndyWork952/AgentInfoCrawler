/**
 * 各厂商的信源接入状态 —— 前端与抓取脚本共用。
 *
 * 放在 lib/ 而不是 scripts/ 是因为页面也要读它：
 * 当某个厂商在时间窗口内没有条目时，页面要能区分「真的没有更新」和「压根没接入信源」，
 * 否则用户会以为看板坏了。
 *
 * 注意：这里不能引入任何 Node 专用依赖（如 cheerio），否则会被打进前端包。
 */
import type { VendorId } from './types';

export type SourceStatus =
  /** 已接入，能稳定抓到 */
  | 'active'
  /** 站点存在但抓不到（反爬 / 需要浏览器） */
  | 'blocked'
  /** 没找到可抓的公开更新入口 */
  | 'missing';

export interface VendorSource {
  status: SourceStatus;
  /** 信源名称，会写到卡片的「来源」标签上 */
  label: string;
  /** 信源地址 */
  url: string;
  /** 未接入时展示给用户的原因 */
  note?: string;
  /** 已接入但需要注意的局限 */
  caveat?: string;
}

export const VENDOR_SOURCES: Record<VendorId, VendorSource> = {
  openai: {
    status: 'active',
    label: '官方博客',
    url: 'https://openai.com/news/rss.xml',
    caveat: 'feed 混有客户案例与政策文章，仅保留 category=Product 的产品公告',
  },
  codex: {
    status: 'active',
    label: '更新日志',
    url: 'https://developers.openai.com/codex',
    caveat: '复用 OpenAI 官方 feed，按标题关键词识别 Codex 相关条目，仅保留产品类公告',
  },
  anthropic: {
    status: 'active',
    label: 'Newsroom',
    url: 'https://www.anthropic.com/news',
    caveat: '官方不提供 RSS，抓取 Newsroom 列表页',
  },
  google: {
    status: 'active',
    label: '官方博客',
    url: 'https://blog.google/technology/ai/rss/',
    caveat: '合并 Google AI 博客与 DeepMind 博客两个 feed',
  },
  perplexity: {
    status: 'blocked',
    label: '—',
    url: 'https://www.perplexity.ai/hub',
    note: '无官方 RSS，站点对非浏览器请求返回 403，需要专用抓取方案',
  },
  'tencent-workbuddy': {
    status: 'active',
    label: '更新日志',
    url: 'https://www.workbuddy.cn/docs/workbuddy/Changelog',
  },
  'bytedance-doubao': {
    status: 'missing',
    label: '—',
    url: 'https://docs.volcengine.com/docs/82379/1159177',
    note: '火山引擎更新公告页为客户端渲染，静态抓取取不到正文',
  },
  'bytedance-coze': {
    status: 'active',
    label: '更新动态',
    url: 'https://docs.coze.cn/recent-updates',
    caveat: '官方更新日志频率较低，最新条目可能已是数月前',
  },
  'alibaba-qwen': {
    status: 'active',
    label: '模型上架',
    url: 'https://help.aliyun.com/zh/model-studio/newly-released-models',
  },
  qoderwake: {
    status: 'active',
    label: 'Qoder 官方博客',
    url: 'https://qoder.com/blog',
    caveat:
      'QoderWake 无独立更新日志，暂用 Qoder 官方博客代替；发布日期取自详情页 meta，含 Qoder IDE 内容',
  },
  'eastmoney-miaoxiang': {
    status: 'missing',
    label: '—',
    url: 'https://ai.eastmoney.com/work',
    note: '官网是纯前端 SPA，没有公开的更新日志页面',
  },
  'xiaomi-mimo': {
    status: 'active',
    label: '更新日志',
    url: 'https://mimo.mi.com/docs/zh-CN/updates/feature/desktop',
    caveat: '更新日志频率较低',
  },
};

/** 已接入信源的厂商数 / 总厂商数 */
export function sourceCoverage(vendorIds: VendorId[]): { active: number; total: number } {
  let active = 0;
  for (const id of vendorIds) {
    if (VENDOR_SOURCES[id]?.status === 'active') active++;
  }
  return { active, total: vendorIds.length };
}
