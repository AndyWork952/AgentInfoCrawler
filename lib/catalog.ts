import type { Topic, Vendor, VendorId, TopicId, SourceType } from './types';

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
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    company: 'Perplexity AI',
    color: '#7F77DD',
    tint: 'rgba(127,119,221,0.12)',
    homepage: 'https://www.perplexity.ai/hub',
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
      'perplexity',
      'tencent-workbuddy',
      'bytedance-doubao',
      'bytedance-coze',
      'alibaba-qwen',
      'qoderwake',
      'eastmoney-miaoxiang',
      'xiaomi-mimo',
    ],
    available: true,
  },
  {
    id: 'ai-drama',
    name: 'AI 漫剧',
    description: 'AI 短剧 / 漫剧赛道的内容生成工具与平台动态',
    vendors: [],
    available: false,
  },
  {
    id: 'llm-update',
    name: '大模型更新',
    description: '国内外基础大模型的版本发布与能力迭代',
    vendors: [],
    available: false,
  },
  {
    id: 'ai-coding',
    name: 'AI 编程',
    description: 'AI 编程助手与代码 Agent 的产品进展',
    vendors: [],
    available: false,
  },
];

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  'official-blog': '官方博客',
  changelog: '更新日志',
  'release-note': '模型公告',
  media: '媒体报道',
};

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
