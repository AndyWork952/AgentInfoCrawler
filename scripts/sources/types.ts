/** 厂商信息的原始抓取结果，尚未经过窗口过滤与摘要。 */
import type { VendorId, SourceType } from '../../lib/types';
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
  collect?: (ctx: CollectContext) => Promise<RawItem[]>;
}
