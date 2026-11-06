/**
 * 各厂商的信源接入状态 —— 前端与抓取脚本共用。
 *
 * 放在 lib/ 而不是 scripts/ 是因为页面也要读它：
 * 当某个厂商在时间窗口内没有条目时，页面要能区分「真的没有更新」和「压根没接入信源」，
 * 否则用户会以为情报站坏了。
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
    caveat:
      'feed 混有客户案例与政策文章，仅保留 category=Product 的产品公告；另有 IT之家「ChatGPT」标签页与海外媒体作补充',
  },
  codex: {
    status: 'active',
    label: '更新日志',
    url: 'https://developers.openai.com/codex',
    caveat: '复用 OpenAI 官方 feed，按标题关键词识别 Codex 相关条目；另有海外媒体作补充',
  },
  anthropic: {
    status: 'active',
    label: 'Newsroom',
    url: 'https://www.anthropic.com/news',
    caveat: '官方不提供 RSS，抓取 Newsroom 列表页；另有 IT之家「Anthropic」标签页与海外媒体作补充',
  },
  google: {
    status: 'active',
    label: '官方博客',
    url: 'https://blog.google/technology/ai/rss/',
    caveat: '合并 Google AI 博客与 DeepMind 博客两个 feed；另有海外媒体作补充',
  },
  'meta-muse': {
    status: 'active',
    label: 'Meta Newsroom',
    url: 'https://about.fb.com/news/category/product-news/feed/',
    caveat:
      'Muse 是 Meta 的个人 AI 智能体 App；官方 AI 博客在 ai.meta.com，该域名在部分网络下不可达，改用 Meta Newsroom 的官方 RSS 按标题识别 Muse 公告；另有 IT之家「Muse」标签页作补充',
  },
  'tencent-workbuddy': {
    status: 'active',
    label: '更新日志',
    url: 'https://www.workbuddy.cn/docs/workbuddy/Changelog',
    caveat: '官方更新日志偏版本节点；另有科技媒体关键词检索作补充',
  },
  'bytedance-doubao': {
    status: 'active',
    label: 'IT之家',
    url: 'https://www.ithome.com/tag/doubao/',
    caveat:
      '火山引擎公告页与豆包官网均为客户端渲染、公众号无公开列表接口，改抓 IT之家「豆包」标签页，并辅以其他科技媒体的关键词检索',
  },
  'bytedance-coze': {
    status: 'active',
    label: '更新动态',
    url: 'https://docs.coze.cn/recent-updates',
    caveat: '官方更新日志频率很低，最新条目可能已是数月前；媒体对扣子的独立报道也少，暂无可用补充来源',
  },
  'alibaba-qwen': {
    status: 'active',
    label: '模型上架',
    url: 'https://help.aliyun.com/zh/model-studio/newly-released-models',
    caveat: '官方只登记模型上架；另有科技媒体关键词检索作补充',
  },
  qoderwake: {
    status: 'active',
    label: 'Qoder 官方博客',
    url: 'https://qoder.com/blog',
    caveat: 'QoderWake 无独立更新日志，暂用 Qoder 官方博客代替（含 Qoder IDE 内容）；另有科技媒体关键词检索作补充',
  },
  'eastmoney-miaoxiang': {
    status: 'active',
    label: '妙想官方号',
    url: 'https://caifuhao.eastmoney.com/news/20261009070558608515880',
    caveat:
      '官网 ai.eastmoney.com 是纯前端 SPA、公众号无公开列表接口；改抓东方财富「妙想」官方号的公开文章接口，只保留产品与生态类更新（滤掉每日行情点评）',
  },
  'xiaomi-mimo': {
    status: 'active',
    label: '更新日志',
    url: 'https://mimo.mi.com/docs/zh-CN/updates/feature/desktop',
    caveat: '官方更新日志频率较低；另有科技媒体关键词检索作补充',
  },
  'qwen-office': {
    status: 'active',
    label: '更新日志',
    url: 'https://docs.qwenwork.cn/release-notes/desktop',
    caveat:
      '官方客户端更新日志（含版本号与变更明细）；另有 IT之家「千问办公」标签页与科技媒体关键词检索作补充。注意这是独立于「通义千问」的办公产品，通义只收模型上架',
  },
  'baidu-kuku': {
    status: 'active',
    label: '官网版本',
    url: 'https://kukuai.cn/',
    caveat:
      '库库AI（原 GenFlow）官网是纯前端 SPA，没有公开的更新日志，公众号也没有公开的文章列表接口；主信源监控官网首页的 app-version，只在版本号变化时产出一条发版记录；另挂科技媒体关键词检索作补充（媒体对它的独立报道还很少，命中稀疏）',
  },
  /* ─────────────── AI 漫剧 ─────────────── */

  hongguo: {
    status: 'active',
    label: '漫剧榜',
    url: 'https://www.hongguoapp.cn/',
    caveat:
      '红果网页版是第三方聚合站，拿不到站内热度；改取 DataEye 每日发布的「红果漫剧热播榜」（含剧名与站内热度）',
  },
  'douyin-drama': {
    status: 'active',
    label: '漫剧榜',
    url: 'https://www.douyin.com/',
    caveat:
      '抖音端原生漫剧榜无公开接口；数据来自 DataEye 榜单文章中的「抖音漫剧热播榜 / 动态漫榜」（含播放增量）',
  },
  'kuaishou-drama': {
    status: 'active',
    label: '漫剧榜',
    url: 'https://www.kuaishou.com/',
    caveat: '快手同样没有公开的漫剧榜单接口；由 DataEye 行业文章中的快手相关条目补充',
  },
  'ai-drama-insight': {
    status: 'active',
    label: 'DataEye',
    url: 'https://www.thepaper.cn/user_7241021',
    caveat:
      '综合赛道情报（备案过审、平台政策、出海、产能），来自 DataEye 在澎湃号的「短剧观察」，无法归入具体平台时落在这里；DataEye 在海外 IP 上间歇性抓取失败，另有科技媒体「短剧 / 漫剧 / 红果」关键词检索作兜底（榜单热度指标仍只有 DataEye 一家）',
  },

  /* ─────────────── 大模型更新 ─────────────── */

  deepseek: {
    status: 'active',
    label: '更新日志',
    url: 'https://api-docs.deepseek.com/zh-cn/updates',
    caveat: '官方 API 更新日志，按「时间 + 版本标题」切段',
  },
  'moonshot-kimi': {
    status: 'active',
    label: '更新日志',
    url: 'https://www.kimi.com/en/blog/',
    caveat: '官方博客；2026-10 改版后列表迁到 /en/blog（旧 /blog/<slug> 需带 en 前缀），详情页日期在正文第 1300 字之后，解析按放宽后的窗口取',
  },
  zhipu: {
    status: 'active',
    label: '发布记录',
    url: 'https://docs.bigmodel.cn/cn/update/new-releases',
    caveat: '官方文档站的「模型与产品发布记录」；旧入口 open.bigmodel.cn/dev/updates 已 301 失效',
  },
  minimax: {
    status: 'active',
    label: '官方博客',
    url: 'https://www.minimax.cn/blog',
    caveat: '官网新闻页 /news 为客户端渲染、抓不到列表，改抓官方博客（列表服务端直出、自带日期）',
  },
  'tencent-hunyuan': {
    status: 'active',
    label: '科技媒体',
    url: 'https://www.ithome.com/rss/',
    caveat:
      '腾讯云混元产品动态文档已下线、官网无可静态抓取的发布页，IT之家「混元」标签页也已 404，改走科技媒体关键词聚合（只用产品名「混元」）',
  },
  'baidu-ernie': {
    status: 'active',
    label: '官方博客',
    url: 'https://ernie.baidu.com/blog/',
    caveat: '文心大模型官方博客（Hugo 站，取 /blog/index.xml 标准 RSS），更新频率较低',
  },
  'meta-muse-spark': {
    status: 'active',
    label: 'Meta Newsroom',
    url: 'https://about.fb.com/news/category/product-news/feed/',
    caveat:
      'Meta 的模型系列（旗舰多模态 Muse Spark、视频生成 Muse Wonder）；官方发布同步在 Meta Newsroom，按「Muse Spark / Muse Wonder」关键词识别，模型类型固定归「多模态」；另有科技媒体关键词检索作补充',
  },
  worldlabs: {
    status: 'active',
    label: '官方博客',
    url: 'https://www.worldlabs.ai/blog',
    caveat:
      '世界模型 / 空间智能方向；官方博客多数文章不公开发布日期，仅在能解析到日期时收录，条目会偏少（世界模型动态也可用「世界模型」类型筛选）',
  },
  'xai-grok': {
    status: 'active',
    label: 'API 更新日志',
    url: 'https://docs.x.ai/docs/release-notes',
    caveat:
      'xAI 官方 API 更新日志，日期在每条左侧（月+日）、年份按月份分组推算，可精确到天；x.ai/news 首页有 Cloudflare 拦截（403）、无 RSS，故以文档站为准。Grok Bot 这类产品条目也在这条日志里，暂归「大模型更新」',
  },

  /* ─────────────── AI 编程 ─────────────── */

  cursor: {
    status: 'active',
    label: '更新日志',
    url: 'https://cursor.com/changelog',
    caveat: '官方 changelog，按版本号与日期切段；IT之家「Cursor」标签页已 404 下线，媒体侧改走英文科技媒体关键词聚合',
  },
  trae: {
    status: 'active',
    label: '更新日志',
    url: 'https://docs.trae.cn/ide/changelog',
    caveat: '主站 trae.ai 在部分网络下会超时不可达，改用国内域名 docs.trae.cn 的官方更新日志（按「日期 + 类型」切段）',
  },
  'claude-code': {
    status: 'active',
    label: '更新日志',
    url: 'https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md',
    caveat: '官方 CHANGELOG（GitHub 原始文件），按版本号切段',
  },
  'github-copilot': {
    status: 'active',
    label: '官方 Changelog',
    url: 'https://github.blog/changelog/label/copilot/',
    caveat: 'GitHub 官方 changelog 的 Copilot 标签页',
  },
  vscode: {
    status: 'active',
    label: '更新日志',
    url: 'https://code.visualstudio.com/updates',
    caveat: 'VS Code 官方月更日志，AI 相关能力多随版本发布',
  },
  replit: {
    status: 'active',
    label: '更新日志',
    url: 'https://docs.replit.com/updates',
    caveat: '官方产品更新日志',
  },
  /* ─────────────── 财务 AI ───────────────
   * 这一主题的官网普遍没有标准更新日志：要么是营销式资源中心，要么是前端渲染的 changelog。
   * 能读 feed 的走 feed，其余用「链接 + 就近日期」的通用列表解析；
   * 拿不到日期的卡片一律丢弃（财务站点大量营销卡没有日期，不能臆造发布时间）。
   */
  yonyou: {
    status: 'blocked',
    label: '官网动态',
    url: 'https://www.yonyou.com/',
    note: '首页新闻列表不带发布时间，/news/ 对非浏览器请求直接 403；改由科技媒体关键词兜底',
  },
  kingdee: {
    status: 'blocked',
    label: '资源中心',
    url: 'https://www.kingdee.com/resources',
    note: '资源中心卡片与文章详情都由前端渲染，抓不到发布时间；改由科技媒体关键词兜底',
  },
  hose: {
    status: 'active',
    label: '官方博客',
    url: 'https://www.hosecloud.com/blog',
    caveat: '列表卡片自带日期（形如「4 11 月, 2026」，需单独解析），费控 / 报销类内容为主',
  },
  maycur: {
    status: 'active',
    label: '新闻资讯',
    url: 'https://www.maycur.com/news',
    caveat: '官网资讯列表按日期解析；以电子会计档案等场景文章为主',
  },
  ramp: {
    status: 'active',
    label: 'Product Releases',
    url: 'https://ramp.com/product-releases',
    caveat: '产品更新按月发在博客（new-on-ramp-*-edition），列表无日期，逐篇进详情页读 datePublished',
  },
  expensify: {
    status: 'active',
    label: '官方博客',
    url: 'https://use.expensify.com/blog',
    caveat: 'Squarespace 列表卡片自带 <time datetime>；含产品更新与场景文章两类',
  },
  xero: {
    status: 'blocked',
    label: 'Changelog',
    url: 'https://innovations.xero.com/changelog',
    note: 'changelog 页为纯前端渲染，服务端直出的 HTML 里没有任何条目与日期；改由海外媒体关键词兜底',
  },
  quickbooks: {
    status: 'blocked',
    label: 'Product Update',
    url: 'https://quickbooks.intuit.com/r/product-update/',
    note: '该域名在本地与 CI 均连接超时 / 拒绝（实测 HTTP 000）；改由海外媒体关键词兜底',
  },
  onestream: {
    status: 'active',
    label: '官方博客',
    url: 'https://www.onestream.com/blog/',
    caveat: '博客列表不写日期，逐篇进详情页读 datePublished；偏 FP&A / 合并报表方法论',
  },
  floqast: {
    status: 'blocked',
    label: '官方博客',
    url: 'https://www.floqast.com/blog',
    note: '博客列表与详情页都不输出发布时间（Webflow 前端渲染）；改由海外媒体关键词兜底',
  },
  'ms-dynamics': {
    status: 'missing',
    label: 'Release Plan',
    url: 'https://learn.microsoft.com/en-us/dynamics365/release-plan/2026wave1/',
    note: '官方按半年度 wave 组织发布计划、没有逐条发布时间；改由海外媒体关键词兜底',
  },
  /**
   * 已迁出主题体系：GitHub 热榜现在是一条独立数据线（页面 /trending，数据 data/trending/）。
   * 这条定义保留只为让历史快照里的旧条目仍能安全解析——它已不在任何主题的厂商列表里，
   * 因此不会出现在主页，也不参与信源覆盖率统计。
   */
  'github-trending': {
    status: 'active',
    label: 'GitHub Trending',
    url: 'https://github.com/trending',
    caveat: '已迁至独立页「GitHub 热榜」(/trending)：收日榜 + 周榜全榜，按 star 增量排名',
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
