import type { Topic, Vendor, VendorId, TopicId, SourceType, ModelType } from './types';

/**
 * 厂商字典。新增厂商只改这里 + 在某个主题的 vendors 里引用即可，
 * 页面会自动多出一个二级 Tab。
 */
export const VENDORS: Record<VendorId, Vendor> = {
  openai: {
    id: 'openai',
    name: 'ChatGPT',
    company: 'OpenAI',
    color: '#1D9E75',
    tint: 'rgba(29,158,117,0.10)',
    homepage: 'https://openai.com/news',
  },
  codex: {
    id: 'codex',
    name: 'Codex',
    company: 'OpenAI',
    color: '#0F6E56',
    tint: 'rgba(15,110,86,0.10)',
    homepage: 'https://developers.openai.com/codex',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Claude',
    company: 'Anthropic',
    color: '#D85A30',
    tint: 'rgba(216,90,48,0.10)',
    homepage: 'https://www.anthropic.com/news',
  },
  google: {
    id: 'google',
    name: 'Gemini',
    company: 'Google',
    color: '#378ADD',
    tint: 'rgba(55,138,221,0.10)',
    homepage: 'https://deepmind.google/blog',
  },
  'meta-muse': {
    id: 'meta-muse',
    name: 'Muse',
    company: 'Meta',
    color: '#0866FF',
    tint: 'rgba(8,102,255,0.10)',
    homepage: 'https://about.fb.com/news/',
  },
  'tencent-workbuddy': {
    id: 'tencent-workbuddy',
    name: 'WorkBuddy',
    company: '腾讯',
    color: '#185FA5',
    tint: 'rgba(24,95,165,0.10)',
    homepage: 'https://www.workbuddy.cn',
  },
  'bytedance-doubao': {
    id: 'bytedance-doubao',
    name: '豆包',
    company: '字节跳动',
    color: '#534AB7',
    tint: 'rgba(83,74,183,0.10)',
    homepage: 'https://www.volcengine.com',
  },
  'bytedance-coze': {
    id: 'bytedance-coze',
    name: '扣子 Coze',
    company: '字节跳动',
    color: '#D4537E',
    tint: 'rgba(212,83,126,0.10)',
    homepage: 'https://docs.coze.cn/recent-updates',
  },
  'alibaba-qwen': {
    id: 'alibaba-qwen',
    name: '通义千问',
    company: '阿里巴巴',
    color: '#BA7517',
    tint: 'rgba(186,117,23,0.12)',
    homepage: 'https://tongyi.aliyun.com',
  },
  qoderwake: {
    id: 'qoderwake',
    name: 'QoderWake',
    company: '阿里巴巴',
    color: '#639922',
    tint: 'rgba(99,153,34,0.12)',
    homepage: 'https://qoder.com/qoderwake',
  },
  'eastmoney-miaoxiang': {
    id: 'eastmoney-miaoxiang',
    name: '妙想 Work',
    company: '东方财富',
    color: '#D92D20',
    tint: 'rgba(217,45,32,0.10)',
    homepage: 'https://ai.eastmoney.com/work',
  },
  'xiaomi-mimo': {
    id: 'xiaomi-mimo',
    name: 'MiMo 桌面端',
    company: '小米',
    color: '#FF6900',
    tint: 'rgba(255,105,0,0.10)',
    homepage: 'https://mimo.mi.com/docs/zh-CN/updates/feature/desktop',
  },
  'qwen-office': {
    id: 'qwen-office',
    name: '千问办公',
    company: '阿里巴巴',
    color: '#7F77DD',
    tint: 'rgba(127,119,221,0.10)',
    homepage: 'https://qwenwork.cn/',
  },
  'baidu-kuku': {
    id: 'baidu-kuku',
    name: '库库AI',
    company: '百度',
    color: '#1E6FE8',
    tint: 'rgba(30,111,232,0.10)',
    homepage: 'https://kukuai.cn/',
  },
  manus: {
    id: 'manus',
    name: 'Manus',
    company: '蝴蝶效应',
    color: '#0D9488',
    tint: 'rgba(13,148,136,0.10)',
    homepage: 'https://manus.im/',
  },
  'wps-lingxi': {
    id: 'wps-lingxi',
    name: 'WPS 灵犀',
    company: '金山办公',
    color: '#E31C23',
    tint: 'rgba(227,28,35,0.10)',
    homepage: 'https://www.lingxi.cn/',
  },
  'baidu-dazi': {
    id: 'baidu-dazi',
    name: '百度搭子',
    company: '百度智能云',
    color: '#2468F2',
    tint: 'rgba(36,104,242,0.10)',
    homepage: 'https://cloud.baidu.com/product/dumate.html',
  },
  'perplexity-computer': {
    id: 'perplexity-computer',
    name: 'Perplexity Computer',
    company: 'Perplexity',
    color: '#20808D',
    tint: 'rgba(32,128,141,0.10)',
    homepage: 'https://www.perplexity.ai/hub/blog/introducing-perplexity-computer',
  },
  'kimi-work': {
    id: 'kimi-work',
    name: 'Kimi Work',
    company: '月之暗面',
    color: '#5B5BD6',
    tint: 'rgba(91,91,214,0.10)',
    homepage: 'https://www.kimi.com/products/kimi-work',
  },

  /* ─────────────── AI 漫剧 ─────────────── */

  hongguo: {
    id: 'hongguo',
    name: '红果短剧',
    company: '字节跳动',
    color: '#E5484D',
    tint: 'rgba(229,72,77,0.10)',
    homepage: 'https://www.hongguoapp.cn/',
  },
  'douyin-drama': {
    id: 'douyin-drama',
    name: '抖音短剧',
    company: '字节跳动',
    color: '#2F2F33',
    tint: 'rgba(47,47,51,0.09)',
    homepage: 'https://www.douyin.com/',
  },
  'kuaishou-drama': {
    id: 'kuaishou-drama',
    name: '快手短剧',
    company: '快手',
    color: '#FF5000',
    tint: 'rgba(255,80,0,0.10)',
    homepage: 'https://www.kuaishou.com/',
  },
  'ai-drama-insight': {
    id: 'ai-drama-insight',
    name: '行业情报',
    company: 'DataEye 等',
    color: '#8A6D3B',
    tint: 'rgba(138,109,59,0.12)',
    homepage: 'https://www.dataeye.com/',
  },

  /* ─────────────── 大模型更新 ─────────────── */

  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    company: '深度求索',
    color: '#4D6BFE',
    tint: 'rgba(77,107,254,0.10)',
    homepage: 'https://api-docs.deepseek.com/zh-cn/updates',
  },
  'moonshot-kimi': {
    id: 'moonshot-kimi',
    name: 'Kimi',
    company: '月之暗面',
    color: '#5B5BD6',
    tint: 'rgba(91,91,214,0.10)',
    homepage: 'https://platform.moonshot.cn/docs/update',
  },
  zhipu: {
    id: 'zhipu',
    name: '智谱 GLM',
    company: '智谱 AI',
    color: '#3859FF',
    tint: 'rgba(56,89,255,0.10)',
    homepage: 'https://open.bigmodel.cn/dev/updates',
  },
  minimax: {
    id: 'minimax',
    name: 'MiniMax',
    company: 'MiniMax',
    color: '#EC5B4C',
    tint: 'rgba(236,91,76,0.10)',
    homepage: 'https://www.minimaxi.com/news',
  },
  'tencent-hunyuan': {
    id: 'tencent-hunyuan',
    name: '腾讯混元',
    company: '腾讯',
    color: '#0E9F6E',
    tint: 'rgba(14,159,110,0.10)',
    homepage: 'https://hunyuan.tencent.com/',
  },
  'baidu-ernie': {
    id: 'baidu-ernie',
    name: '文心 ERNIE',
    company: '百度',
    color: '#2932E1',
    tint: 'rgba(41,50,225,0.10)',
    homepage: 'https://ernie.baidu.com/',
  },
  'meta-muse-spark': {
    id: 'meta-muse-spark',
    name: 'Meta 模型',
    company: 'Meta',
    color: '#3B4FD8',
    tint: 'rgba(59,79,216,0.10)',
    homepage: 'https://about.fb.com/news/',
  },
  worldlabs: {
    id: 'worldlabs',
    name: 'World Labs',
    company: 'World Labs',
    color: '#7C3AED',
    tint: 'rgba(124,58,237,0.10)',
    homepage: 'https://www.worldlabs.ai/blog',
  },
  'xai-grok': {
    id: 'xai-grok',
    name: 'Grok',
    company: 'xAI',
    color: '#111827',
    tint: 'rgba(17,24,39,0.08)',
    homepage: 'https://x.ai/news',
  },
  stepfun: {
    id: 'stepfun',
    name: '阶跃星辰',
    company: '阶跃星辰',
    color: '#F59E0B',
    tint: 'rgba(245,158,11,0.12)',
    homepage: 'https://www.stepfun.com/news',
  },

  /* ─────────────── AI 编程 ─────────────── */

  cursor: {
    id: 'cursor',
    name: 'Cursor',
    company: 'Anysphere',
    color: '#4B5563',
    tint: 'rgba(75,85,99,0.10)',
    homepage: 'https://cursor.com/changelog',
  },
  trae: {
    id: 'trae',
    name: 'Trae',
    company: '字节跳动',
    color: '#D4380D',
    tint: 'rgba(212,56,13,0.10)',
    homepage: 'https://www.trae.ai/',
  },
  'claude-code': {
    id: 'claude-code',
    name: 'Claude Code',
    company: 'Anthropic',
    color: '#D97757',
    tint: 'rgba(217,119,87,0.12)',
    homepage: 'https://docs.claude.com/en/docs/claude-code/overview',
  },
  'github-copilot': {
    id: 'github-copilot',
    name: 'GitHub Copilot',
    company: 'GitHub',
    color: '#57606A',
    tint: 'rgba(87,96,106,0.10)',
    homepage: 'https://github.blog/changelog/label/copilot/',
  },
  vscode: {
    id: 'vscode',
    name: 'VS Code',
    company: 'Microsoft',
    color: '#007ACC',
    tint: 'rgba(0,122,204,0.10)',
    homepage: 'https://code.visualstudio.com/updates',
  },
  replit: {
    id: 'replit',
    name: 'Replit',
    company: 'Replit',
    color: '#F26207',
    tint: 'rgba(242,98,7,0.10)',
    homepage: 'https://docs.replit.com/updates',
  },
  'google-antigravity': {
    id: 'google-antigravity',
    name: 'Antigravity',
    company: 'Google',
    color: '#4285F4',
    tint: 'rgba(66,133,244,0.10)',
    homepage: 'https://antigravity.google/',
  },
  'cognition-devin': {
    id: 'cognition-devin',
    name: 'Devin Desktop',
    company: 'Cognition',
    color: '#6366F1',
    tint: 'rgba(99,102,241,0.10)',
    homepage: 'https://docs.devin.ai/desktop/changelog',
  },
  /* ─────────────── 财务 AI ─────────────── */

  hose: {
    id: 'hose',
    name: '合思 HOSE-AI',
    company: '合思',
    color: '#1F9E8F',
    tint: 'rgba(31,158,143,0.10)',
    homepage: 'https://www.hosecloud.com/blog',
  },
  maycur: {
    id: 'maycur',
    name: '每刻',
    company: '每刻科技',
    color: '#4B5BD6',
    tint: 'rgba(75,91,214,0.10)',
    homepage: 'https://www.maycur.com/news',
  },
  ramp: {
    id: 'ramp',
    name: 'Ramp',
    company: 'Ramp',
    color: '#F4C95D',
    tint: 'rgba(244,201,93,0.16)',
    homepage: 'https://ramp.com/product-releases',
  },
  expensify: {
    id: 'expensify',
    name: 'Expensify',
    company: 'Expensify',
    color: '#0B7A5A',
    tint: 'rgba(11,122,90,0.10)',
    homepage: 'https://use.expensify.com/blog',
  },
  xero: {
    id: 'xero',
    name: 'Xero JAX',
    company: 'Xero',
    color: '#13B5EA',
    tint: 'rgba(19,181,234,0.12)',
    homepage: 'https://blog.xero.com/',
  },
  onestream: {
    id: 'onestream',
    name: 'OneStream',
    company: 'OneStream',
    color: '#5B2C83',
    tint: 'rgba(91,44,131,0.10)',
    homepage: 'https://www.onestream.com/blog/',
  },
  'ms-dynamics': {
    id: 'ms-dynamics',
    name: 'Dynamics 365',
    company: 'Microsoft',
    color: '#0078D4',
    tint: 'rgba(0,120,212,0.10)',
    homepage: 'https://www.microsoft.com/en-us/dynamics-365/blog/',
  },

  /* ─────────────── AI 移动端（App Store 版本） ─────────────── */

  quark: {
    id: 'quark',
    name: '夸克',
    company: '阿里巴巴',
    color: '#5A5AF5',
    tint: 'rgba(90,90,245,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id1160172628',
  },
  'nami-ai': {
    id: 'nami-ai',
    name: '纳米AI',
    company: '360',
    color: '#22B573',
    tint: 'rgba(34,181,115,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6737763506',
  },
  metaso: {
    id: 'metaso',
    name: '秘塔AI搜索',
    company: '秘塔科技',
    color: '#3D5AFE',
    tint: 'rgba(61,90,254,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6478196963',
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    company: 'Perplexity',
    color: '#20808D',
    tint: 'rgba(32,128,141,0.12)',
    homepage: 'https://apps.apple.com/us/app/id1668000334',
  },
  'doubao-app': {
    id: 'doubao-app',
    name: '豆包 App',
    company: '字节跳动',
    color: '#534AB7',
    tint: 'rgba(83,74,183,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6459478672',
  },
  'qwen-app': {
    id: 'qwen-app',
    name: '千问 App',
    company: '阿里巴巴',
    color: '#BA7517',
    tint: 'rgba(186,117,23,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6466733523',
  },
  'ernie-app': {
    id: 'ernie-app',
    name: '文心 App',
    company: '百度',
    color: '#2932E1',
    tint: 'rgba(41,50,225,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6446882473',
  },
  'kimi-app': {
    id: 'kimi-app',
    name: 'Kimi App',
    company: '月之暗面',
    color: '#111827',
    tint: 'rgba(17,24,39,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6474233312',
  },
  'deepseek-app': {
    id: 'deepseek-app',
    name: 'DeepSeek App',
    company: '深度求索',
    color: '#4D6BFE',
    tint: 'rgba(77,107,254,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6737597349',
  },
  'workbuddy-app': {
    id: 'workbuddy-app',
    name: 'WorkBuddy App',
    company: '腾讯',
    color: '#185FA5',
    tint: 'rgba(24,95,165,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6761374913',
  },
  yuanbao: {
    id: 'yuanbao',
    name: '元宝',
    company: '腾讯',
    color: '#2B5CE6',
    tint: 'rgba(43,92,230,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6480446430',
  },
  ima: {
    id: 'ima',
    name: 'ima',
    company: '腾讯',
    color: '#00A4FF',
    tint: 'rgba(0,164,255,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6737188438',
  },
  'qoder-app': {
    id: 'qoder-app',
    name: 'Qoder App',
    company: '阿里巴巴',
    color: '#6C4CF1',
    tint: 'rgba(108,76,241,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6768317705',
  },
  'coze-app': {
    id: 'coze-app',
    name: '扣子 App',
    company: '字节跳动',
    color: '#4D53E0',
    tint: 'rgba(77,83,224,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6747420043',
  },
  jimeng: {
    id: 'jimeng',
    name: '即梦',
    company: '字节跳动',
    color: '#00C2B2',
    tint: 'rgba(0,194,178,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6503676563',
  },
  'doubao-study': {
    id: 'doubao-study',
    name: '豆包爱学',
    company: '字节跳动',
    color: '#FF7A45',
    tint: 'rgba(255,122,69,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6469102455',
  },
  maoxiang: {
    id: 'maoxiang',
    name: '猫箱',
    company: '字节跳动',
    color: '#FF6B9A',
    tint: 'rgba(255,107,154,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6475000292',
  },
  'trae-app': {
    id: 'trae-app',
    name: 'TRAE App',
    company: '字节跳动',
    color: '#D4380D',
    tint: 'rgba(212,56,13,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6761400733',
  },
  kling: {
    id: 'kling',
    name: '可灵 AI',
    company: '快手',
    color: '#FF5000',
    tint: 'rgba(255,80,0,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6670396916',
  },
  xingye: {
    id: 'xingye',
    name: '星野',
    company: 'MiniMax',
    color: '#EC5B4C',
    tint: 'rgba(236,91,76,0.10)',
    homepage: 'https://apps.apple.com/cn/app/id6463076337',
  },

  /**
   * 发现型条目：GitHub 上当下涨得最快的开源项目。
   *
   * 已迁出主题体系 —— 它没有「发布时间」、不属于任何厂商，做进时间流里很别扭，
   * 现在由独立页 /trending 呈现（数据走 data/trending/）。
   * 这条定义保留是为了让历史快照里的旧条目仍能安全解析（数据层已把未登记在任何主题下的
   * 厂商条目过滤掉，页面上不会再出现）。
   */
  'github-trending': {
    id: 'github-trending',
    name: '开源风向',
    company: 'GitHub',
    color: '#2DA44E',
    tint: 'rgba(45,164,78,0.10)',
    homepage: 'https://github.com/trending',
  },
};

/**
 * 主题字典。第一版只上线「AI 工作台」（原名「超级智能体」，改名见 M28b），其余先占位。
 */
export const TOPICS: Topic[] = [
  {
    /**
     * 边界：这里只放「AI 工作台 / Agent 产品」——能替人干活的那一层。
     * ChatGPT / Claude / Gemini / 通义千问 这类基础模型公司不进这里（它们的动态统一归
     * 「大模型更新」），否则同一个厂商会在两个主题各挂一个同名 Tab，点进去内容还不一样。
     */
    id: 'super-agent',
    name: 'AI 工作台',
    description: 'AI 工作台与 Agent 型产品：能替人干活的那些工具',
    vendors: [
      'tencent-workbuddy',
      'bytedance-doubao',
      'bytedance-coze',
      'qoderwake',
      'qwen-office',
      'eastmoney-miaoxiang',
      'xiaomi-mimo',
      'baidu-kuku',
      'baidu-dazi',
      'wps-lingxi',
      'manus',
      'kimi-work',
      'perplexity-computer',
      'meta-muse',
    ],
    available: true,
  },
  {
    /**
     * 移动端不是「产品品类」而是「分发形态」，所以这里不重收 AI 工作台的厂商：
     * 豆包 / 千问 / 文心 / Kimi / DeepSeek 一律以「App」后缀另立 id，
     * 观察的是「App 版本怎么迭代」，与「AI 工作台」里的产品动态互不覆盖。
     * 边界：只收 App Store 上有独立版本节奏的移动优先产品；
     * 桌面 / Web 端的更新不进这里（那属于 AI 工作台）。
     */
    id: 'ai-mobile',
    name: 'AI 移动端',
    description: '移动端 AI 助手的 App 版本迭代与发布说明',
    vendors: [
      // 阿里系
      'quark',
      'qwen-app',
      'qoder-app',
      // 字节系
      'doubao-app',
      'coze-app',
      'jimeng',
      'doubao-study',
      'maoxiang',
      'trae-app',
      // 腾讯系
      'yuanbao',
      'workbuddy-app',
      'ima',
      // 其他
      'ernie-app',
      'kimi-app',
      'deepseek-app',
      'nami-ai',
      'metaso',
      'perplexity',
      'kling',
      'xingye',
    ],
    available: true,
  },
  {
    /**
     * 财务是「AI 工作台」里最垂直、也最值得单独看的一层：费控 / 报销 / 月结 / 合并报表
     * 这类任务的自动化程度，和通用办公 Agent 不是一套评价标准。
     * 边界：必须接账本 / 凭证 / 单据，Agent 能多步执行且有审计痕迹；
     * 通用大模型、纯记账开票 SaaS（没有 Agent 执行）、单点 OCR、行情资讯都不进这里。
     */
    id: 'finance-ai',
    name: '财务 AI',
    description: '财务 / 费控 / 月结 / ERP 方向的 AI 工作台与 Agent',
    vendors: [
      'hose',
      'maycur',
      'ramp',
      'expensify',
      'xero',
      'onestream',
      'ms-dynamics',
    ],
    available: true,
  },
  {
    id: 'llm-update',
    name: '大模型更新',
    description: '模型厂商的版本发布与能力迭代',
    vendors: [
      'deepseek',
      'alibaba-qwen',
      'moonshot-kimi',
      'zhipu',
      'minimax',
      'tencent-hunyuan',
      'baidu-ernie',
      'stepfun',
      'openai',
      'anthropic',
      'google',
      'meta-muse-spark',
      'xai-grok',
      'worldlabs',
    ],
    available: true,
  },
  {
    id: 'ai-coding',
    name: 'AI 编程',
    description: 'AI 编程助手与代码 Agent 的产品进展',
    vendors: [
      'cursor',
      'trae',
      'codex',
      'claude-code',
      'google-antigravity',
      'cognition-devin',
      'bytedance-coze',
      'qoderwake',
      'github-copilot',
      'vscode',
      'replit',
    ],
    available: true,
  },
  {
    /**
     * 放在主题行最后：漫剧是「内容赛道」的情报，与前面四个「工具 / 模型」主题不是同一类视角，
     * 排在末尾不打断 AI 工具侧的浏览路径。
     */
    id: 'ai-drama',
    name: 'AI 漫剧',
    description: 'AI 漫剧 / 短剧赛道的平台榜单、爆款剧集与行业动向',
    vendors: ['hongguo', 'douyin-drama', 'kuaishou-drama', 'ai-drama-insight'],
    available: true,
  },
];

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  'official-blog': '官方博客',
  changelog: '更新日志',
  'release-note': '模型公告',
  'official-post': '官方发布',
  media: '媒体报道',
  ranking: '榜单',
};

/**
 * 「大模型更新」主题下的模型类型。抓取时按标题/摘要关键词打标（见 scripts/sources/models.ts），
 * 前端据此做二级筛选。顺序即筛选按钮的展示顺序。
 */
export const MODEL_TYPE_ORDER: ModelType[] = ['llm', 'multimodal', 'world'];

export const MODEL_TYPE_LABEL: Record<ModelType, string> = {
  llm: '大语言模型',
  multimodal: '多模态',
  world: '世界模型',
};

/** 模型类型的简短说明，用作筛选按钮的悬浮提示 */
export const MODEL_TYPE_HINT: Record<ModelType, string> = {
  llm: '纯文本 / 代码的大语言模型',
  multimodal: '图像、视频、语音等多模态能力',
  world: '世界模型 / 空间智能方向',
};

export function isModelType(value: string): value is ModelType {
  return (MODEL_TYPE_ORDER as string[]).includes(value);
}

/**
 * 当前仍在运行的厂商 id 集合。
 *
 * 下线厂商（例如已移除的 product-hunt）的条目与 health 记录还留在历史快照里，
 * 任何「当前状态」类的统计都必须把它排除——否则页面会显示一路已经不存在的信源。
 * 抓取脚本与页面都应该用这一份定义，避免两边口径漂移。
 */
export const ACTIVE_VENDOR_IDS = new Set<string>(TOPICS.flatMap((t) => t.vendors));

/** 独立数据线（不是厂商）：health 里的 id 形如 `line/reading`、`line/trending` */
export const STANDALONE_VENDOR_ID = 'line';

export function getTopic(id: TopicId): Topic {
  const topic = TOPICS.find((t) => t.id === id);
  if (!topic) throw new Error(`未知主题: ${id}`);
  return topic;
}

export function getVendor(id: VendorId): Vendor {
  const vendor = VENDORS[id];
  if (!vendor) throw new Error(`未知厂商: ${id}`);
  return vendor;
}
