/**
 * 快照归档：把超过保留窗口的每日文件按月收进 `<数据线>/archive/YYYY-MM.json`。
 *
 *   npm run prune                 # 归档 90 天前的每日快照
 *   npm run prune -- --dry-run    # 只打印会动哪些文件
 *   npm run prune -- --keep-days=180
 *
 * 为什么要做：三条数据线每天各写一个文件，只增不删，仓库里的文件数会一直涨。
 * 页面读的是「全部批次跨天去重」，删掉的条目会从站点消失；所以这里是归档而非删除——
 * 文件数被压到「每月一条」，条目一条不少。
 *
 * 三个必须说清楚的边界：
 *   1) **只减少文件数，不减少仓库体积**。每天的提交里都有一份完整快照 blob，
 *      git 历史照旧增长；真要瘦身得重写历史（filter-repo），那是另一件事。
 *   2) **健康度只看最近 7 天**，归档里的 health 不参与统计，所以归档不影响信源面板。
 *   3) 归档文件不按天再切分，读取侧展开 days 即可；坏归档只会少几天数据，不会让页面崩。
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARCHIVE_DIR, type ArchiveFile } from '../lib/archive';
import { beijingDayKey } from '../lib/format';

const DATA_DIR = path.join(process.cwd(), 'data');
/** 三条数据线：结构不同，归档时只是搬运，不解析字段 */
const LINES = ['snapshots', 'reading', 'trending'] as const;
const DEFAULT_KEEP_DAYS = 90;

interface Options {
  keepDays: number;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { keepDays: DEFAULT_KEEP_DAYS, dryRun: false };
  for (const arg of argv) {
    const [key, value = ''] = arg.replace(/^--/, '').split('=');
    if (key === 'keep-days') opts.keepDays = Math.max(1, Number(value) || DEFAULT_KEEP_DAYS);
    else if (key === 'dry-run') opts.dryRun = true;
  }
  return opts;
}

interface DayFile {
  file: string;
  dayKey: string;
  month: string;
  size: number;
  /** 原文件的 JSON；只保证是对象，字段结构各条数据线不同 */
  parsed: Record<string, unknown>;
}

function collectDayFiles(lineDir: string, cutoff: string): DayFile[] {
  if (!fs.existsSync(lineDir)) return [];
  const out: DayFile[] = [];
  for (const file of fs.readdirSync(lineDir).filter((f) => f.endsWith('.json')).sort()) {
    // 只认 YYYY-MM-DD.json；归档文件在子目录里，不会被扫到
    const dayKey = file.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || dayKey >= cutoff) continue;
    const full = path.join(lineDir, file);

    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
    } catch {
      console.warn(`  ⚠ 跳过无法解析的文件 ${file}（保留不删，需人工处理）`);
      continue;
    }
    // null / 数组 / 标量都不是快照：直接搬进归档会让读取侧拿到脏数据
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      console.warn(`  ⚠ 跳过结构异常的文件 ${file}（保留不删，需人工处理）`);
      continue;
    }

    out.push({
      file,
      dayKey,
      month: dayKey.slice(0, 7),
      size: fs.statSync(full).size,
      parsed: parsed as Record<string, unknown>,
    });
  }
  return out;
}

/** 把某个月的每日文件并进 archive/YYYY-MM.json，然后删掉每日文件；返回实际归档的文件数 */
function archiveMonth(lineDir: string, month: string, days: DayFile[], dryRun: boolean): number {
  const archiveDir = path.join(lineDir, ARCHIVE_DIR);
  const target = path.join(archiveDir, `${month}.json`);

  let archive: ArchiveFile<unknown> = { month, generatedAt: new Date().toISOString(), days: [] };
  if (fs.existsSync(target)) {
    try {
      archive = JSON.parse(fs.readFileSync(target, 'utf8')) as ArchiveFile<unknown>;
      if (!Array.isArray(archive.days)) archive.days = [];
    } catch {
      // 不重建：重建会丢掉这份归档里已有的天数，而本轮还要删掉源文件，等于丢数据。
      // 宁可整月跳过（每日文件先留着），等人工看一眼。
      console.warn(`  ⚠ 归档文件损坏，跳过 ${month}：${path.relative(DATA_DIR, target)}`);
      return 0;
    }
  }

  // 以文件名日期为准：内容里的 date 若与文件名不一致（历史脏数据），按内容键会互相撞键，
  // 结果两条只留一条、另一条的文件却已被删——静默丢数据。
  const byDay = new Map<string, unknown>();
  for (const day of archive.days as Array<{ date?: string }>) {
    if (day?.date) byDay.set(day.date, day);
  }
  for (const day of days) {
    byDay.set(day.dayKey, { ...day.parsed, date: day.dayKey });
  }

  archive.days = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);
  archive.generatedAt = new Date().toISOString();

  const body = `${JSON.stringify(archive, null, 2)}\n`;
  console.log(
    `  ${dryRun ? '[dry] ' : ''}${month}：${days.length} 个每日文件 → ${ARCHIVE_DIR}/${month}.json（${archive.days.length} 天，约 ${(Buffer.byteLength(body) / 1024).toFixed(0)}KB）`,
  );

  if (dryRun) return days.length;
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.writeFileSync(target, body);
  for (const day of days) fs.unlinkSync(path.join(lineDir, day.file));
  return days.length;
}

function main(): void {
  const { keepDays, dryRun } = parseArgs(process.argv.slice(2));
  const cutoff = beijingDayKey(new Date(Date.now() - keepDays * 86400 * 1000).toISOString());

  console.log(`\n保留最近 ${keepDays} 天（早于 ${cutoff} 的每日快照将按月归档）${dryRun ? '  [DRY RUN]' : ''}`);

  let totalFiles = 0;
  let totalBytes = 0;
  for (const line of LINES) {
    const lineDir = path.join(DATA_DIR, line);
    const old = collectDayFiles(lineDir, cutoff);
    console.log(`\n${line}：待归档 ${old.length} 个文件`);
    if (old.length === 0) continue;

    const byMonth = new Map<string, DayFile[]>();
    for (const day of old) {
      const list = byMonth.get(day.month);
      if (list) list.push(day);
      else byMonth.set(day.month, [day]);
    }
    for (const [month, days] of [...byMonth.entries()].sort()) {
      // 返回真正归档掉的条数：损坏归档会被跳过，不能算进总数糊弄人
      const done = archiveMonth(lineDir, month, days, dryRun);
      totalFiles += done;
      if (done > 0) totalBytes += days.reduce((sum, d) => sum + d.size, 0);
    }
  }

  console.log(
    `\n${dryRun ? '[dry] ' : ''}共归档 ${totalFiles} 个每日文件（约 ${(totalBytes / 1024).toFixed(0)}KB）`,
  );
  if (!dryRun && totalFiles === 0) console.log('没有需要归档的文件。');
}

main();
