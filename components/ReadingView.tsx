'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import { beijingDayKey, beijingWeekday, formatDateTime } from '@/lib/format';
import type { ReadingEntry, ReadingFeed } from '@/lib/types';

const DAY = 86400 * 1000;

const RANGES = [
  { key: '7', days: 7, label: '7 天' },
  { key: '14', days: 14, label: '14 天' },
  { key: 'all', days: Infinity, label: '全部' },
] as const;

/** 从北京时间日键往前推 n 天 */
function dayKeyMinus(dayKey: string, days: number): string {
  return beijingDayKey(new Date(Date.parse(`${dayKey}T00:00:00+08:00`) - days * DAY).toISOString());
}

/** 2026-10-11 → 10月11日 */
function monthDayCn(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

function ReadingCard({ entry, todayKey }: { entry: ReadingEntry; todayKey: string }) {
  const daysAgo = Math.round(
    (Date.parse(`${todayKey}T00:00:00+08:00`) - Date.parse(`${entry.date}T00:00:00+08:00`)) / DAY,
  );
  const rel = daysAgo === 0 ? '今天' : daysAgo === 1 ? '昨天' : daysAgo === 2 ? '前天' : '';
  const iso = `${entry.date}T00:00:00+08:00`;

  return (
    <div className="reading-card">
      <div className="reading-head">
        {rel ? <span className="reading-rel">{rel}</span> : null}
        <span className="reading-day">
          {monthDayCn(entry.date)} {beijingWeekday(iso)}
        </span>
        <span className="reading-count">{entry.posts.length} 篇</span>
        <a className="reading-open" href={entry.url} target="_blank" rel="noopener noreferrer">
          去 WaytoAGI ↗
        </a>
      </div>
      <ul className="reading-posts">
        {entry.posts.map((p, i) => {
          const href = entry.links?.[i];
          return (
            <li className="reading-post" key={`${entry.id}-${i}`}>
              {href ? (
                <a className="reading-post-link" href={href} target="_blank" rel="noopener noreferrer">
                  {p}
                </a>
              ) : (
                p
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ReadingView({ feed }: { feed: ReadingFeed }) {
  const [rangeKey, setRangeKey] = useState<string>('14');
  const range = RANGES.find((r) => r.key === rangeKey) ?? RANGES[1];
  const todayKey = beijingDayKey(feed.now);

  const visible = useMemo(() => {
    if (range.days === Infinity) return feed.entries;
    const floor = dayKeyMinus(todayKey, range.days - 1);
    return feed.entries.filter((e) => e.date >= floor);
  }, [feed.entries, range, todayKey]);

  const totalPosts = visible.reduce((n, e) => n + e.posts.length, 0);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div>
            <h1 className="brand-title">WaytoAGI 精选</h1>
            <p className="brand-sub">AI 圈在读 · 取自 WaytoAGI 知识库的「近 7 日更新日志」</p>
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
          <strong>{visible.length}</strong> 期 · 共 <strong>{totalPosts}</strong> 篇 ·{' '}
          <span style={{ color: 'var(--text-3)' }}>收录自 WaytoAGI（通往 AGI 之路）</span>
        </div>
        <div className="toolbar-controls">
          <div className="window-switch" role="group" aria-label="时间范围">
            {RANGES.map((r) => (
              <button key={r.key} aria-pressed={r.key === range.key} onClick={() => setRangeKey(r.key)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <section className="empty">
          <div className="empty-mark">∅</div>
          <h3>这个范围内还没有精选</h3>
          <p>WaytoAGI 的更新日志暂未同步，或换个更长的时间范围看看。</p>
          <a
            className="empty-link"
            href="https://waytoagi.feishu.cn/wiki/QPe5w5g7UisbEkkow8XcDmOpn8e"
            target="_blank"
            rel="noopener noreferrer"
          >
            去 WaytoAGI 看看 ↗
          </a>
        </section>
      ) : (
        <div className="reading-list">
          {visible.map((e) => (
            <ReadingCard key={e.id} entry={e} todayKey={todayKey} />
          ))}
        </div>
      )}

      <footer className="footer">
        <span>收录自 WaytoAGI（通往 AGI 之路）的「近 7 日更新日志」· 一天一期 · 与厂商更新序列分开呈现</span>
        <span>共 {feed.snapshotCount} 个数据批次 · AgentInfoCrawler</span>
      </footer>
    </div>
  );
}
