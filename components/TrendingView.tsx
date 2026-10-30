'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import { beijingDayKey, beijingWeekday, formatDateTime, formatMonthDay } from '@/lib/format';
import type { TrendingFeed, TrendingRepo, TrendingRepoStat } from '@/lib/types';

const DAY = 86400 * 1000;

const RANGES = [
  { key: '7', days: 7, label: '7 天' },
  { key: '14', days: 14, label: '14 天' },
  { key: 'all', days: Infinity, label: '全部' },
] as const;

type Board = 'daily' | 'weekly' | 'rising';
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
  const isRising = board === 'rising';
  // 「新上榜」= 这一期是我们第一次看到它。周榜不做这个判断（周榜不是按天滚动），
  // 新项目口径也不用——它本身就是「刚建仓」，再标一次「新」是重复信息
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
          {isRising && repo.ageDays ? (
            <span className="trend-badge">建仓 {repo.ageDays} 天</span>
          ) : null}
          {isRising && repo.sameOwner ? (
            <span className="trend-badge is-warn" title="同一组织在本期新仓池里有多个项目，可能是批量生成或刷星">
              同组织 {repo.sameOwner} 仓
            </span>
          ) : null}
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
          {isRising && repo.createdAt ? <span>建仓 {repo.createdAt}</span> : null}
        </div>
      </div>
      <div className="trend-delta">
        {isRising && repo.starsObserved ? (
          <>
            {/* star 台账攒出历史后，这里显示的是两次抓取间的真实观测差，比日均星代理可信 */}
            <strong>+{formatCount(repo.starsObserved.delta)}</strong>
            <span>{repo.starsObserved.days} 天实测</span>
          </>
        ) : isRising ? (
          <>
            <strong>均 {formatCount(repo.starsPerDay ?? 0)}</strong>
            <span>星/天</span>
          </>
        ) : (
          <>
            <strong>+{formatCount(repo.starsDelta)}</strong>
            <span>{isDaily ? '今日' : '本周'}</span>
          </>
        )}
      </div>
    </a>
  );
}

export default function TrendingView({ feed }: { feed: TrendingFeed }) {
  const [board, setBoard] = useState<Board>('daily');
  const [scope, setScope] = useState<Scope>('all');
  const [rangeKey, setRangeKey] = useState<string>('14');
  const [query, setQuery] = useState('');
  /** 已经铺出来的天数（滚到底自动加一批，不做页码跳转） */
  const [visibleDays, setVisibleDays] = useState(3);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const range = RANGES.find((r) => r.key === rangeKey) ?? RANGES[1];
  const todayKey = beijingDayKey(feed.now);

  const issues = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byScope = (r: TrendingRepo) =>
      scope === 'all' ? true : scope === 'ai' ? r.aiRelated : !r.aiRelated;
    // 搜索时项目名、作者（fullName 前缀）、中英文描述都参与匹配
    const byQuery = (r: TrendingRepo) =>
      !q ||
      r.fullName.toLowerCase().includes(q) ||
      (r.description ?? '').toLowerCase().includes(q) ||
      (r.descriptionZh ?? '').toLowerCase().includes(q);

    // 「新项目」是当前状态的快照，不是按天流水：只取最新一期。
    // 否则同一个项目只要还在 30 天窗口里，就会连续多天、每天重复出现一次。
    if (board === 'rising') {
      const latest = feed.issues.find((i) => (i.rising ?? []).length > 0);
      if (!latest) return [];
      return [{ date: latest.date, list: (latest.rising ?? []).filter(byScope).filter(byQuery) }];
    }

    const floor = range.days === Infinity ? '' : dayKeyMinus(todayKey, range.days - 1);
    return feed.issues
      .filter((i) => !floor || i.date >= floor)
      .map((i) => ({
        date: i.date,
        list: (i[board] ?? []).filter(byScope).filter(byQuery),
      }))
      .filter((i) => i.list.length > 0);
  }, [feed.issues, board, scope, range, todayKey, query]);

  // 换口径 / 换筛选 / 改搜索词，都退回第一批，避免还停在很深的位置
  useEffect(() => {
    setVisibleDays(3);
  }, [board, scope, rangeKey, query]);

  // 搜索时直接铺全部匹配结果：用户是奔着某一条来的，不该再让他往下滚
  const searching = query.trim().length > 0;
  const shownIssues = searching ? issues : issues.slice(0, visibleDays);
  const hasMore = !searching && shownIssues.length < issues.length;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setVisibleDays((n) => n + 3);
      },
      // 提前 600px 触发，滚到底之前下一批就已经在了
      { rootMargin: '600px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, issues.length, shownIssues.length]);

  const uniqueCount = useMemo(
    () => new Set(issues.flatMap((i) => i.list.map((r) => r.fullName))).size,
    [issues],
  );
  const totalDelta = useMemo(
    () => issues.reduce((n, i) => n + i.list.reduce((m, r) => m + r.starsDelta, 0), 0),
    [issues],
  );
  // 新项目口径的「头条数字」：这批里日均星最高的那个
  const maxRate = useMemo(
    () => issues.reduce((n, i) => Math.max(n, ...i.list.map((r) => r.starsPerDay ?? 0)), 0),
    [issues],
  );

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div>
            <h1 className="brand-title">GitHub 热榜</h1>
            <p className="brand-sub">
              近期涨得最猛的开源项目 · 日榜/周榜看「已经火了」，新项目看「刚冒头」· 一天一期
            </p>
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
          <strong>{uniqueCount}</strong> 个项目 · <strong>{issues.length}</strong> 期 ·{' '}
          {board === 'rising' ? (
            <>
              日均最高 <strong>+{formatCount(maxRate)}</strong> 星
            </>
          ) : (
            <>
              累计新增 <strong>+{formatCount(totalDelta)}</strong> star
            </>
          )}
        </div>
        <div className="toolbar-controls">
          <div className="window-switch" role="group" aria-label="榜单口径">
            <button aria-pressed={board === 'daily'} onClick={() => setBoard('daily')}>
              日榜
            </button>
            <button aria-pressed={board === 'weekly'} onClick={() => setBoard('weekly')}>
              周榜
            </button>
            <button aria-pressed={board === 'rising'} onClick={() => setBoard('rising')}>
              新项目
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
          {/* 「新项目」只展示最新一期快照，时间范围对它没有意义 */}
          {board === 'rising' ? null : (
            <div className="window-switch" role="group" aria-label="时间范围">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  aria-pressed={r.key === range.key}
                  onClick={() => setRangeKey(r.key)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="trend-search">
        <input
          type="search"
          className="trend-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜项目名、作者或描述，比如 filee"
          aria-label="搜索项目"
        />
        {searching ? (
          <>
            <span className="trend-search-count">
              匹配 <strong>{uniqueCount}</strong> 个项目
            </span>
            <button type="button" className="trend-search-clear" onClick={() => setQuery('')}>
              清空
            </button>
          </>
        ) : null}
      </div>

      {issues.length === 0 ? (
        <section className="empty">
          <div className="empty-mark">∅</div>
          <h3>{searching ? '没有匹配的项目' : '这个范围内还没有榜单'}</h3>
          <p>
            {searching
              ? `没找到包含「${query.trim()}」的项目。换个关键词，或者清空搜索看完整榜单。`
              : 'GitHub 热榜每天抓两轮（早 6 点 / 中午 12 点，北京时间）。「新项目」口径只收建仓 30 天内、≥300 星的项目，换个更长的时间范围或另一口径看看。'}
          </p>
          {searching ? (
            <button type="button" className="empty-link" onClick={() => setQuery('')}>
              清空搜索
            </button>
          ) : (
            <a
              className="empty-link"
              href="https://github.com/trending"
              target="_blank"
              rel="noopener noreferrer"
            >
              去 GitHub Trending 看看 ↗
            </a>
          )}
        </section>
      ) : (
        <>
          {shownIssues.map((issue) => {
            const daysAgo = Math.round(
              (Date.parse(`${todayKey}T00:00:00+08:00`) -
                Date.parse(`${issue.date}T00:00:00+08:00`)) /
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
          })}

          {/* 滚到这里就自动接下一批，不打断阅读，也不用点按钮 */}
          {hasMore ? (
            <div ref={sentinelRef} className="trend-more">
              已显示 {shownIssues.length} / {issues.length} 期 · 继续下滑加载
            </div>
          ) : !searching && issues.length > 3 ? (
            <div className="trend-more is-end">全部 {issues.length} 期已加载完</div>
          ) : null}
        </>
      )}

      <footer className="footer">
        <span>
          日榜/周榜来自 GitHub 官方 Trending（按区间 star 增量排）；「新项目」来自 GitHub Search
          API（建仓 30 天内，有 star 台账历史时按实测增量排，否则按日均星排，只展示最新一期快照）。「AI / 通用工具」按项目名与描述的关键词自动标注
        </span>
        <span>共 {feed.snapshotCount} 个数据批次 · AgentInfoCrawler</span>
      </footer>
    </div>
  );
}
