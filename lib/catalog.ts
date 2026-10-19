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

  /**
   * 发现型条目：不是一家厂商，而是「当天冒出来的 AI 新产品」这一路信号。
   * 挂在独立主题「新品雷达」下，不往厂商堆里塞——它回答的是另一个问题。
   */
  'product-hunt': {
    id: 'product-hunt',
    name: '新品雷达',
    company: 'Product Hunt',
    color: '#DA552F',
    tint: 'rgba(218,85,47,0.10)',
    homepage: 'https://www.producthunt.com/leaderboard/daily',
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
    name: 'Muse Spark',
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
 * 主题字典。第一版只上线「超级智能体」，其余先占位。
 */
export const TOPICS: Topic[] = [
  {
    id: 'super-agent',
    name: '超级智能体',
    description: '各家 Agent 型产品的功能更新、能力升级与生态动作',
    vendors: [
      'openai',
      'codex',
      'anthropic',
      'google',
      'meta-muse',
      'tencent-workbuddy',
      'bytedance-doubao',
      'bytedance-coze',
      'alibaba-qwen',
      'qoderwake',
      'eastmoney-miaoxiang',
      'xiaomi-mimo',
      'qwen-office',
      'baidu-kuku',
    ],
    available: true,
  },
  {
    /**
     * 单独成一个主题，而不是塞进「超级智能体」当第 14 个厂商。
     * 它讲的是「市面上又冒出了哪些新玩家」，和「我盯着的那几家今天做了什么」
     * 是两个问题；混在一起时，一天 20 多条新品会把真实厂商的动态整个压住。
     */
    id: 'new-products',
    name: '新品雷达',
    description: 'Product Hunt 当日榜：AI 新产品按社区投票排名，用来发现还没进视野的新玩家',
    vendors: ['product-hunt'],
    available: true,
  },
  {
    id: 'llm-update',
    name: '大模型更新',
    description: '国内外基础大模型的版本发布与能力迭代',
    vendors: [
      'deepseek',
      'alibaba-qwen',
      'moonshot-kimi',
      'zhipu',
      'minimax',
      'tencent-hunyuan',
      'baidu-ernie',
      'openai',
      'anthropic',
      'google',
      'meta-muse-spark',
      'worldlabs',
    ],
    available: true,
  },
  {
    id: 'ai-coding',
    name: 'AI 编程',
    description: 'AI 编程助手与代码 Agent 的产品进展',
    vendors: ['cursor', 'trae', 'codex', 'claude-code', 'bytedance-coze', 'qoderwake', 'github-copilot', 'vscode', 'replit'],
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
