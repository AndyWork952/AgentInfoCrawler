/**
 * 信源健康度：把最近若干天快照里的 `health` 字段聚合成「当前可信度」。
 *
 * 为什么要有这一层：抓取脚本已经把每轮每个信源的成功/失败写进快照，但那是
 * **一堆按天分散的原始记录**，人看不出「现在到底哪路挂了」。这里做三件事：
 *   1. 取最近一天作为「当前状态」（某信源本轮是否返回正常）；
 *   2. 往前数连续失败的天数（单次网络抖动 vs 真的挂了很久，处理方式不同）；
 *   3. 按主题分组汇总，让「哪一块的数据变少了」一眼可见。
 *
 * 注意：`health` 字段是后加的，更早的快照里没有，遇到就直接跳过该天，
 * 不当成失败——否则上线头几天所有信源都会被误判成「连续失败」。
 */
import fs from 'node:fs';
import path from 'node:path';
import { ACTIVE_VENDOR_IDS, STANDALONE_VENDOR_ID, TOPICS } from './catalog';
import type { Snapshot, SourceHealth, TopicId } from './types';

const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'snapshots');

/** 回看窗口：只关心最近这几天有没有连续失败，更早的失败对「今天能不能信」没意义 */
const LOOKBACK_DAYS = 7;

export interface SourceStatus extends SourceHealth {
  /** 所属厂商 id（从 id 前半段取，如 `chatgpt/release-notes` → `chatgpt`） */
  vendorId: string;
  /** 所属主题，用于在面板里按主题分组；不在任何主题下时为 null */
  topicId: TopicId | null;
  /** 从最近一天往前连续失败的天数；0 表示最近一次抓取是正常的 */
  failDays: number;
  /** 最近一次成功的日期 YYYY-MM-DD；观测窗口内一次都没成功过则为 null */
  lastOkDate: string | null;
}

export interface HealthGroup {
  topicId: TopicId | 'standalone';
  name: string;
  /** 该组下的信源总数 */
  total: number;
  /** 其中当前失败的数量 */
  failing: number;
}

export interface HealthReport {
  /** 最近一次带健康度观测的抓取时间，ISO 8601 */
  latestAt: string | null;
  /** 实际覆盖到的观测日期（升序），用于说明「连续 N 天」的依据 */
  dates: string[];
  /** 当前观测到的信源总数 */
  total: number;
  /** 当前失败的信源数 */
  failing: number;
  /** 当前失败的信源，失败天数多的在前 */
  broken: SourceStatus[];
  /** 按主题分组的覆盖情况 */
  groups: HealthGroup[];
}

interface DayHealth {
  date: string;
  generatedAt: string;
  byId: Map<string, SourceHealth>;
}

const EMPTY: HealthReport = {
  latestAt: null,
  dates: [],
  total: 0,
  failing: 0,
  broken: [],
  groups: [],
};

/** 读取最近若干个「带 health 的」快照，按日期升序 */
function readDays(): DayHealth[] {
  if (!fs.existsSync(SNAPSHOT_DIR)) return [];

  const files = fs
    .readdirSync(SNAPSHOT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .slice(-LOOKBACK_DAYS);

  const days: DayHealth[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(SNAPSHOT_DIR, file), 'utf8');
      const snap = JSON.parse(raw) as Snapshot;
      // 老快照没有 health：跳过该天，不当作「全挂」
      if (!Array.isArray(snap.health) || snap.health.length === 0) continue;
      days.push({
        date: snap.date,
        generatedAt: snap.generatedAt,
        byId: new Map(snap.health.map((h) => [h.id, h])),
      });
    } catch {
      // 坏文件直接跳过，健康度本身不该因为一个解析失败而整体不可用
    }
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

/** vendorId → topicId，用来把信源归到主题下 */
function buildTopicIndex(): Map<string, TopicId> {
  const map = new Map<string, TopicId>();
  for (const topic of TOPICS) {
    for (const vendorId of topic.vendors) map.set(vendorId, topic.id);
  }
  return map;
}

export function loadHealth(): HealthReport {
  const days = readDays();
  if (days.length === 0) return EMPTY;

  const latest = days[days.length - 1];
  const topicOf = buildTopicIndex();

  const rows: SourceStatus[] = [];
  for (const [id, current] of latest.byId) {
    const vendorId = id.split('/')[0];
    // 只统计「现在还在跑」的信源：已下线厂商（如 product-hunt）的 health 还留在历史快照里，
    // 算进来会让页面报告一路根本不存在的信源。
    if (!ACTIVE_VENDOR_IDS.has(vendorId) && vendorId !== STANDALONE_VENDOR_ID) continue;

    let failDays = 0;
    let lastOkDate: string | null = null;

    for (let i = days.length - 1; i >= 0; i--) {
      const observed = days[i].byId.get(id);
      // 该天没观测到这个信源（例如 --only 调试只跑了一路），不构成「失败」
      if (!observed) continue;
      if (observed.ok) {
        lastOkDate = days[i].date;
        break;
      }
      failDays += 1;
    }

    rows.push({
      ...current,
      vendorId,
      topicId: topicOf.get(vendorId) ?? null,
      failDays,
      lastOkDate,
    });
  }

  const broken = rows
    .filter((r) => !r.ok)
    .sort((a, b) => b.failDays - a.failDays || a.vendor.localeCompare(b.vendor));

  const groups: HealthGroup[] = TOPICS.map((topic) => {
    const within = rows.filter((r) => r.topicId === topic.id);
    return {
      topicId: topic.id,
      name: topic.name,
      total: within.length,
      failing: within.filter((r) => !r.ok).length,
    };
  }).filter((g) => g.total > 0);

  // 独立数据线（WaytoAGI / GitHub 热榜）不属于任何主题，单列一组，
  // 否则分组之和会小于总数，看起来像「有几路没统计到」。
  const standalone = rows.filter((r) => r.vendorId === STANDALONE_VENDOR_ID);
  if (standalone.length > 0) {
    groups.push({
      topicId: 'standalone',
      name: '独立数据线',
      total: standalone.length,
      failing: standalone.filter((r) => !r.ok).length,
    });
  }

  return {
    latestAt: latest.generatedAt,
    dates: days.map((d) => d.date),
    total: rows.length,
    failing: broken.length,
    broken,
    groups,
  };
}
