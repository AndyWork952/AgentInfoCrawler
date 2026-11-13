import fs from 'node:fs';
import path from 'node:path';
import { readArchivedDays } from './archive';
import { beijingDayKey } from './format';
import type { TrendingFeed, TrendingIssue, TrendingRepoStat, TrendingSnapshot } from './types';

const TRENDING_DIR = path.join(process.cwd(), 'data', 'trending');
const DAY = 86400 * 1000;

function readSnapshots(): TrendingSnapshot[] {
  if (!fs.existsSync(TRENDING_DIR)) return [];
  const files = fs
    .readdirSync(TRENDING_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const snapshots: TrendingSnapshot[] = [];
  for (const file of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(TRENDING_DIR, file), 'utf8')) as TrendingSnapshot;
      if (Array.isArray(parsed.daily) || Array.isArray(parsed.weekly)) snapshots.push(parsed);
    } catch (err) {
      console.warn(`[trending] 跳过无法解析的快照 ${file}:`, err);
    }
  }
  // 90 天前的每日快照按月归档（见 scripts/prune-data.ts）。
  // 归档仍保留每一期，所以「连续在榜」的日期连续性不受影响。
  for (const archived of readArchivedDays<TrendingSnapshot>(TRENDING_DIR)) {
    if (Array.isArray(archived.daily) || Array.isArray(archived.weekly)) snapshots.push(archived);
  }
  return snapshots.sort((a, b) => a.date.localeCompare(b.date));
}

/** 前一天的日期键（输入输出都是 YYYY-MM-DD，按北京时间算） */
function prevDayKey(dayKey: string): string {
  return beijingDayKey(new Date(Date.parse(`${dayKey}T00:00:00+08:00`) - DAY).toISOString());
}

/**
 * 读取 data/trending 下全部批次，按日期倒序返回，并算出每个仓库的「在榜履历」。
 *
 * 连续在榜天数只在**日期真的连续**时才累加：中间断一天（比如 CI 挂了没抓）就重新计数，
 * 否则会把「隔了三周又上榜」误标成「连续在榜」。
 */
export function loadTrending(): TrendingFeed {
  const snapshots = readSnapshots();

  // 同一天可能有多个批次（同一天跑了两轮），后写入的覆盖前面的
  const byDate = new Map<string, TrendingIssue>();
  for (const s of snapshots) {
    byDate.set(s.date, {
      date: s.date,
      daily: s.daily ?? [],
      weekly: s.weekly ?? [],
      rising: s.rising ?? [],
    });
  }
  const issues = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));

  // 在榜履历只按日榜算：周榜不是每天都有，做「连续」统计没有意义
  const datesByRepo = new Map<string, Set<string>>();
  for (const issue of issues) {
    for (const repo of issue.daily) {
      let set = datesByRepo.get(repo.fullName);
      if (!set) datesByRepo.set(repo.fullName, (set = new Set()));
      set.add(issue.date);
    }
  }

  const latestDate = issues[0]?.date;
  const stats: Record<string, TrendingRepoStat> = {};
  for (const [fullName, dates] of datesByRepo) {
    let streak = 0;
    if (latestDate) {
      let cursor = latestDate;
      while (dates.has(cursor)) {
        streak++;
        cursor = prevDayKey(cursor);
      }
    }
    stats[fullName] = {
      streak,
      firstSeen: [...dates].sort()[0],
      appearances: dates.size,
    };
  }

  const latest = snapshots[snapshots.length - 1];
  return {
    issues,
    stats,
    now: latest?.generatedAt ?? new Date().toISOString(),
    latestGeneratedAt: latest?.generatedAt ?? null,
    isDemo: snapshots.some((s) => s.source === 'demo'),
    snapshotCount: snapshots.length,
  };
}
