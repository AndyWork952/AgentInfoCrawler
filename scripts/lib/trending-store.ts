/** 「GitHub 热榜」快照读写：data/trending/YYYY-MM-DD.json（独立于厂商快照与阅读快照） */
import fs from 'node:fs';
import path from 'node:path';
import type { TrendingSnapshot } from '../../lib/types';

export const TRENDING_DIR = path.join(process.cwd(), 'data', 'trending');

export function listTrendingFiles(): string[] {
  if (!fs.existsSync(TRENDING_DIR)) return [];
  return fs
    .readdirSync(TRENDING_DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
}

export function readTrending(date: string): TrendingSnapshot | null {
  const file = path.join(TRENDING_DIR, `${date}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as TrendingSnapshot;
  } catch (err) {
    console.warn(`[trending] 解析失败 ${file}: ${(err as Error).message}`);
    return null;
  }
}

export function writeTrending(snapshot: TrendingSnapshot): string {
  fs.mkdirSync(TRENDING_DIR, { recursive: true });
  const file = path.join(TRENDING_DIR, `${snapshot.date}.json`);
  fs.writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  return file;
}
