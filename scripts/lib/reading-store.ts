/** 「AI 圈在读」快照读写：data/reading/YYYY-MM-DD.json（独立于厂商快照 data/snapshots/） */
import fs from 'node:fs';
import path from 'node:path';
import type { ReadingSnapshot } from '../../lib/types';

export const READING_DIR = path.join(process.cwd(), 'data', 'reading');

export function listReadingFiles(): string[] {
  if (!fs.existsSync(READING_DIR)) return [];
  return fs
    .readdirSync(READING_DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
}

export function readReading(date: string): ReadingSnapshot | null {
  const file = path.join(READING_DIR, `${date}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as ReadingSnapshot;
  } catch (err) {
    console.warn(`[reading] 解析失败 ${file}: ${(err as Error).message}`);
    return null;
  }
}

export function writeReading(snapshot: ReadingSnapshot): string {
  fs.mkdirSync(READING_DIR, { recursive: true });
  const file = path.join(READING_DIR, `${snapshot.date}.json`);
  fs.writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  return file;
}
