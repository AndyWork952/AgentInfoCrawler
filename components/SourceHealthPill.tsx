'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '@/lib/format';
import type { HealthReport } from '@/lib/health';

/**
 * 顶栏的「信源健康度」入口。
 *
 * 设计取舍：
 * - **正常时不抢注意力**：一个绿点 + 「59 路信源正常」，占一个 pill 的位置就够；
 * - **异常时自己跳出来**：变色 + 直接写出「2 路信源异常」，不用点进去才知道；
 * - **点开才看细节**：同一天里 59 路逐条列出太长，面板只列失败的，再按主题给汇总。
 *
 * 数据在构建期算好（lib/health.ts），这里只负责渲染与开合，
 * 所以它是纯展示组件，不需要请求任何接口。
 */
export default function SourceHealthPill({ report }: { report: HealthReport }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // 点外面 / 按 Esc 关闭。面板是浮层，不做这两件事会一直挡着内容。
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // 还没有任何 health 数据（老快照）时整块不渲染，避免顶栏出现一个空壳
  if (report.total === 0) return null;

  const isBad = report.failing > 0;
  const span =
    report.dates.length <= 1
      ? `仅 ${report.dates[0]?.slice(5) ?? '—'} 一天`
      : `${report.dates[0].slice(5)} ~ ${report.dates[report.dates.length - 1].slice(5)}，共 ${report.dates.length} 天`;

  return (
    <div className="health-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`meta-pill health-pill${isBad ? ' is-bad' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="dot" />
        {isBad ? `${report.failing} 路信源异常` : `${report.total} 路信源正常`}
      </button>

      {open ? (
        <div className="health-panel" role="dialog" aria-label="信源健康度">
          <div className="health-panel-head">
            <strong>信源健康度</strong>
            <span>{report.latestAt ? `最近抓取 ${formatDateTime(report.latestAt)}` : '暂无抓取记录'}</span>
          </div>

          {isBad ? (
            <ul className="health-broken">
              {report.broken.map((s) => (
                <li key={s.id}>
                  <div className="health-broken-top">
                    <span className="health-name">
                      {s.vendor} · {s.label}
                    </span>
                    <span className="health-days">连续 {s.failDays} 天失败</span>
                  </div>
                  <div className="health-broken-meta">
                    {s.lastOkDate ? `上次成功 ${s.lastOkDate.slice(5)}` : '观测窗口内从未成功'}
                    {s.error ? ` · ${s.error}` : ''}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="health-ok">
              最近一次抓取，{report.total} 路信源全部返回正常。
            </p>
          )}

          <div className="health-groups">
            {report.groups.map((g) => (
              <div className="health-group" key={g.topicId}>
                <span className="health-group-name">{g.name}</span>
                <span className={`health-group-val${g.failing > 0 ? ' is-bad' : ''}`}>
                  {g.failing > 0 ? `${g.failing} / ${g.total} 路异常` : `${g.total} 路 ✓`}
                </span>
              </div>
            ))}
          </div>

          <p className="health-note">
            观测窗口 {span}。只统计厂商信源；GitHub 热榜与 WaytoAGI 精选是独立数据线，不在此列。
          </p>        </div>
      ) : null}
    </div>
  );
}
