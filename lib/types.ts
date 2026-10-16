/** 主题（一级 Tab）标识 */
export type TopicId = 'super-agent' | 'ai-drama' | 'llm-update' | 'ai-coding';

/** 厂商（二级 Tab）标识 */
export type VendorId =
  /* 超级智能体 */
  | 'openai'
  | 'codex'
  | 'anthropic'
  | 'google'
  | 'meta-muse'
  | 'tencent-workbuddy'
  | 'bytedance-doubao'
  | 'bytedance-coze'
  | 'alibaba-qwen'
  | 'qoderwake'
  | 'eastmoney-miaoxiang'
  | 'xiaomi-mimo'
  | 'qwen-office'
  /** 发现型：Product Hunt 上当前在榜的 AI 新产品（榜单快照，非某家厂商） */
  | 'product-hunt'
  /* AI 漫剧 */
  | 'hongguo'
  | 'douyin-drama'
  | 'kuaishou-drama'
  | 'ai-drama-insight'
  /* 大模型更新 */
  | 'deepseek'
  | 'moonshot-kimi'
  | 'zhipu'
  | 'minimax'
  | 'tencent-hunyuan'
  | 'baidu-ernie'
  | 'meta-muse-spark'
  | 'worldlabs'
  /* AI 编程 */
  | 'cursor'
  | 'trae'
  | 'claude-code'
  | 'github-copilot'
  | 'vscode'
  | 'replit'
  /** 发现型：GitHub Trending 上当下涨得最快的 AI 开源项目（榜单快照） */
  | 'github-trending';

/** 信源类型 —— 决定卡片上「来源」标签的文案 */
export type SourceType =
  | 'official-blog'
  | 'changelog'
  | 'release-note'
  | 'official-post'
  | 'media'
  /** 榜单 / 数据快照类（AI 漫剧的热度榜） */
  | 'ranking';

/** 结构化指标：榜单热度、播放增量这类「不是文本」的数值 */
export interface Metric {
  /** 指标名，如「红果热度」「播放增量」 */
  label: string;
  /** 指标值，如「6814W」 */
  value: string;
}

/** 大模型更新主题下的模型类型分类 */
export type ModelType = 'llm' | 'multimodal' | 'world';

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
  /** 结构化指标（榜单热度、播放增量…）。AI 漫剧类条目会带 */
  metrics?: Metric[];
  /** 分类标签：大模型更新主题用它标「模型类型」（llm / multimodal / world） */
  tags?: string[];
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

/**
 * 「AI 圈在读」条目 —— 某一天的编辑精选文章清单（一天一条）。
 *
 * 它既不是厂商也不是产品，所以**不能**塞进 NewsItem（那会污染「主题 → 厂商」模型）。
 * 独立成一条数据线：写入 data/reading/ 快照，页面由 /reading 独立呈现，
 * 不参与任何主题、厂商 Tab 与「来源」筛选。
 */
export interface ReadingEntry {
  /** 全局唯一：waytoagi:YYYY-MM-DD，用于跨批次去重 */
  id: string;
  /** 这一天，北京时间 YYYY-MM-DD */
  date: string;
  /** 该日精选的原文页 */
  url: string;
  /** 当天精选的文章标题清单 */
  posts: string[];
  /** 精选来源，目前恒为 WaytoAGI */
  source: string;
}

/** 一次「AI 圈在读」抓取的产出，对应 data/reading/ 下的一个 JSON 文件 */
export interface ReadingSnapshot {
  /** 数据覆盖日期（北京时间）YYYY-MM-DD */
  date: string;
  /** 本批次生成时间，ISO 8601 */
  generatedAt: string;
  /** demo = 内置示例数据，live = 真实抓取 */
  source: 'demo' | 'live';
  entries: ReadingEntry[];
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

/** 「AI 圈在读」页面聚合后的数据包 */
export interface ReadingFeed {
  /** 跨批次去重后、按日期倒序的全部精选 */
  entries: ReadingEntry[];
  /** 「现在」的基准时间（最近一次快照生成时间） */
  now: string;
  /** 最近一次数据刷新时间 */
  latestGeneratedAt: string | null;
  /** 当前展示的是否含示例数据 */
  isDemo: boolean;
  /** 涵盖了多少个批次的快照 */
  snapshotCount: number;
}
