import fs from 'node:fs';
import path from 'node:path';
import { TOPICS } from './catalog';
import type { Feed, NewsItem, Snapshot } from './types';

const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'snapshots');

/**
 * 只有登记在某个主题下的厂商，其条目才该出现在页面上。
 *
 * 退役的厂商（例如已迁到独立页 /trending 的 github-trending）历史数据还留在快照里，
 * 但不该再出现在主页——否则它既没有对应的二级 Tab、又会混进「全部」的时间流。
 */
const ACTIVE_VENDORS = new Set<string>(TOPICS.flatMap((t) => t.vendors));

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
      if (!ACTIVE_VENDORS.has(item.vendorId)) continue;
      const prev = byId.get(item.id);
      if (!prev) {
        byId.set(item.id, item);
        continue;
      }
      // 优先保留带摘要、带中文标题的版本
      const score = (x: NewsItem) => (x.summaryZh ? 2 : 0) + (x.titleZh !== x.title ? 1 : 0);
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
