const TZ = 'Asia/Shanghai';

/**
 * 所有时间展示统一按北京时间输出，并且全部基于外部传入的「基准时间」计算，
 * 保证服务端渲染与客户端渲染结果完全一致（避免 hydration 不一致告警）。
 */

/** 2026-10-09 */
export function beijingDayKey(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

/** 周五 */
export function beijingWeekday(iso: string): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: TZ, weekday: 'short' }).format(
    new Date(iso),
  );
}

/** 10-09 */
export function formatMonthDay(iso: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: TZ,
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date(iso))
    .replace(/\//g, '-');
}

/** 10-09 06:03 */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: TZ,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(new Date(iso))
    .replace(/\//g, '-');
}

/** 06:03 */
export function formatClock(iso: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/**
 * 相对时间。基准时间 nowIso 由服务端下发并冻结，
 * 因此同一次渲染中服务端与客户端结果一致。
 */
export function timeAgo(iso: string, nowIso: string): string {
  const diffMs = Date.parse(nowIso) - Date.parse(iso);
  if (Number.isNaN(diffMs)) return '';
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return formatDateTime(iso);
}

/** 卡片时间：24 小时内用相对时间，更早显示绝对时间 */
export function displayTime(iso: string, nowIso: string): string {
  const diffMs = Date.parse(nowIso) - Date.parse(iso);
  if (!Number.isNaN(diffMs) && diffMs < 24 * 3600 * 1000) return timeAgo(iso, nowIso);
  return formatDateTime(iso);
}

/** 把小时数转成「过去 24 小时」这类描述 */
export function windowLabel(hours: number | 'all'): string {
  if (hours === 'all') return '全部时间';
  if (hours === 24) return '过去 24 小时';
  if (hours % 24 === 0) return `过去 ${hours / 24} 天`;
  return `过去 ${hours} 小时`;
}
