/**
 * star 台账：data/stars/ledger.json。
 *
 * 为什么需要它：GitHub 不提供历史 star 曲线。「新项目」口径原来只能用
 * `stars ÷ 建仓天数` 当「最近涨得快不快」的代理指标——一个 19 天涨了 4000 星的仓库
 * 可能最近一周已经停滞，也可能还在爆发，代理指标区分不出来。
 * 而热榜抓取流程**每天本来就拿到**每个在榜仓库的当前 star 数，把它按天记下来，
 * 跨天做差就是真实的观测增量——零额外 API 请求。
 *
 * 结构：fullName → 观测点序列 [{date, stars}]，按天为粒度；同日多轮抓取覆盖同日记录。
 * 掉出榜单的仓库不再产生新观测点，其最后的增量区间会越来越长——
 * 超过 31 天的观测差对「近期增速」已经没有意义，enrich 时直接忽略。
 */
import fs from 'node:fs';
import path from 'node:path';

export const LEDGER_FILE = path.join(process.cwd(), 'data', 'stars', 'ledger.json');

/** 单个仓库的一次观测 */
export interface StarPoint {
  /** 北京时间 YYYY-MM-DD */
  date: string;
  stars: number;
}

export interface StarLedger {
  /** 台账最后更新时间 */
  updatedAt: string;
  /** fullName → 观测点序列（按日期升序） */
  entries: Record<string, StarPoint[]>;
}

/** 每个仓库最多保留多少个观测点（按天粒度，60 个足够覆盖两个月） */
const MAX_POINTS = 60;

export function readLedger(): StarLedger {
  if (!fs.existsSync(LEDGER_FILE)) return { updatedAt: '', entries: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8')) as StarLedger;
    return { updatedAt: parsed.updatedAt ?? '', entries: parsed.entries ?? {} };
  } catch (err) {
    console.warn(`[stars] 台账解析失败，按空台账处理：${(err as Error).message}`);
    return { updatedAt: '', entries: {} };
  }
}

/**
 * 把一批观测点追加进台账并写盘。同日重复观测覆盖（保留当天最新星数）。
 * 返回写入的仓库数，方便日志展示。
 */
export function appendToLedger(
  observations: { fullName: string; stars: number }[],
  day: string,
  nowIso: string,
): number {
  const ledger = readLedger();
  for (const { fullName, stars } of observations) {
    const points = (ledger.entries[fullName] ??= []);
    const last = points[points.length - 1];
    if (last?.date === day) {
      last.stars = stars;
    } else {
      points.push({ date: day, stars });
      if (points.length > MAX_POINTS) points.splice(0, points.length - MAX_POINTS);
    }
  }
  ledger.updatedAt = nowIso;
  fs.mkdirSync(path.dirname(LEDGER_FILE), { recursive: true });
  fs.writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8');
  return Object.keys(ledger.entries).length;
}

/** 两个 YYYY-MM-DD 之间隔了多少天 */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * 从台账里给一个仓库算「实测增量」：取上一次观测（≤31 天前、且早于今天）到当前的差。
 * 没有合格的历史观测点（首次入库、或上次观测太久远）时返回 undefined，调用方回落日均星。
 */
export function observedDelta(
  ledger: StarLedger,
  fullName: string,
  stars: number,
  day: string,
  maxDays = 31,
): { prevDate: string; prevStars: number; days: number; delta: number } | undefined {
  const points = ledger.entries[fullName] ?? [];
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i];
    if (p.date >= day) continue;
    const gap = daysBetween(p.date, day);
    if (gap > maxDays) return undefined;
    if (gap <= 0) continue;
    return { prevDate: p.date, prevStars: p.stars, days: gap, delta: stars - p.stars };
  }
  return undefined;
}
