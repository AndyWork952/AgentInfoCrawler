import fs from 'node:fs';
import path from 'node:path';
import { readArchivedDays } from './archive';
import type { ReadingEntry, ReadingFeed, ReadingSnapshot } from './types';

const READING_DIR = path.join(process.cwd(), 'data', 'reading');

function readSnapshots(): ReadingSnapshot[] {
  if (!fs.existsSync(READING_DIR)) return [];
  const files = fs
    .readdirSync(READING_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const snapshots: ReadingSnapshot[] = [];
  for (const file of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(READING_DIR, file), 'utf8')) as ReadingSnapshot;
      if (Array.isArray(parsed.entries)) snapshots.push(parsed);
    } catch (err) {
      console.warn(`[reading] 跳过无法解析的快照 ${file}:`, err);
    }
  }
  // 90 天前的每日快照按月归档（见 scripts/prune-data.ts）
  for (const archived of readArchivedDays<ReadingSnapshot>(READING_DIR)) {
    if (Array.isArray(archived.entries)) snapshots.push(archived);
  }
  return snapshots.sort((a, b) => a.date.localeCompare(b.date));
}

/** 读取 data/reading 下全部批次，跨批次按 id 去重后按日期倒序返回 */
export function loadReading(): ReadingFeed {
  const snapshots = readSnapshots();

  // 同一期（id 相同）只保留一次；后出现的版本信息更全（如标题清单补齐）
  const byId = new Map<string, ReadingEntry>();
  for (const snapshot of snapshots) {
    for (const entry of snapshot.entries) byId.set(entry.id, entry);
  }
  const entries = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date));

  const latest = snapshots[snapshots.length - 1];
  return {
    entries,
    now: latest?.generatedAt ?? new Date().toISOString(),
    latestGeneratedAt: latest?.generatedAt ?? null,
    isDemo: snapshots.some((s) => s.source === 'demo'),
    snapshotCount: snapshots.length,
  };
}
