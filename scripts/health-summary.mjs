/**
 * 信源健康度汇总：读最近几天的厂商快照，把 health 字段跨天比对，
 * 找出「连续失败」和「今天新失败」的信源，输出 Markdown 追加到 GITHUB_STEP_SUMMARY。
 *
 * 背景：单源失败在抓取日志里只是一行 ⚠（静默降级，不让 CI 报红），
 * 但静默久了没人知道这一路数据已经断了——所以汇总里必须显式报状态。
 *
 * 用法：node scripts/health-summary.mjs >> "$GITHUB_STEP_SUMMARY"
 *   环境变量 HEALTH_DAYS：回看天数，默认 3。
 */
import fs from 'node:fs';
import path from 'node:path';

const SNAP_DIR = path.join(process.cwd(), 'data', 'snapshots');
const DAYS = Math.max(1, Number(process.env.HEALTH_DAYS) || 3);

/** 北京时间「今天」。CI 的 runner 是 UTC，直接 new Date() 会差 8 小时 */
function beijingDay(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000 + 8 * 3_600_000);
  return d.toISOString().slice(0, 10);
}

const days = [];
for (let i = 0; i < DAYS; i++) {
  const date = beijingDay(-i);
  const file = path.join(SNAP_DIR, `${date}.json`);
  if (!fs.existsSync(file)) continue;
  try {
    days.push({ date, health: JSON.parse(fs.readFileSync(file, 'utf8')).health ?? [] });
  } catch {
    /* 快照坏了当没有 */
  }
}

// 快照里还没有 health 字段（功能上线前的老数据）——不打扰，一行说明即可
if (days.length === 0 || days.every((d) => d.health.length === 0)) {
  console.log('- ℹ 信源健康度数据尚未生成（新快照会自动带 health 字段，明天起生效）');
  process.exit(0);
}

// key → 按日期倒序的结果序列（[0] 是今天）
const bySource = new Map();
for (const { date, health } of days) {
  for (const h of health) {
    if (!bySource.has(h.id)) bySource.set(h.id, []);
    bySource.get(h.id).push({ ...h, date });
  }
}

const lines = [];
let okCount = 0;

for (const [id, runs] of bySource) {
  const today = runs[0];
  const yesterday = runs[1];

  if (today.ok) {
    okCount++;
    // 昨天失败今天恢复的，提一句恢复，便于追溯
    if (yesterday && !yesterday.ok) {
      lines.push(`- ✅ **${today.vendor} · ${today.label}** 已恢复（${yesterday.date} 曾失败）`);
    }
    continue;
  }

  // 连续失败天数：从今天往回数连续的 !ok
  let streak = 0;
  for (const r of runs) {
    if (r.ok) break;
    streak++;
  }
  const err = today.error ? `：${today.error}` : '';
  if (streak >= 2) {
    lines.push(`- ⚠️ **${today.vendor} · ${today.label}** 连续 ${streak} 天失败${err}`);
  } else if (yesterday) {
    lines.push(`- ⚠️ **${today.vendor} · ${today.label}** 今天失败（昨天正常）${err}`);
  } else {
    lines.push(`- ⚠️ **${today.vendor} · ${today.label}** 今天失败${err}`);
  }
}

console.log('### 信源健康度');
console.log('');
if (lines.length === 0) {
  console.log(`✅ 最近 ${days.length} 天全部 ${okCount} 个信源正常`);
} else {
  console.log(`正常 ${okCount} / ${bySource.size} 个信源，其余需要关注：`);
  console.log('');
  for (const l of lines) console.log(l);
}
