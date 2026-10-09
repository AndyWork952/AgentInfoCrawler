/**
 * 日期解析与北京时间换算。
 *
 * 各信源的日期精度并不一致：RSS 通常精确到秒，而更新日志往往只有"日期"甚至只有"年月"。
 * 这里的策略是——能拿到多少就记多少，精度不足时统一落到当天 00:00（北京时间），
 * 绝不臆造具体时刻，也绝不让发布时间落到未来（否则会让 24 小时窗口算错）。
 */

const TZ_OFFSET = '+08:00';
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export interface DateParts {
  y: number;
  m: number;
  d: number;
  /** 精度：day = 精确到日；month = 只到月份，日被补成 1 号 */
  precision: 'day' | 'month';
}

/** 组装成带 +08:00 时区的 ISO 字符串 */
export function beijingIso(y: number, m: number, d: number, hh = 0, mm = 0): string {
  return `${y}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mm)}:00${TZ_OFFSET}`;
}

/** 从任意文本中抽取日期，支持中英文多种写法 */
export function parseDate(text: string): DateParts | null {
  if (!text) return null;
  const t = text.replace(/\s+/g, ' ');

  // 2026-10-04 / 2026/10/4 / 2026.10.4 / 2026年10月4日
  let m = t.match(/(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3], precision: 'day' };

  // 2026 年 07 月 / 2026-07
  m = t.match(/(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*月?/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return { y: +m[1], m: +m[2], d: 1, precision: 'month' };

  // Oct 2, 2026 / October 2 2026
  m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})/);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    return { y: +m[3], m: MONTHS[m[1].slice(0, 3).toLowerCase()], d: +m[2], precision: 'day' };
  }

  // 2 Oct 2026
  m = t.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(20\d{2})/);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) {
    return { y: +m[3], m: MONTHS[m[2].slice(0, 3).toLowerCase()], d: +m[1], precision: 'day' };
  }

  return null;
}

/** DateParts → 北京时间 ISO；精度只到月时落到当月 1 号 00:00 */
export function partsToIso(parts: DateParts): string {
  return beijingIso(parts.y, parts.m, parts.d, 0, 0);
}

/**
 * 解析 RSS/Atom 的时间串。
 * 统一按北京时间 00:00 处理只有日期的情况，避免时区漂移。
 */
export function parseFeedDate(raw: string): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isNaN(ts)) return new Date(ts).toISOString();
  const parts = parseDate(raw);
  return parts ? partsToIso(parts) : null;
}

/** 计算窗口起点（毫秒时间戳）：nowMs 往前 windowHours 小时 */
export function windowStart(nowMs: number, windowHours: number): number {
  return nowMs - windowHours * 3600 * 1000;
}

/** 北京时间当月的 1 号 00:00（用于给「只有月份」的条目兜底） */
export function monthStart(y: number, m: number): number {
  return Date.parse(beijingIso(y, m, 1, 0, 0));
}

/** 把时间戳格式化进日志：10-09 14:03 */
export function logTime(iso: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(new Date(iso))
    .replace(/\//g, '-');
}
