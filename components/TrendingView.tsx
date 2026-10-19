'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import { beijingDayKey, beijingWeekday, formatDateTime, formatMonthDay } from '@/lib/format';
import type { TrendingFeed, TrendingRepo, TrendingRepoStat } from '@/lib/types';

const DAY = 86400 * 1000;

const RANGES = [
  { key: '7', days: 7, label: '7 天' },
  { key: '14', days: 14, label: '14 天' },
  { key: 'all', days: Infinity, label: '全部' },
] as const;

type Board = 'daily' | 'weekly';
type Scope = 'all' | 'ai' | 'general';

/** 从北京时间日键往前推 n 天 */
function dayKeyMinus(dayKey: string, days: number): string {
  return beijingDayKey(new Date(Date.parse(`${dayKey}T00:00:00+08:00`) - days * DAY).toISOString());
}

/** 2026-10-16 → 10月16日 */
function monthDayCn(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

/** 2345 → 2.3k / 53373 → 53k / 216649 → 217k */
function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${Math.round(n / 1000)}k`;
}

function TrendRow({
  repo,
  stat,
  board,
  issueDate,
}: {
  repo: TrendingRepo;
  stat?: TrendingRepoStat;
  board: Board;
  issueDate: string;
}) {
  const isDaily = board === 'daily';
  // 「新上榜」= 这一期是我们第一次看到它。周榜不做这个判断（周榜不是按天滚动）
  const isNew = isDaily && stat ? stat.firstSeen === issueDate : false;
  const streak = isDaily && stat && stat.streak >= 2 ? stat.streak : 0;

  return (
    <a className="trend-row" href={repo.url} target="_blank" rel="noopener noreferrer">
      <span className="trend-rank" data-top={repo.rank <= 3 ? 'true' : undefined}>
        {repo.rank}
      </span>
      <div className="trend-body">
        <div className="trend-title-row">
          <span className="trend-repo">{repo.fullName}</span>
          {isNew ? <span className="trend-badge is-new">新上榜</span> : null}
          {streak > 0 ? <span className="trend-badge">连续 {streak} 天</span> : null}
          {!repo.aiRelated ? <span className="trend-badge is-general">通用工具</span> : null}
        </div>
        {/* 有中文就中文为主、英文原文压成小字对照；没翻译（未配模型）就只显示原文 */}
        {repo.descriptionZh ? (
          <>
            <p className="trend-desc">{repo.descriptionZh}</p>
            {repo.description ? <p className="trend-desc-en">{repo.description}</p> : null}
          </>
        ) : repo.description ? (
          <p className="trend-desc">{repo.description}</p>
        ) : null}
        <div className="trend-meta">
          {repo.language ? <span className="trend-lang">{repo.language}</span> : null}
          <span>总 star {formatCount(repo.stars)}</span>
          <span>fork {formatCount(repo.forks)}</span>
        </div>
      </div>
      <div className="trend-delta">
        <strong>+{formatCount(repo.starsDelta)}</strong>
        <span>{isDaily ? '今日' : '本周'}</span>
      </div>
    </a>
  );
}

export default function TrendingView({ feed }: { feed: TrendingFeed }) {
  const [board, setBoard] = useState<Board>('daily');
  const [scope, setScope] = useState<Scope>('all');
  const [rangeKey, setRangeKey] = useState<string>('14');

  const range = RANGES.find((r) => r.key === rangeKey) ?? RANGES[1];
  const todayKey = beijingDayKey(feed.now);

  const issues = useMemo(() => {
    const floor = range.days === Infinity ? '' : dayKeyMinus(todayKey, range.days - 1);
    return feed.issues
      .filter((i) => !floor || i.date >= floor)
      .map((i) => ({
        date: i.date,
        list: (i[board] ?? []).filter((r) =>
          scope === 'all' ? true : scope === 'ai' ? r.aiRelated : !r.aiRelated,
        ),
      }))
      .filter((i) => i.list.length > 0);
  }, [feed.issues, board, scope, range, todayKey]);

  const uniqueCount = useMemo(
    () => new Set(issues.flatMap((i) => i.list.map((r) => r.fullName))).size,
    [issues],
  );
  const totalDelta = useMemo(
    () => issues.reduce((n, i) => n + i.list.reduce((m, r) => m + r.starsDelta, 0), 0),
    [issues],
  );

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div>
            <h1 className="brand-title">GitHub 热榜</h1>
            <p className="brand-sub">近期涨得最猛的开源项目 · 按 star 增速排名 · 一天一期</p>
          </div>
        </div>
        <div className="topbar-meta">
          <Link className="meta-pill is-link" href="/">
            ← 返回 AI 情报站
          </Link>
          <span className="meta-pill">
            <span className="dot" />
            数据更新于 {feed.latestGeneratedAt ? formatDateTime(feed.latestGeneratedAt) : '暂无'}
          </span>
        </div>
      </header>

      <div className="toolbar">
        <div className="toolbar-stats">
          <strong>{uniqueCount}</strong> 个项目 · <strong>{issues.length}</strong> 期 · 累计新增{' '}
          <strong>+{formatCount(totalDelta)}</strong> star
        </div>
        <div className="toolbar-controls">
          <div className="window-switch" role="group" aria-label="榜单口径">
            <button aria-pressed={board === 'daily'} onClick={() => setBoard('daily')}>
              日榜
            </button>
            <button aria-pressed={board === 'weekly'} onClick={() => setBoard('weekly')}>
              周榜
            </button>
          </div>
          <div className="window-switch" role="group" aria-label="项目类型">
            <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              全部
            </button>
            <button aria-pressed={scope === 'ai'} onClick={() => setScope('ai')}>
              AI
            </button>
            <button aria-pressed={scope === 'general'} onClick={() => setScope('general')}>
              通用工具
            </button>
          </div>
          <div className="window-switch" role="group" aria-label="时间范围">
            {RANGES.map((r) => (
              <button key={r.key} aria-pressed={r.key === range.key} onClick={() => setRangeKey(r.key)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {issues.length === 0 ? (
        <section className="empty">
          <div className="empty-mark">∅</div>
          <h3>这个范围内还没有榜单</h3>
          <p>
            GitHub 热榜每天抓两轮（早 6 点 / 中午 12 点，北京时间）。换个更长的时间范围看看，或者切成另一口径的榜单。
          </p>
          <a
            className="empty-link"
            href="https://github.com/trending"
            target="_blank"
            rel="noopener noreferrer"
          >
            去 GitHub Trending 看看 ↗
          </a>
        </section>
      ) : (
        issues.map((issue) => {
          const daysAgo = Math.round(
            (Date.parse(`${todayKey}T00:00:00+08:00`) - Date.parse(`${issue.date}T00:00:00+08:00`)) /
              DAY,
          );
          const rel =
            daysAgo === 0 ? '今天' : daysAgo === 1 ? '昨天' : daysAgo === 2 ? '前天' : '更早';
          const iso = `${issue.date}T00:00:00+08:00`;

          return (
            <section className="day-group" key={`${board}-${issue.date}`}>
              <div className="day-head">
                <span className="day-label">{rel}</span>
                <span className="day-date">
                  {formatMonthDay(iso)} {beijingWeekday(iso)}
                </span>
                <span className="day-line" />
                <span className="day-date">{issue.list.length} 个项目</span>
              </div>
              <div className="trend-list">
                {issue.list.map((repo) => (
                  <TrendRow
                    key={repo.id}
                    repo={repo}
                    stat={feed.stats[repo.fullName]}
                    board={board}
                    issueDate={issue.date}
                  />
                ))}
              </div>
            </section>
          );
        })
      )}

      <footer className="footer">
        <span>
          数据来自 GitHub 官方 Trending 日榜 / 周榜 · 名次按 star 增量排 · 「AI / 通用工具」按项目名与
          描述的关键词自动标注
        </span>
        <span>共 {feed.snapshotCount} 个数据批次 · AgentInfoCrawler</span>
      </footer>
    </div>
  );
}
