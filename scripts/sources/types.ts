/** 厂商信息的原始抓取结果，尚未经过窗口过滤与摘要。 */
import type { VendorId, SourceType, Metric, TopicId } from '../../lib/types';
import type { VendorSource } from '../../lib/source-status';

export interface RawItem {
  vendorId: VendorId;
  /** 原文标题 */
  title: string;
  /** 原文链接 */
  url: string;
  /** 发布时间（ISO 8601 带时区）；解析不出来时为 null，会被丢弃 */
  publishedAt: string | null;
  /** 原文摘要/正文片段，可选 */
  summary?: string;
  lang: 'zh' | 'en';
  /**
   * 单条覆盖「来源」标签。默认由抓取入口填成信源的 label；
   * 聚合型信源（一次扫多个媒体）用它标注真正的出处，如「IT之家」。
   */
  sourceName?: string;
  /** 结构化指标（榜单热度、播放增量…），AI 漫剧类条目用 */
  metrics?: Metric[];
  /** 分类标签，如大模型更新主题的「多模态 / 世界模型」 */
  tags?: string[];
  /**
   * 条目级主题覆盖。同一个 feed 里常混着「模型发布」和「产品动态」两类内容
   * （如 OpenAI 官方博客既有 GPT-5.2 发布也有 ChatGPT 功能更新），
   * 信源级 topicId 只能给整条信源定主题，分不开的就靠采集器在条目上覆盖。
   * 声明后以条目为准，忽略信源的 topicId（详见 crawl.ts 的汇总逻辑）。
   */
  topicId?: TopicId;
}

export interface CollectContext {
  /** 抓取窗口起点（毫秒时间戳），早于它的条目可以直接跳过 */
  sinceMs: number;
  /** 当前时间（毫秒时间戳） */
  nowMs: number;
}

export type { SourceStatus } from '../../lib/source-status';

/**
 * 一个信源 = lib/source-status.ts 里的元信息（状态/名称/地址，前端也要读）
 * + 这里的具体抓取实现（只跑在 Node 里，依赖 cheerio 等）。
 */
export interface SourceDef extends VendorSource {
  vendorId: VendorId;
  sourceType: SourceType;
  /**
   * 这条信源属于哪个主题。
   * 同一家厂商可以出现在多个主题下（QoderWake 既在「AI 工作台」也在「AI 编程」），
   * 所以归属由信源自己声明，而不是由厂商反推。
   * 给数组时会为该信源产出的每条记录在每个主题下各生成一份（id 会加上主题后缀）。
   * 缺省时回落到「AI 工作台」。
   */
  topicId?: TopicId | TopicId[];
  collect?: (ctx: CollectContext) => Promise<RawItem[]>;
}
