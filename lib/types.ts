/** 主题（一级 Tab）标识 */
export type TopicId = 'super-agent' | 'ai-drama' | 'llm-update' | 'ai-coding';

/** 厂商（二级 Tab）标识 */
export type VendorId =
  | 'openai'
  | 'codex'
  | 'anthropic'
  | 'google'
  | 'tencent-workbuddy'
  | 'bytedance-doubao'
  | 'bytedance-coze'
  | 'alibaba-qwen'
  | 'qoderwake'
  | 'eastmoney-miaoxiang'
  | 'xiaomi-mimo';

/** 信源类型 —— 决定卡片上「来源」标签的文案 */
export type SourceType = 'official-blog' | 'changelog' | 'release-note' | 'official-post' | 'media';

export interface Vendor {
  id: VendorId;
  /** 二级 Tab 上的显示名，尽量用产品名 */
  name: string;
  /** 所属公司/团队 */
  company: string;
  /** 该厂商的主题色，用于卡片左侧色条与标签 */
  color: string;
  /** 主题色的浅色底，用于标签背景 */
  tint: string;
  /** 官网，空态时展示 */
  homepage?: string;
}

export interface Topic {
  id: TopicId;
  name: string;
  description: string;
  /** 该主题下要追踪的厂商，顺序即二级 Tab 顺序 */
  vendors: VendorId[];
  /** 是否已上线。false 时页面只显示「筹备中」 */
  available: boolean;
}

export interface NewsItem {
  /** 全局唯一，用来源网址或 来源+标题 的哈希，用于跨批次去重 */
  id: string;
  topicId: TopicId;
  vendorId: VendorId;
  /** 原文标题 */
  title: string;
  /** 中文标题（未接入摘要模型时与 title 相同） */
  titleZh: string;
  /** 原文摘要 / 正文片段，来自信源本身 */
  summary?: string;
  /** 中文摘要，可能为空 */
  summaryZh: string;
  /** 原文链接 */
  url: string;
  /** 信源名称，如「官方博客」「更新日志」 */
  sourceName: string;
  sourceType: SourceType;
  /** 原始发布时间，ISO 8601 带时区 */
  publishedAt: string;
  /** 原文语言 */
  lang: 'zh' | 'en';
}

/** 一次抓取产出的快照，对应 data/snapshots/ 下的一个 JSON 文件 */
export interface Snapshot {
  /** 数据覆盖日期（北京时间）YYYY-MM-DD */
  date: string;
  /** 本批次生成时间，ISO 8601 */
  generatedAt: string;
  /** demo = 内置示例数据，live = 真实抓取 */
  source: 'demo' | 'live';
  items: NewsItem[];
}

/** 页面聚合后的数据包 */
export interface Feed {
  items: NewsItem[];
  /** 「现在」的基准时间（取最近一次快照的生成时间），用于计算相对时间与统计窗口 */
  now: string;
  /** 最近一次数据刷新的时间 */
  latestGeneratedAt: string | null;
  /** 涵盖了多少个批次的快照 */
  snapshotCount: number;
  /** 当前展示的是否为示例数据 */
  isDemo: boolean;
}
