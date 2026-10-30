'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import SourceHealthPill from '@/components/SourceHealthPill';
import {
  MODEL_TYPE_HINT,
  MODEL_TYPE_LABEL,
  MODEL_TYPE_ORDER,
  SOURCE_TYPE_LABEL,
  TOPICS,
  getVendor,
  isModelType,
} from '@/lib/catalog';
import { VENDOR_SOURCES, sourceCoverage } from '@/lib/source-status';
import {
  beijingDayKey,
  beijingWeekday,
  displayTime,
  formatDateTime,
  formatMonthDay,
  windowLabel,
} from '@/lib/format';
import type { Feed, ModelType, NewsItem, TopicId, VendorId } from '@/lib/types';
import type { HealthReport } from '@/lib/health';

type VendorFilter = VendorId | 'all';
type ModelTypeFilter = ModelType | 'all';

const HOUR = 3600 * 1000;

const WINDOWS = [
  { key: '24h', hours: 24, label: '24 小时' },
  { key: '3d', hours: 72, label: '3 天' },
  { key: '7d', hours: 168, label: '7 天' },
  { key: 'all', hours: 'all' as const, label: '全部' },
] as const;

interface DayGroup {
  key: string;
  label: string;
  dateText: string;
  items: NewsItem[];
}

function groupByDay(items: NewsItem[], nowIso: string): DayGroup[] {
  const todayKey = beijingDayKey(nowIso);
  const todayStart = Date.parse(`${todayKey}T00:00:00+08:00`);

  const map = new Map<string, NewsItem[]>();
  for (const item of items) {
    const key = beijingDayKey(item.publishedAt);
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  }

  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, list]) => {
      // 注意方向：过去的天数 = 今天零点 - 该组零点（正数）
      const daysAgo = Math.round((todayStart - Date.parse(`${key}T00:00:00+08:00`)) / (24 * HOUR));
      const label =
        daysAgo === 0 ? '今天' : daysAgo === 1 ? '昨天' : daysAgo === 2 ? '前天' : '更早';
      return {
        key,
        label,
        dateText: `${formatMonthDay(list[0].publishedAt)} ${beijingWeekday(list[0].publishedAt)}`,
        items: list,
      };
    });
}

type SourceChannel = 'official' | 'media';

interface SourceOption {
  /** 筛选键：name:<来源名> */
  key: string;
  label: string;
  channel: SourceChannel;
  count: number;
}

/** 条目的来源名称：官方信源用它自己的 label（官方博客 / 更新日志…），媒体信源用媒体名（IT之家 / TechCrunch…） */
function sourceLabel(item: NewsItem): string {
  return item.sourceName || SOURCE_TYPE_LABEL[item.sourceType];
}

/** 一手官方 or 二手媒体 —— 决定来源标签的样式与下拉分组 */
function sourceChannel(item: NewsItem): SourceChannel {
  return item.sourceType === 'media' ? 'media' : 'official';
}

/** 来源筛选键：all / channel:official / channel:media / name:<来源名> */
function matchesSource(item: NewsItem, key: string): boolean {
  if (key === 'all') return true;
  if (key === 'channel:official') return sourceChannel(item) === 'official';
  if (key === 'channel:media') return sourceChannel(item) === 'media';
  if (key.startsWith('name:')) return sourceLabel(item) === key.slice(5);
  return true;
}

/** 条目身上的模型类型标签（大模型更新主题用），过滤掉未知值 */
function modelTypesOf(item: NewsItem): ModelType[] {
  return (item.tags ?? []).filter(isModelType);
}

/** 模型类型筛选：条目带该类型标签才算命中；无标签的条目只在「全部」下出现 */
function matchesModelType(item: NewsItem, key: ModelTypeFilter): boolean {
  if (key === 'all') return true;
  return (item.tags ?? []).includes(key);
}

function NewsCard({ item, nowIso }: { item: NewsItem; nowIso: string }) {
  const vendor = getVendor(item.vendorId);
  const showOriginalTitle = item.titleZh !== item.title;
  // 接了摘要模型就展示中文摘要，否则退回信源原文摘要，保证卡片不只有一行标题
  const body = item.summaryZh || item.summary || '';
  // 中文摘要 + 英文原文都在时，把原文压成小字附在下面做对照；
  // 只对英文原文这么做——中文信源的原文本身就是中文，再挂一行没有意义
  const bodyEn = item.lang === 'en' && item.summaryZh && item.summary ? item.summary : '';
  const channel = sourceChannel(item);

  return (
    <a
      className="card"
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      style={
        {
          '--vendor-color': vendor.color,
          '--vendor-tint': vendor.tint,
        } as React.CSSProperties
      }
    >
      <div className="card-head">
        <span className="vendor-chip">
          <span className="vdot" />
          {vendor.name}
        </span>
        <span className="card-company">{vendor.company}</span>
        <span
          className="src-tag"
          data-channel={channel}
          title={
            channel === 'official'
              ? `官方来源（一手）· ${item.sourceName}`
              : `媒体报道（二手）· ${item.sourceName}`
          }
        >
          {sourceLabel(item)}
        </span>
        {modelTypesOf(item).map((t) => (
          <span className="type-tag" key={t} data-type={t} title={MODEL_TYPE_HINT[t]}>
            {MODEL_TYPE_LABEL[t]}
          </span>
        ))}
        <span className="card-time">{displayTime(item.publishedAt, nowIso)}</span>
      </div>

      <h3 className="card-title">
        {item.titleZh}
        <span className="arrow">↗</span>
      </h3>

      {body ? <p className="card-summary">{body}</p> : null}
      {bodyEn ? <p className="card-summary-en">{bodyEn}</p> : null}

      {item.metrics && item.metrics.length > 0 ? (
        <div className="card-metrics" aria-label="热度指标">
          {item.metrics.map((m, i) => (
            <span className="metric" key={`${m.label}-${i}`}>
              <span className="metric-name">{m.label}</span>
              <span className="metric-value">{m.value}</span>
            </span>
          ))}
        </div>
      ) : null}

      {showOriginalTitle ? <span className="card-original">原文：{item.title}</span> : null}
    </a>
  );
}

export default function NewsDashboard({ feed, health }: { feed: Feed; health: HealthReport }) {
  const [topicId, setTopicId] = useState<TopicId>('super-agent');
  const [vendorFilter, setVendorFilter] = useState<VendorFilter>('all');
  const [windowKey, setWindowKey] = useState<string>('24h');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [modelTypeFilter, setModelTypeFilter] = useState<ModelTypeFilter>('all');

  const nowMs = Date.parse(feed.now);
  const activeWindow = WINDOWS.find((w) => w.key === windowKey) ?? WINDOWS[0];
  const freshLimit = activeWindow.hours === 'all' ? -Infinity : nowMs - activeWindow.hours * HOUR;

  const topic = TOPICS.find((t) => t.id === topicId) ?? TOPICS[0];

  const inWindow = useMemo(
    () => feed.items.filter((item) => Date.parse(item.publishedAt) >= freshLimit),
    [feed.items, freshLimit],
  );

  const topicCounts = useMemo(() => {
    const counts = new Map<TopicId, number>();
    for (const item of inWindow) {
      counts.set(item.topicId, (counts.get(item.topicId) ?? 0) + 1);
    }
    return counts;
  }, [inWindow]);

  const scoped = useMemo(
    () => inWindow.filter((item) => item.topicId === topic.id),
    [inWindow, topic.id],
  );

  const vendorCounts = useMemo(() => {
    const counts = new Map<VendorId, number>();
    for (const item of scoped) {
      counts.set(item.vendorId, (counts.get(item.vendorId) ?? 0) + 1);
    }
    return counts;
  }, [scoped]);

  // 先按厂商收窄（不受来源筛选影响，否则筛完之后下拉里的选项会越来越少）
  const vendorScoped = useMemo(
    () => (vendorFilter === 'all' ? scoped : scoped.filter((i) => i.vendorId === vendorFilter)),
    [scoped, vendorFilter],
  );

  // 从当前范围里归纳出可选的来源：两个粗粒度渠道 + 每个具体来源各一条
  const sourceOptions = useMemo(() => {
    const byName = new Map<string, SourceOption>();
    let official = 0;
    let media = 0;
    for (const item of vendorScoped) {
      const channel = sourceChannel(item);
      if (channel === 'official') official++;
      else media++;
      const key = `name:${sourceLabel(item)}`;
      const cur = byName.get(key);
      if (cur) cur.count++;
      else byName.set(key, { key, label: sourceLabel(item), channel, count: 1 });
    }
    const names = [...byName.values()].sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh'),
    );
    return {
      total: vendorScoped.length,
      official,
      media,
      officialNames: names.filter((o) => o.channel === 'official'),
      mediaNames: names.filter((o) => o.channel === 'media'),
    };
  }, [vendorScoped]);

  // 换了厂商/主题之后原先选中的来源可能已经不成立，这时自动回落到「全部来源」：
  //   · 新范围里一条数据都没有 → 来源筛选已无意义，直接清掉
  //   · 有数据但没有任何一条来自该来源 → 保留筛选，让空态明确告诉用户「这个来源下没有内容」
  const effectiveSource = useMemo(() => {
    if (sourceFilter === 'all') return 'all';
    if (vendorScoped.length === 0) return 'all';
    const exists = vendorScoped.some((i) => matchesSource(i, sourceFilter));
    return exists ? sourceFilter : 'all';
  }, [sourceFilter, vendorScoped]);

  // 「模型类型」筛选只在「大模型更新」主题下出现（其余主题的信源不打这个标签）
  const showModelFilter = topic.id === 'llm-update';
  const modelTypeCounts = useMemo(() => {
    const counts: Record<ModelType, number> = { llm: 0, multimodal: 0, world: 0 };
    for (const item of vendorScoped) {
      for (const t of modelTypesOf(item)) counts[t]++;
    }
    return counts;
  }, [vendorScoped]);
  // 与来源同理：换厂商/主题后范围里没数据就回落「全部」；
  // 有数据但该类型 0 条时保留筛选——让空态明说「没有这个类型的」，而不是悄悄弹回
  const effectiveModelType = useMemo<ModelTypeFilter>(() => {
    if (!showModelFilter || modelTypeFilter === 'all') return 'all';
    if (vendorScoped.length === 0) return 'all';
    return modelTypeFilter;
  }, [showModelFilter, modelTypeFilter, vendorScoped]);
  // 「全部」按钮的真实计数 = 当前来源范围下的所有条目（含没打标签的）。
  // 不能用各类型计数之和——24 小时下若全是无标签媒体稿，会出现「全部 0 但列表有 14 条」的矛盾
  const modelAllCount = useMemo(
    () => vendorScoped.filter((i) => matchesSource(i, effectiveSource)).length,
    [vendorScoped, effectiveSource],
  );
  // 类型筛选生效时，把「因为没打标签而筛不到」的条数说出来，免得看起来像数据被吞了
  const untaggedCount = useMemo(() => {
    if (effectiveModelType === 'all') return 0;
    return vendorScoped.filter(
      (i) => matchesSource(i, effectiveSource) && modelTypesOf(i).length === 0,
    ).length;
  }, [effectiveModelType, effectiveSource, vendorScoped]);

  const visible = useMemo(
    () =>
      vendorScoped.filter(
        (i) => matchesSource(i, effectiveSource) && matchesModelType(i, effectiveModelType),
      ),
    [vendorScoped, effectiveSource, effectiveModelType],
  );

  const groups = useMemo(() => groupByDay(visible, feed.now), [visible, feed.now]);
  const coveredVendors = useMemo(() => new Set(visible.map((i) => i.vendorId)).size, [visible]);
  const activeVendor = vendorFilter === 'all' ? null : getVendor(vendorFilter);
  const activeSource = vendorFilter === 'all' ? null : VENDOR_SOURCES[vendorFilter];
  const coverage = useMemo(() => sourceCoverage(topic.vendors), [topic.vendors]);
  // 空态分两种：信源没接上（要去补抓取），还是接了但窗口内确实没更新
  const sourceMissing = Boolean(activeSource && activeSource.status !== 'active');
  // 当前选中的来源筛选项的可读名称（用于文案），未筛选时为 null
  const activeSourceLabel = useMemo(() => {
    if (effectiveSource === 'channel:official') return '官方来源';
    if (effectiveSource === 'channel:media') return '媒体报道';
    if (effectiveSource.startsWith('name:')) return effectiveSource.slice(5);
    return null;
  }, [effectiveSource]);
  const activeModelLabel = effectiveModelType === 'all' ? null : MODEL_TYPE_LABEL[effectiveModelType];
  // 当前范围没内容时，找出「最小的、有内容的」时间范围，给个一键放宽的入口
  const nextWindow = useMemo(() => {
    if (visible.length > 0) return null;
    for (const w of WINDOWS) {
      if (w.hours === 'all') continue;
      const limit = nowMs - w.hours * HOUR;
      const has = feed.items.some(
        (i) =>
          i.topicId === topic.id &&
          (vendorFilter === 'all' || i.vendorId === vendorFilter) &&
          matchesSource(i, effectiveSource) &&
          matchesModelType(i, effectiveModelType) &&
          Date.parse(i.publishedAt) >= limit,
      );
      if (has) return w;
    }
    return null;
  }, [visible.length, feed.items, topic.id, vendorFilter, effectiveSource, effectiveModelType, nowMs]);

  function selectTopic(id: TopicId) {
    setTopicId(id);
    setVendorFilter('all');
    setSourceFilter('all');
    setModelTypeFilter('all');
    // 切主题时带上该主题的默认窗口：大模型更新低频，默认 7 天（见 catalog.Topic.defaultWindow）
    const next = TOPICS.find((t) => t.id === id);
    if (next?.defaultWindow) setWindowKey(next.defaultWindow);
    else setWindowKey('24h');
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div>
            <h1 className="brand-title">AI 情报站</h1>
            <p className="brand-sub">每日自动搜罗国内外 AI 产品更新 · 按主题与厂商分层</p>
          </div>
        </div>

        <div className="topbar-meta">
          <Link className="meta-pill is-link" href="/trending">
            <span className="dot" />
            GitHub 热榜 ↗
          </Link>
          <Link className="meta-pill is-link" href="/reading">
            <span className="dot" />
            WaytoAGI 精选 ↗
          </Link>
          <span className="meta-pill">
            <span className="dot" />
            数据更新于 {feed.latestGeneratedAt ? formatDateTime(feed.latestGeneratedAt) : '暂无'}
          </span>
          <SourceHealthPill report={health} />
          {feed.isDemo ? <span className="meta-pill is-demo">示例数据</span> : null}
        </div>
      </header>

      <nav className="tabs" aria-label="筛选">
        <div className="tabs-row">
          <span className="tabs-hint">主题</span>
          <div className="tab-list" role="tablist" aria-label="主题">
            {TOPICS.map((t) => {
              const selected = t.id === topic.id;
              const count = topicCounts.get(t.id) ?? 0;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={selected}
                  aria-disabled={!t.available}
                  disabled={!t.available}
                  className={`tab${t.available ? '' : ' is-disabled'}`}
                  onClick={() => selectTopic(t.id)}
                  title={t.available ? t.description : `${t.description} · 筹备中`}
                >
                  {t.name}
                  {t.available && count > 0 ? <span className="count">{count}</span> : null}
                  {!t.available ? <span className="count">筹备中</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        {topic.available && topic.vendors.length > 0 ? (
          <div className="tabs-row is-vendor">
            <span className="tabs-hint">厂商</span>
            <div className="tab-list" role="tablist" aria-label="厂商">
              <button
                role="tab"
                aria-selected={vendorFilter === 'all'}
                className="tab tab-vendor"
                onClick={() => setVendorFilter('all')}
              >
                全部
                <span className="count">{scoped.length}</span>
              </button>
              {topic.vendors.map((id) => {
                const vendor = getVendor(id);
                const selected = vendorFilter === id;
                const count = vendorCounts.get(id) ?? 0;
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={selected}
                    className="tab tab-vendor"
                    onClick={() => setVendorFilter(id)}
                    title={VENDOR_SOURCES[id].caveat ?? `${vendor.name} · ${vendor.company}`}
                    style={{ '--vendor-color': vendor.color } as React.CSSProperties}
                  >
                    <span className="vdot" style={{ background: vendor.color }} />
                    {vendor.name}
                    {count > 0 ? (
                      <span className="count">{count}</span>
                    ) : VENDOR_SOURCES[id].status !== 'active' ? (
                      <span className="count is-muted" title={VENDOR_SOURCES[id].note}>
                        未接入
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </nav>

      {!topic.available ? (
        <section className="placeholder">
          <span className="badge">筹备中</span>
          <h2>{topic.name}</h2>
          <p>{topic.description}。这个主题还没有接入信源，先按「AI 工作台」跑通链路，后续再逐个补齐。</p>
        </section>
      ) : (
        <>
          <div className="toolbar">
            <div className="toolbar-stats">
              <strong>{visible.length}</strong> 条更新 · 覆盖 <strong>{coveredVendors}</strong> 家厂商
              {activeSourceLabel ? (
                <span className="stats-source">
                  <span className="sep">·</span>来源：{activeSourceLabel}
                  <button className="stats-clear" onClick={() => setSourceFilter('all')}>
                    清除
                  </button>
                </span>
              ) : null}
              {activeModelLabel ? (
                <span className="stats-source">
                  <span className="sep">·</span>类型：{activeModelLabel}
                  <button className="stats-clear" onClick={() => setModelTypeFilter('all')}>
                    清除
                  </button>
                </span>
              ) : null}
              {untaggedCount > 0 ? (
                <span className="stats-note">· 另有 {untaggedCount} 条未标类型，仅在「全部」下显示</span>
              ) : null}
              <span style={{ color: 'var(--text-3)' }}>
                {' '}
                · {windowLabel(activeWindow.hours)}（截至 {formatDateTime(feed.now)}）
              </span>
            </div>
            <div className="toolbar-controls">
              {sourceOptions.total > 0 ? (
                <label className="source-select">
                  <span className="source-select-label">来源</span>
                  <span className="source-select-field">
                    <select
                      value={effectiveSource}
                      onChange={(e) => setSourceFilter(e.target.value)}
                      aria-label="按来源筛选"
                    >
                      <option value="all">全部来源（{sourceOptions.total}）</option>
                      <optgroup label="按渠道">
                        <option value="channel:official">官方来源 · 一手（{sourceOptions.official}）</option>
                        <option value="channel:media">媒体报道 · 二手（{sourceOptions.media}）</option>
                      </optgroup>
                      {sourceOptions.officialNames.length > 0 ? (
                        <optgroup label="官方信源">
                          {sourceOptions.officialNames.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.label}（{o.count}）
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                      {sourceOptions.mediaNames.length > 0 ? (
                        <optgroup label="媒体信源">
                          {sourceOptions.mediaNames.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.label}（{o.count}）
                            </option>
                          ))}
                        </optgroup>
                      ) : null}
                    </select>
                    <span className="source-select-caret" aria-hidden="true">
                      ▾
                    </span>
                  </span>
                </label>
              ) : null}
              <div className="window-switch" role="group" aria-label="时间范围">
                {WINDOWS.map((w) => (
                  <button
                    key={w.key}
                    aria-pressed={w.key === activeWindow.key}
                    onClick={() => setWindowKey(w.key)}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
              {/* 排在最右、整个主题常驻：24 小时/3 天/7 天的产品形态保持一致，
                  不会因为某个窗口恰好没有带标签的条目就整块消失。
                  放在时间范围右边（而不是左边），出现与否都不推动时间按钮 */}
              {showModelFilter ? (
                <div className="model-filter">
                  <span className="model-filter-label">模型类型</span>
                  <div className="window-switch" role="group" aria-label="按模型类型筛选">
                    <button
                      aria-pressed={effectiveModelType === 'all'}
                      onClick={() => setModelTypeFilter('all')}
                    >
                      全部<span className="mf-count">{modelAllCount}</span>
                    </button>
                    {MODEL_TYPE_ORDER.map((mt) => (
                      <button
                        key={mt}
                        aria-pressed={effectiveModelType === mt}
                        title={MODEL_TYPE_HINT[mt]}
                        onClick={() => setModelTypeFilter(mt)}
                      >
                        {MODEL_TYPE_LABEL[mt]}
                        <span className="mf-count">{modelTypeCounts[mt]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {visible.length === 0 ? (
            <section className="empty">
              <div className="empty-mark">∅</div>
              {activeVendor && sourceMissing ? (
                <>
                  <h3>{activeVendor.name} 还没有接入信源</h3>
                  <p>
                    {activeSource?.note ?? '暂时找不到可稳定抓取的公开更新入口。'}
                    <br />
                    这不是「没有更新」，而是还抓不到——先按已有的厂商看，这一家后面再补。
                  </p>
                  {activeVendor.homepage ? (
                    <a
                      className="empty-link"
                      href={activeVendor.homepage}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      先去官网看看 ↗
                    </a>
                  ) : null}
                </>
              ) : (
                <>
                  <h3>{activeSourceLabel || activeModelLabel ? '当前筛选下没有内容' : '这个范围内没有更新'}</h3>
                  <p>
                    {activeVendor ? `${activeVendor.name} ` : ''}
                    在{windowLabel(activeWindow.hours)}内
                    {activeSourceLabel
                      ? `没有来自「${activeSourceLabel}」的`
                      : activeModelLabel
                        ? `没有「${activeModelLabel}」类型的`
                        : '没有新'}
                    动态
                    {nextWindow ? '，但更早的范围里有内容。' : '，换个时间范围或筛选条件试试。'}
                  </p>
                  <div className="empty-actions">
                    {activeSourceLabel ? (
                      <button className="empty-link" onClick={() => setSourceFilter('all')}>
                        看全部来源 →
                      </button>
                    ) : null}
                    {activeModelLabel ? (
                      <button className="empty-link" onClick={() => setModelTypeFilter('all')}>
                        看全部类型 →
                      </button>
                    ) : null}
                    {nextWindow ? (
                      <button className="empty-link" onClick={() => setWindowKey(nextWindow.key)}>
                        改看最近 {nextWindow.label} →
                      </button>
                    ) : null}
                  </div>
                </>
              )}
            </section>
          ) : (
            groups.map((group) => (
              <section className="day-group" key={group.key}>
                <div className="day-head">
                  <span className="day-label">{group.label}</span>
                  <span className="day-date">{group.dateText}</span>
                  <span className="day-line" />
                  <span className="day-date">{group.items.length} 条</span>
                </div>
                <div className="feed">
                  {group.items.map((item) => (
                    <NewsCard key={item.id} item={item} nowIso={feed.now} />
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}

      <footer className="footer">
        <span>
          抓取窗口：北京时间每日 06:00 / 12:00 / 18:00 各跑一轮，每轮覆盖此前 24 小时 · 来源含官方博客
          / 更新日志 / 榜单数据，并辅以 IT之家产品标签页与科技媒体检索
        </span>
        <span>
          信源已接入 {coverage.active}/{coverage.total} 家 · AgentInfoCrawler · 共 {feed.snapshotCount} 个数据批次
        </span>
      </footer>
    </div>
  );
}
