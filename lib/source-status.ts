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
  manus: {
    status: 'active',
    label: 'Product 博客',
    url: 'https://manus.im/blog/product',
    caveat:
      '官方 Product 博客；列表不带日期，进详情页用 og:image 路径里的 YYYY/MM/DD；另有科技媒体关键词检索作补充',
  },
  'wps-lingxi': {
    status: 'active',
    label: '科技媒体',
    url: 'https://www.ithome.com/rss/',
    caveat:
      '灵犀 / Comate 没有稳定可抓的公开更新日志（社区帖与 WPS 365 文稿为主），改走科技媒体关键词聚合（灵犀 / WPS Comate / WPS灵犀）',
  },
  'baidu-dazi': {
    status: 'active',
    label: '更新动态',
    url: 'https://cloud.baidu.com/doc/Dumate/s/cmmu7shvw',
    caveat:
      '百度智能云文档中心「个人版更新动态」；官网是 Gatsby SPA，改读 page-data.json 里的版本条目；过滤掉只有「优化了众多体验问题」的空版本；另有科技媒体关键词检索作补充',
  },
  'perplexity-computer': {
    status: 'active',
    label: '官方博客',
    url: 'https://www.perplexity.ai/hub/blog',
    caveat:
      '只收 hub 博客里与 Computer 相关的产品稿；与「AI 移动端 · Perplexity」的 App 版本发版互不覆盖；另有英文媒体关键词检索作补充',
  },
  'kimi-work': {
    status: 'active',
    label: '发布日志',
    url: 'https://www.kimi.com/help/kimi-work/release-notes',
    caveat:
      'Kimi 桌面端 Agent 的官方发布日志（版本号 + 日期切段）；与「大模型更新 · Kimi」的模型发版互不覆盖；另有科技媒体「Kimi Work」关键词检索作补充',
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
    caveat:
      '官方博客；2026-10 改版后列表迁到 /en/blog（旧 /blog/<slug> 需带 en 前缀），详情页日期在正文第 1300 字之后，解析按放宽后的窗口取。桌面 Agent 产品动态在「AI 工作台 · Kimi Work」下',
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
    url: 'https://ernie.baidu.com/research/',
    caveat: '文心官网 2026-11 改版：旧 Hugo RSS 已 404，改为解析 /research/ 列表页（卡片自带 time[datetime]）；更新频率较低',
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
  stepfun: {
    status: 'active',
    label: '科技媒体',
    url: 'https://www.ithome.com/rss/',
    caveat:
      '阶跃星辰官网 /news 是纯前端 SPA，静态抓取拿不到正文与日期；与腾讯混元同策略，走科技媒体「阶跃星辰 / StepFun / Step 5」关键词聚合',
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
  'google-antigravity': {
    status: 'active',
    label: '更新日志',
    url: 'https://antigravity.google/docs/changelog/',
    caveat:
      'Google 的 agentic 开发平台（不是基座模型），归「AI 编程」；官方提供 Markdown changelog，按版本号 + 日期切段；另有英文媒体关键词检索作补充',
  },
  'cognition-devin': {
    status: 'active',
    label: '更新日志',
    url: 'https://docs.devin.ai/desktop/changelog',
    caveat:
      'Devin Desktop（原 Windsurf）官方 changelog.md；发版很勤，过滤掉只有「A release was made」的空版本；另有英文媒体关键词检索作补充',
  },
  /* ─────────────── 财务 AI ───────────────
   * 这一主题的官网普遍没有标准更新日志：要么是营销式资源中心，要么是前端渲染的 changelog。
   * 能读 feed 的走 feed，其余用「链接 + 就近日期」的通用列表解析；
   * 拿不到日期的卡片一律丢弃（财务站点大量营销卡没有日期，不能臆造发布时间）。
   */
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
    status: 'active',
    label: '官方博客',
    url: 'https://www.xero.com/blog/feed/',
    caveat: 'RSS 自带发布时间；changelog 页仍是纯前端渲染（抓不到），产品更新改从官方博客拿',
  },
  onestream: {
    status: 'active',
    label: '官方博客',
    url: 'https://www.onestream.com/blog/',
    caveat: '博客列表不写日期，逐篇进详情页读 datePublished；偏 FP&A / 合并报表方法论',
  },
  'ms-dynamics': {
    status: 'active',
    label: '官方博客',
    url: 'https://www.microsoft.com/en-us/dynamics-365/blog/feed/',
    caveat: '官方博客 RSS 自带发布时间，只留标题含财务 / ERP / Business Central 的条目（CRM 类不进本主题）',
  },
  /**
   * AI 移动端：全部走 App Store 公开 lookup 接口（版本号 + 发布时间 + 发布说明）。
   * 它只返回**当前版本**、拿不到历史——某轮没跑就永久丢掉那一次发版，
   * 所以这类信源对「每天都要跑」最敏感。发布说明由开发者自填，可能只有一句「体验优化」。
   */
  quark: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id1160172628',
    caveat: 'App Store 只返回当前版本，没有历史版本；发布说明多为「体验优化」这类占位文案',
  },
  'nami-ai': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6737763506',
    caveat: 'App Store 只返回当前版本，没有历史版本',
  },
  metaso: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6478196963',
    caveat: 'App Store 只返回当前版本；秘塔近三个月未发版，长期空属正常',
  },
  perplexity: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/us/app/id1668000334',
    caveat:
      '取美区商店（国内未上架），发布说明为英文；产品动态与 Computer Agent 在「AI 工作台 · Perplexity Computer」下',
  },
  'doubao-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6459478672',
    caveat: '只看 App 版本迭代；产品动态与生态动作在「AI 工作台 · 豆包」下',
  },
  'qwen-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6466733523',
    caveat: '只看 App 版本迭代；模型发版在「大模型更新」下',
  },
  'ernie-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6446882473',
    caveat: '应用商店里已更名「文心」；模型发版在「大模型更新」下',
  },
  'kimi-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6474233312',
    caveat: '只看 App 版本迭代；模型发版在「大模型更新」下',
  },
  'deepseek-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6737597349',
    caveat: '只看 App 版本迭代；模型发版在「大模型更新」下',
  },
  'workbuddy-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6761374913',
    caveat: '只看 App 版本迭代；产品动态与生态动作在「AI 工作台 · WorkBuddy」下',
  },
  yuanbao: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6480446430',
    caveat: '腾讯元宝只有移动端主入口，发布说明通常较具体（模型上线 / 功能升级）',
  },
  ima: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6737188438',
    caveat: '发布说明多为「修复已知问题」，版本号本身是主要信号',
  },
  'qoder-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6768317705',
    caveat: 'Qoder 的移动端（iOS）版本；IDE 桌面端进展在「AI 编程」下',
  },
  'coze-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6747420043',
    caveat: '发布说明多为「修复了一些已知问题」，版本号本身是主要信号',
  },
  jimeng: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6503676563',
    caveat: '即梦（图片 / 视频生成），发布说明常带新模型名称',
  },
  'doubao-study': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6469102455',
    caveat: '字节的教育向 AI 助手，与「豆包」是两个独立 App',
  },
  maoxiang: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6475000292',
    caveat: '字节的 AI 角色扮演 / 剧情产品，发布说明较笼统',
  },
  'trae-app': {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6761400733',
    caveat: '字节的 AI 编程 App（与桌面端 Trae 分开跟踪），发版节奏慢',
  },
  kling: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6670396916',
    caveat: '快手可灵，发布说明常带新模型 / 新模板能力',
  },
  xingye: {
    status: 'active',
    label: 'App Store 版本',
    url: 'https://apps.apple.com/cn/app/id6463076337',
    caveat: 'MiniMax 的 AI 角色互动产品，发版频繁、说明偏功能向',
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
