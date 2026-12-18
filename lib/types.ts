/** 主题（一级 Tab）标识 */
export type TopicId =
  | 'super-agent'
  | 'ai-mobile'
  | 'finance-ai'
  | 'llm-update'
  | 'ai-coding'
  | 'ai-drama';

/** 厂商（二级 Tab）标识 */
export type VendorId =
  /* AI 工作台 */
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
  /* 百度文库 / 网盘的通用办公智能体（原 GenFlow） */
  | 'baidu-kuku'
  /* 通用云端 Agent 工作台（蝴蝶效应） */
  | 'manus'
  /* 金山办公 AI 办公助手（灵犀 / Comate） */
  | 'wps-lingxi'
  /* 百度智能云通用办公智能体（DuMate） */
  | 'baidu-dazi'
  /* Perplexity 的研究 / 执行型 Agent（与移动端 App 分列） */
  | 'perplexity-computer'
  /* 月之暗面桌面 Agent（与「大模型更新 · Kimi」分列） */
  | 'kimi-work'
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
  /* xAI：Grok 系列模型（官方 API 更新日志） */
  | 'xai-grok'
  /* 阶跃星辰：Step 系列基座模型 */
  | 'stepfun'
  /* AI 编程 */
  | 'cursor'
  | 'trae'
  | 'claude-code'
  | 'github-copilot'
  | 'vscode'
  | 'replit'
  /* Google 的 agentic 开发平台（不是基座模型） */
  | 'google-antigravity'
  /* Cognition：Devin Desktop（原 Windsurf） */
  | 'cognition-devin'
  /* 财务 AI */
  | 'hose'
  | 'maycur'
  | 'ramp'
  | 'expensify'
  | 'xero'
  | 'onestream'
  | 'ms-dynamics'
  /* AI 移动端 —— App Store 版本更新。
   * 已有厂商用「App」后缀另立 id：豆包（产品动态）与「豆包 App」（版本发版）
   * 是两个不同的观察维度，共用一个 id 会让两个 Tab 内容混在一起。 */
  | 'quark'
  | 'nami-ai'
  | 'metaso'
  | 'perplexity'
  | 'doubao-app'
  | 'qwen-app'
  | 'ernie-app'
  | 'kimi-app'
  | 'deepseek-app'
  | 'workbuddy-app'
  | 'yuanbao'
  | 'ima'
  | 'qoder-app'
  | 'coze-app'
  | 'jimeng'
  | 'doubao-study'
  | 'maoxiang'
  | 'trae-app'
  | 'kling'
  | 'xingye'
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

/**
 * 单个信源一轮抓取的健康状态。
 * 写进当天快照，CI 的汇总步骤跨天比对它，就能发现「连续失败」的信源——
 * 否则单源失败只留在日志里，静默降级久了没人知道少了一路数据。
 */
export interface SourceHealth {
  /** 稳定 key：`vendorId/label`（独立数据线用 `line/reading` 这类），跨天可比对 */
  id: string;
  /** 厂商显示名，汇总里直接可读 */
  vendor: string;
  /** 信源名 */
  label: string;
  /** 本轮抓取是否抛错（0 条不算失败——低频信源没更新是正常态） */
  ok: boolean;
  /** 本轮窗口内抓到的条数 */
  items: number;
  /** 失败原因摘要（截到 120 字符，避免快照被长堆栈撑爆） */
  error?: string;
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
  /** 本轮各信源健康状态；老快照没有该字段。同日多轮时与已有条目按键合并 */
  health?: SourceHealth[];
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
  /** 该期在源站的页面（现统一指向 WaytoAGI 飞书知识库首页） */
  url: string;
  /** 当天更新日志里的文章标题清单 */
  posts: string[];
  /**
   * 与 posts 等长、按下标对齐的原文链接；取不到链接的位置是空串。
   * 老快照没有该字段（那时整期只挂一个页面地址），前端按缺失处理即可。
   */
  links?: string[];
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

/**
 * 「GitHub 热榜」里的一个仓库 —— 某一期榜单上的一行。
 *
 * 为什么不复用 NewsItem：它的排序维度是「榜单名次 + star 增量」，
 * 历史形态是「一天一期」，而且没有发布时间（榜单是滚动快照）。
 * 塞进 NewsItem 会把「主题 → 厂商」模型搅乱，所以独立成一条数据线：
 * 写入 data/trending/，页面由 /trending 独立呈现。
 */
export interface TrendingRepo {
  /** 全局唯一：github:owner/repo，用于跨批次去重 */
  id: string;
  /** owner/repo */
  fullName: string;
  url: string;
  description: string;
  /**
   * 中文描述（抓取时由 LLM 翻译，译法缓存在 data/i18n/zh.json）。
   * 没有配置翻译模型时缺省为空，页面就只显示英文原文——不降级、不占位。
   */
  descriptionZh?: string;
  /** 主语言，如 Python；识别不到为 null */
  language: string | null;
  /** 抓取时刻的总 star 数 */
  stars: number;
  /** 抓取时刻的 fork 数 */
  forks: number;
  /** 该榜单口径下的新增 star（日榜 = 今日，周榜 = 本周） */
  starsDelta: number;
  /** 在榜名次，从 1 起 */
  rank: number;
  /** 是否 AI 相关（按名称 + 描述的关键词判定，仅用于页面筛选） */
  aiRelated: boolean;
  /**
   * 建仓至今平均每天涨多少星（仅「新项目」口径有值）。
   * 用法：`stars ÷ ageDays`。GitHub 不给历史 star 曲线，这是不建台账时最接近
   * 「最近涨得快不快」的代理指标——总量低但日均高的，就是早期冒头的那批。
   */
  starsPerDay?: number;
  /** 建仓日期 YYYY-MM-DD（仅「新项目」口径有值） */
  createdAt?: string;
  /** 建仓至抓取时过了多少天（仅「新项目」口径有值） */
  ageDays?: number;
  /**
   * 同一组织在本期新仓池里有几个项目（≥3 时才写）。
   * 一个 owner 短期内冒出好几个高星新仓，是刷星/批量生成的强信号——只标注，不过滤。
   */
  sameOwner?: number;
  /**
   * 实测 star 增量（仅当 star 台账里有 ≤31 天前的一次历史观测时才有）。
   * 与 starsPerDay 的区别：这是**真实观测差**（当前 star − 上次抓到时的 star），
   * 而 starsPerDay 是 `总量 ÷ 建仓天数` 的代理指标，区分不出「早期爆发、近期停滞」。
   * 新项目口径的排序：有它就按 `delta / days` 排，没有再回落 starsPerDay。
   */
  starsObserved?: {
    /** 上次观测日期 */
    prevDate: string;
    /** 上次观测时的 star 数 */
    prevStars: number;
    /** 间隔天数 */
    days: number;
    /** 实测增量 */
    delta: number;
  };
}

/** 一天一期热榜，对应 data/trending/ 下的一个 JSON 文件 */
export interface TrendingSnapshot {
  /** 数据覆盖日期（北京时间）YYYY-MM-DD */
  date: string;
  /** 本批次生成时间，ISO 8601 */
  generatedAt: string;
  /** demo = 内置示例数据，live = 真实抓取 */
  source: 'demo' | 'live';
  /** 日榜（stars today） */
  daily: TrendingRepo[];
  /** 周榜（stars this week） */
  weekly: TrendingRepo[];
  /**
   * 新项目（建仓 ≤30 天、按日均星排序）。
   * 老快照没有这个字段，读取时按空数组处理。
   */
  rising?: TrendingRepo[];
}

/** 某个仓库的「在榜履历」，由跨批次比对算出来 */
export interface TrendingRepoStat {
  /** 从最新一期往回，连续出现在日榜上的天数（日期中断即重新计数） */
  streak: number;
  /** 第一次被我们看到的日期 */
  firstSeen: string;
  /** 累计出现在多少期日榜里 */
  appearances: number;
}

/** 聚合后的一期，供页面直接渲染 */
export interface TrendingIssue {
  date: string;
  daily: TrendingRepo[];
  weekly: TrendingRepo[];
  /** 新项目口径；早期快照没有该字段时为空数组 */
  rising: TrendingRepo[];
}

/** 「GitHub 热榜」页面聚合后的数据包 */
export interface TrendingFeed {
  /** 按日期倒序的全部期数 */
  issues: TrendingIssue[];
  /** fullName → 在榜履历 */
  stats: Record<string, TrendingRepoStat>;
  /** 「现在」的基准时间（最近一期快照的生成时间） */
  now: string;
  /** 最近一次数据刷新时间 */
  latestGeneratedAt: string | null;
  /** 当前展示的是否含示例数据 */
  isDemo: boolean;
  /** 涵盖了多少个批次的快照 */
  snapshotCount: number;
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
