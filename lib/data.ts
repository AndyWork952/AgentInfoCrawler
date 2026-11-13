import fs from 'node:fs';
import path from 'node:path';
import { readArchivedDays } from './archive';
import { ACTIVE_VENDOR_IDS, TOPICS } from './catalog';
import type { Feed, NewsItem, Snapshot } from './types';

const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'snapshots');

/**
 * 厂商 → 它所属的主题。历史快照里可能残留归属调整前的错位条目
 * （模型厂商的消息挂在「AI 工作台」——原「超级智能体」——下），读的时候统一剔掉，避免页面显示脏数据。
 */
const TOPIC_VENDORS = new Map<string, Set<string>>(TOPICS.map((t) => [t.id, new Set(t.vendors)]));
const belongsTo = (topicId: string, vendorId: string): boolean =>
  TOPIC_VENDORS.get(topicId)?.has(vendorId) ?? false;

function readSnapshots(): Snapshot[] {
  if (!fs.existsSync(SNAPSHOT_DIR)) return [];
  const files = fs
    .readdirSync(SNAPSHOT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const snapshots: Snapshot[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(SNAPSHOT_DIR, file), 'utf8');
      const parsed = JSON.parse(raw) as Snapshot;
      if (Array.isArray(parsed.items)) snapshots.push(parsed);
    } catch (err) {
      console.warn(`[data] 跳过无法解析的快照 ${file}:`, err);
    }
  }
  // 90 天前的每日快照会被按月归档（见 scripts/prune-data.ts），展开后与每日文件等价
  for (const archived of readArchivedDays<Snapshot>(SNAPSHOT_DIR)) {
    if (Array.isArray(archived.items)) snapshots.push(archived);
  }
  return snapshots.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * 读取 data/snapshots 下全部批次，做跨批次去重后按发布时间倒序返回。
 * 同一条资讯出现在多个批次里时，保留发布时间更晚/信息更全的那条。
 */
export function loadFeed(): Feed {
  const snapshots = readSnapshots();

  const byId = new Map<string, NewsItem>();
  for (const snapshot of snapshots) {
    for (const item of snapshot.items) {
      if (!ACTIVE_VENDOR_IDS.has(item.vendorId)) continue;
      if (!belongsTo(item.topicId, item.vendorId)) continue;
      const prev = byId.get(item.id);
      if (!prev) {
        byId.set(item.id, item);
        continue;
      }
      // 优先保留带摘要、带中文标题的版本；类型标签也算「信息更全」——
      // 媒体条目的模型类型是后加的，老快照里没有，不这么排会被老记录挡住
      const score = (x: NewsItem) =>
        (x.summaryZh ? 2 : 0) +
        (x.titleZh !== x.title ? 1 : 0) +
        ((x.tags?.length ?? 0) > 0 ? 1 : 0);
      if (score(item) > score(prev)) byId.set(item.id, item);
    }
  }

  const items = [...byId.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const latest = snapshots[snapshots.length - 1];
  const now = latest?.generatedAt ?? new Date().toISOString();

  return {
    items,
    now,
    latestGeneratedAt: latest?.generatedAt ?? null,
    snapshotCount: snapshots.length,
    isDemo: snapshots.length > 0 && snapshots.some((s) => s.source === 'demo'),
  };
}
