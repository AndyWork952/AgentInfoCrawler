/** 快照读写：data/snapshots/YYYY-MM-DD.json */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Snapshot } from '../../lib/types';

export const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'snapshots');

/**
 * 全局唯一 id：由原文链接哈希得到。
 * 只依赖 url，不依赖发布时间——这样即使日期解析规则变了，同一条资讯也不会被重复收录。
 */
export function itemId(vendorId: string, url: string): string {
  const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
  return `${vendorId}-${hash}`;
}

export function listSnapshotFiles(): string[] {
  if (!fs.existsSync(SNAPSHOT_DIR)) return [];
  return fs
    .readdirSync(SNAPSHOT_DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
}

export function readSnapshot(date: string): Snapshot | null {
  const file = path.join(SNAPSHOT_DIR, `${date}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Snapshot;
  } catch (err) {
    console.warn(`[snapshot] 解析失败 ${file}: ${(err as Error).message}`);
    return null;
  }
}

export function writeSnapshot(snapshot: Snapshot): string {
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
  const file = path.join(SNAPSHOT_DIR, `${snapshot.date}.json`);
  fs.writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  return file;
}

/**
 * 删除示例数据批次。
 * 首次真实抓取成功后调用——页面上的橙色「示例数据」角标会自动消失。
 */
export function removeDemoSnapshots(): string[] {
  const removed: string[] = [];
  for (const f of listSnapshotFiles()) {
    const snap = readSnapshot(f.replace(/\.json$/, ''));
    if (snap?.source === 'demo') {
      fs.unlinkSync(path.join(SNAPSHOT_DIR, f));
      removed.push(f);
    }
  }
  return removed;
}
