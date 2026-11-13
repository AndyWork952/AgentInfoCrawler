/**
 * 旧快照的按月归档。
 *
 * 三条数据线每天各写一个文件，一年就是 1000+ 个文件。超过保留窗口（90 天）的
 * 每日文件会被 scripts/prune-data.ts 合并成 `<数据线>/archive/YYYY-MM.json`：
 *
 *   { "month": "2026-10", "generatedAt": "...", "days": [ <原来的每日快照>, ... ] }
 *
 * 只是「装进同一个文件」，字段与结构完全不变——读取侧把 days 展开即可，
 * 页面上的「全部时间」照旧能回看到归档里的历史条目。
 */
import fs from 'node:fs';
import path from 'node:path';

/** 归档子目录名，三条数据线共用 */
export const ARCHIVE_DIR = 'archive';

export interface ArchiveFile<T> {
  /** 归档月份 YYYY-MM */
  month: string;
  /** 归档写入时间 */
  generatedAt: string;
  /** 该月被归档的每日快照（保持原有结构） */
  days: T[];
}

/** 读出某条数据线归档里的全部「天」；坏文件跳过，不让归档拖垮整页 */
export function readArchivedDays<T>(lineDir: string): T[] {
  const dir = path.join(lineDir, ARCHIVE_DIR);
  if (!fs.existsSync(dir)) return [];

  const out: T[] = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as ArchiveFile<T>;
      if (!Array.isArray(parsed?.days)) continue;
      // 归档里混进 null / 标量时直接跳过：读取侧会直接取 .items / .entries，拿到 null 会整页崩
      for (const day of parsed.days) {
        if (day && typeof day === 'object') out.push(day);
      }
    } catch (err) {
      console.warn(`[archive] 跳过无法解析的归档 ${file}:`, err);
    }
  }
  return out;
}
