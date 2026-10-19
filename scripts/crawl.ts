/**
 * 抓取入口：一条命令跑完一轮。
 *
 *   npm run crawl                 # 默认抓过去 24 小时
 *   npm run crawl -- --hours=168  # 首次回填过去 7 天
 *   npm run crawl -- --dry-run    # 只打印结果，不写文件
 *   npm run crawl -- --only=openai,google
 *
 * 流程：并发抓取各信源 → 窗口过滤 → 去重 → 厂商归类 → （可选）AI 摘要 → 写当天快照
 */
import { TOPICS, VENDORS } from '../lib/catalog';
import { beijingDayKey } from '../lib/format';
import type { NewsItem, VendorId, TopicId, ReadingEntry, TrendingRepo } from '../lib/types';
import { windowStart, logTime } from './lib/dates';
import { createSummarizer, resolveProvider, summarizeItems } from './lib/summarize';
import { itemId, readSnapshot, removeDemoSnapshots, writeSnapshot } from './lib/snapshot';
import { readReading, writeReading } from './lib/reading-store';
import { readTrending, writeTrending } from './lib/trending-store';
import { translateShortLines } from './lib/i18n';
import { SOURCES } from './sources/registry';
import { collectWaytoagi } from './sources/reading';
import { collectGithubTrending } from './sources/trending';
import type { RawItem, SourceDef } from './sources/types';

interface Options {
  hours: number;
  dryRun: boolean;
  limit: number;
  only: Set<string> | null;
  summarize: boolean;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { hours: 24, dryRun: false, limit: 200, only: null, summarize: true };
  for (const arg of argv) {
    const [key, value = ''] = arg.replace(/^--/, '').split('=');
    switch (key) {
      case 'hours':
        opts.hours = Math.max(1, Number(value) || 24);
        break;
      case 'limit':
        opts.limit = Math.max(1, Number(value) || 200);
        break;
      case 'only':
        opts.only = new Set(value.split(',').map((s) => s.trim()).filter(Boolean));
        break;
      case 'dry-run':
        opts.dryRun = true;
        break;
      case 'no-summarize':
        opts.summarize = false;
        break;
      default:
        break;
    }
  }
  return opts;
}

/** 把抓到的原始条目归一化成 NewsItem */
function toNewsItem(raw: RawItem, topicId: TopicId, multiTopic = false): NewsItem | null {
  if (!raw.publishedAt) return null;
  const publishedAt = raw.publishedAt;
  const baseId = itemId(raw.vendorId, raw.url);
  const item: NewsItem = {
    // 同一条内容出现在多个主题下时，id 要带主题后缀，否则会被去重塌缩成一条
    id: multiTopic ? `${baseId}::${topicId}` : baseId,
    topicId,
    vendorId: raw.vendorId,
    title: raw.title.trim(),
    titleZh: raw.title.trim(), // 未启用摘要时，中文标题 = 原文标题
    summary: (raw.summary ?? '').trim(),
    summaryZh: '',
    url: raw.url,
    sourceName: '',
    sourceType: 'official-blog',
    publishedAt,
    lang: raw.lang,
  };
  if (raw.metrics && raw.metrics.length > 0) item.metrics = raw.metrics;
  if (raw.tags && raw.tags.length > 0) item.tags = raw.tags;
  return item;
}

/**
 * 条目归到哪些主题：以信源自己的声明为准。
 * 一家厂商可能横跨多个主题（Codex 既在「超级智能体」也在「AI 编程」），
 * 所以不能从厂商反推。信源可以声明多个主题，这时同一条内容会在每个主题下各出一份
 * （id 带主题后缀，避免互相覆盖）；只有信源没声明时才按「第一个引用该厂商的主题」兜底。
 */
function topicsOf(source: SourceDef): TopicId[] {
  if (source.topicId) return Array.isArray(source.topicId) ? source.topicId : [source.topicId];
  const topic = TOPICS.find((t) => t.vendors.includes(source.vendorId));
  return [topic?.id ?? 'super-agent'];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const nowMs = Date.now();
  const sinceMs = windowStart(nowMs, opts.hours);
  const runDay = beijingDayKey(new Date(nowMs).toISOString());

  console.log('━'.repeat(66));
  console.log(`AI 情报站 · 抓取开始`);
  console.log(`窗口：过去 ${opts.hours} 小时（${logTime(new Date(sinceMs).toISOString())} 起）`);
  console.log(`批次日期：${runDay}${opts.dryRun ? '   [DRY RUN 不写文件]' : ''}`);
  console.log('━'.repeat(66));

  const active = SOURCES.filter(
    (s) => s.status === 'active' && (!opts.only || opts.only.has(s.vendorId)),
  );
  const skipped: SourceDef[] = SOURCES.filter((s) => s.status !== 'active');

  const results: { source: SourceDef; raw: RawItem[]; error?: string }[] = [];

  // 各信源并发抓取；单个源失败不中断整轮
  await Promise.all(
    active.map(async (source) => {
      try {
        const raw = (await source.collect!({ sinceMs, nowMs })) ?? [];
        results.push({ source, raw });
      } catch (err) {
        results.push({ source, raw: [], error: (err as Error).message });
      }
    }),
  );

  results.sort((a, b) => a.source.vendorId.localeCompare(b.source.vendorId));

  // ── 汇总 + 去重 ──
  const byId = new Map<string, NewsItem>();
  const duplicates = new Set<string>();

  for (const { source, raw } of results) {
    const topics = topicsOf(source);
    for (const r of raw) {
      // 窗口过滤的兜底：各 collector 自己会尽量过滤，但不能指望它们都对
      if (!r.publishedAt || Date.parse(r.publishedAt) < sinceMs) continue;
      const key = `${source.vendorId}::${r.url}`;
      if (duplicates.has(key)) continue;
      duplicates.add(key);
      for (const topicId of topics) {
        const item = toNewsItem(r, topicId, topics.length > 1);
        if (!item) continue;
        item.sourceName = r.sourceName ?? source.label;
        item.sourceType = source.sourceType;
        if (!byId.has(item.id)) byId.set(item.id, item);
      }
    }
  }

  const collected = [...byId.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  // ── 抓取报告 ──
  console.log('\n信源抓取结果：');
  for (const { source, raw, error } of results) {
    const vendor = VENDORS[source.vendorId];
    const inWin = raw.filter((r) => r.publishedAt && Date.parse(r.publishedAt) >= sinceMs).length;
    if (error) {
      console.log(`  ✗ ${vendor.name.padEnd(12)} ${source.label.padEnd(10)} 失败：${error}`);
    } else {
      console.log(
        `  ${inWin > 0 ? '●' : '○'} ${vendor.name.padEnd(12)} ${source.label.padEnd(10)} 窗口内 ${String(inWin).padStart(3)} 条 / 抓到 ${String(raw.length).padStart(3)} 条`,
      );
    }
  }

  if (skipped.length > 0) {
    console.log('\n未接入的信源（需后续处理）：');
    for (const s of skipped) {
      console.log(`  ⚠ ${VENDORS[s.vendorId].name.padEnd(12)} [${s.status}] ${s.note ?? ''}`);
    }
  }

  console.log(`\n窗口内合计 ${collected.length} 条（去重后）`);

  if (collected.length === 0) {
    console.log('\n⚠ 本轮没有抓到任何更新。若信源本身低频更新，这是正常的；');
    console.log('  若是首次运行，建议回填更长时间：npm run crawl -- --hours=168');
  }

  // ── AI 摘要（可选） ──
  let summaryStats: { ok: number; failed: number } | null = null;
  const provider = resolveProvider();
  if (opts.summarize && provider !== 'none') {
    const summarizer = createSummarizer(provider);
    if (summarizer) {
      const targets = collected.slice(0, opts.limit);
      console.log(`\nAI 摘要：${summarizer.label} / ${summarizer.model}，处理 ${targets.length} 条…`);
      summaryStats = await summarizeItems(targets, summarizer);
      console.log(`  成功 ${summaryStats.ok} 条，失败 ${summaryStats.failed} 条`);
    }
  } else {
    console.log('\nAI 摘要：未启用（只聚合不摘要，标题保留原文）');
  }

  if (opts.dryRun) {
    console.log('\n── DRY RUN 前 5 条样例 ──');
    for (const item of collected.slice(0, 5)) {
      console.log(`  [${VENDORS[item.vendorId].name}] ${item.title}`);
      console.log(`      ${item.publishedAt}  ${item.url}`);
      if (item.summaryZh) console.log(`      摘要：${item.summaryZh}`);
    }
    console.log('\n未写文件。');
    return;
  }

  // ── 写快照（与当天已有快照合并，避免同日重复运行丢数据） ──
  const existing = readSnapshot(runDay);
  const merged = new Map<string, NewsItem>();
  for (const it of existing?.items ?? []) merged.set(it.id, it);
  let added = 0;
  for (const it of collected) {
    if (!merged.has(it.id)) added++;
    merged.set(it.id, it);
  }

  const items = [...merged.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const file = writeSnapshot({
    date: runDay,
    generatedAt: new Date(nowMs).toISOString(),
    source: 'live',
    items,
  });

  const removedDemo = removeDemoSnapshots();
  console.log(`\n✓ 已写入 ${file}`);
  console.log(`  批次条目 ${items.length} 条（本轮新增 ${added} 条）`);
  if (removedDemo.length > 0) {
    console.log(`  已移除示例数据批次：${removedDemo.join(', ')}`);
  }

  // ── AI 圈在读（WaytoAGI 每日精选）：独立数据线，写进 data/reading/ ──
  // 它不是厂商、不属于任何主题，所以不参与上面的归类/去重，也不因它失败而中断主流程。
  // --only 是「只抓指定厂商」的调试开关，这时跳过，免得顺手写脏了阅读快照。
  if (!opts.only) {
    try {
      const entries = await collectWaytoagi(nowMs);
      const existingReading = readReading(runDay);
      const mergedReading = new Map<string, ReadingEntry>();
      for (const e of existingReading?.entries ?? []) mergedReading.set(e.id, e);
      let readingAdded = 0;
      for (const e of entries) {
        if (!mergedReading.has(e.id)) readingAdded++;
        mergedReading.set(e.id, e);
      }
      const readingItems = [...mergedReading.values()].sort((a, b) => b.date.localeCompare(a.date));
      const readingFile = writeReading({
        date: runDay,
        generatedAt: new Date(nowMs).toISOString(),
        source: 'live',
        entries: readingItems,
      });
      console.log(
        `\n✓ AI 圈在读（WaytoAGI）→ ${readingFile}\n  累计 ${readingItems.length} 期（本轮新增 ${readingAdded} 期）`,
      );
    } catch (err) {
      console.warn(`\n⚠ AI 圈在读抓取失败（不影响厂商快照）：${(err as Error).message}`);
    }
  }

  // ── GitHub 热榜：另一条独立数据线，写进 data/trending/ ──
  // 与「AI 圈在读」同理：不属于任何主题，失败了也不影响厂商快照。
  if (!opts.only) {
    try {
      const { daily, weekly, rising } = await collectGithubTrending();

      // 与当天已有快照合并：新抓的覆盖同 id 的旧记录（star 数会变），
      // 然后按增量重排名次——榜单的语义就是「按今天涨了多少排」。
      // 注意 descriptionZh 要保住：抓取器给的是英文原文，中文对照是后补的，
      // 直接 {...prev, ...next} 会把上一轮已经译好的中文冲掉。
      const mergeRepos = (prev: TrendingRepo[] | undefined, next: TrendingRepo[]): TrendingRepo[] => {
        const byId = new Map<string, TrendingRepo>();
        for (const r of prev ?? []) byId.set(r.id, r);
        for (const r of next) {
          const old = byId.get(r.id);
          byId.set(r.id, old?.descriptionZh ? { ...r, descriptionZh: old.descriptionZh } : r);
        }
        return [...byId.values()]
          .sort((a, b) => b.starsDelta - a.starsDelta)
          .map((r, i) => ({ ...r, rank: i + 1 }));
      };

      const existingTrending = readTrending(runDay);
      const mergedDaily = mergeRepos(existingTrending?.daily, daily);
      const mergedWeekly = mergeRepos(existingTrending?.weekly, weekly);

      // 新项目口径按「日均星」排序，不能用 mergeRepos（那是按区间增量排的）。
      // 同一天跑两轮时取并集，但保留 50 条上限，避免第二轮把上一轮掉榜的项目又堆回来。
      const mergeRising = (
        prev: TrendingRepo[] | undefined,
        next: TrendingRepo[],
      ): TrendingRepo[] => {
        const byId = new Map<string, TrendingRepo>();
        for (const r of prev ?? []) byId.set(r.id, r);
        for (const r of next) {
          const old = byId.get(r.id);
          byId.set(r.id, old?.descriptionZh ? { ...r, descriptionZh: old.descriptionZh } : r);
        }
        return [...byId.values()]
          .sort((a, b) => (b.starsPerDay ?? 0) - (a.starsPerDay ?? 0) || b.stars - a.stars)
          .slice(0, 60)
          .map((r, i) => ({ ...r, rank: i + 1 }));
      };
      const mergedRising = mergeRising(existingTrending?.rising, rising);

      // ── 中文对照（可选）──
      // 没配 LLM_PROVIDER / 没 Key 时 translateShortLines 返回空 Map，
      // 快照里就不写 descriptionZh，页面自然只显示英文原文：不编造、不占位。
      let dailyOut = mergedDaily;
      let weeklyOut = mergedWeekly;
      let risingOut = mergedRising;
      let zhCount = 0;
      let zhTotal = 0;
      try {
        const descs = [
          ...new Set(
            [...mergedDaily, ...mergedWeekly, ...mergedRising]
              .map((r) => r.description.trim())
              .filter(Boolean),
          ),
        ];
        zhTotal = descs.length;
        const i18n = await translateShortLines(descs);
        if (i18n.provider) {
          // 直译结果按原文精确匹配挂回去；挂不上的保持只有英文
          const attach = (rows: TrendingRepo[]) =>
            rows.map((r) => {
              const zh = i18n.translated.get(r.description.trim());
              return zh ? { ...r, descriptionZh: zh } : r;
            });
          dailyOut = attach(mergedDaily);
          weeklyOut = attach(mergedWeekly);
          risingOut = attach(mergedRising);
          zhCount = descs.filter((d) => i18n.translated.has(d)).length;
          console.log(
            `  中文对照：${zhCount}/${zhTotal} 条（词库命中 ${i18n.cached} 条 · ${i18n.provider}${i18n.failedBatches > 0 ? ` · ${i18n.failedBatches} 批失败` : ''}）`,
          );
        } else {
          console.log('  中文对照：未启用（没配 LLM_PROVIDER / Key），页面只显示英文原文');
        }
      } catch (err) {
        console.warn(`  中文对照失败（不影响热榜本身）：${(err as Error).message}`);
      }

      const trendingFile = writeTrending({
        date: runDay,
        generatedAt: new Date(nowMs).toISOString(),
        source: 'live',
        daily: dailyOut,
        weekly: weeklyOut,
        rising: risingOut,
      });
      console.log(
        `\n✓ GitHub 热榜 → ${trendingFile}\n  日榜 ${dailyOut.length} 条 / 周榜 ${weeklyOut.length} 条 / 新项目 ${risingOut.length} 条`,
      );
    } catch (err) {
      console.warn(`\n⚠ GitHub 热榜抓取失败（不影响厂商快照）：${(err as Error).message}`);
    }
  }

  // 全部信源都失败时以非零码退出，让 CI 报警
  const activeFailures = results.filter((r) => r.error).length;
  if (activeFailures === active.length && active.length > 0) {
    console.error('\n✗ 所有信源均抓取失败');
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('抓取任务异常终止：', err);
  process.exitCode = 1;
});
