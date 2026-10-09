# AgentInfoCrawler · AI 情报看板

每天定时搜罗过去 24 小时内国内外 AI 产品的更新，按「**主题 → 厂商**」两级 Tab 分层浏览，用于竞品调研。

- **第一版主题**：超级智能体
- **覆盖厂商**：ChatGPT（OpenAI）、Codex（OpenAI）、Claude（Anthropic）、Gemini（Google）、Perplexity、WorkBuddy（腾讯）、豆包（字节）、扣子 Coze（字节）、通义千问（阿里）、QoderWake（阿里）
- **部署目标**：Vercel

## 当前进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| M1 | 项目骨架（Next.js + TypeScript） | ✅ |
| M2 | 数据结构 + 两级 Tab 界面（示例数据） | ✅ |
| M3 | 抓取器：8 家信源适配、24h 过滤、去重、归类 | ⬜ |
| M4 | 摘要层：可插拔 LLM provider（默认关闭） | ⬜ |
| M5 | 自动化：GitHub Actions 每日定时抓取并提交 JSON | ⬜ |
| M6 | 部署到 Vercel | ⬜ |

> 界面目前使用 `data/snapshots/` 下的**示例数据**，页面上会显示「示例数据」角标。接入真实抓取后该角标自动消失。

## 本地运行

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # 生产构建
npm run typecheck
```

## 目录结构

```
app/
  layout.tsx          根布局
  page.tsx            首页（构建期读取数据，静态输出）
  globals.css         设计系统：浅色 + 紫色 + 轻玻璃拟态
components/
  NewsDashboard.tsx   两级 Tab + 时间范围筛选 + 资讯卡片流（客户端交互）
lib/
  types.ts            数据模型：NewsItem / Snapshot / Topic / Vendor
  catalog.ts          主题与厂商字典（新增厂商只改这里）
  format.ts           北京时间格式化与相对时间
  data.ts             读取并合并 data/snapshots 下的全部批次
data/
  snapshots/
    YYYY-MM-DD.json   每日抓取快照
```

## 数据模型

一个快照文件对应一天的抓取结果：

```jsonc
{
  "date": "2026-10-09",              // 数据覆盖日期（北京时间）
  "generatedAt": "2026-10-09T06:03:00+08:00",
  "source": "demo",                  // demo = 示例数据，live = 真实抓取
  "items": [
    {
      "id": "openai-20261009-gpt-5-7",   // 全局唯一，用于跨批次去重
      "topicId": "super-agent",
      "vendorId": "openai",
      "title": "原文标题",
      "titleZh": "中文标题",
      "summaryZh": "中文摘要（未接入摘要模型时为空）",
      "url": "https://...",
      "sourceName": "官方博客",
      "sourceType": "official-blog",     // official-blog | changelog | release-note | media
      "publishedAt": "2026-10-09T00:10:00+08:00",
      "lang": "en"
    }
  ]
}
```

`lib/data.ts` 会读取全部批次、按 `id` 去重（优先保留带摘要的版本），并按发布时间倒序输出。页面上的「现在」取最近一次快照的 `generatedAt`，因此「过去 24 小时」= **截至本次刷新前的 24 小时**。

## 新增一个厂商

1. 在 `lib/catalog.ts` 的 `VENDORS` 里加一条（id、显示名、公司、主题色、官网）。
2. 把 id 加进对应主题的 `vendors` 数组。
3. 页面会自动多出一个二级 Tab，无需改任何组件。

## 后续计划

- **M5 定时方案**：GitHub Actions 每日北京时间 06:00 触发抓取 → 结果写入 `data/snapshots/` → 提交回仓库 → Vercel 自动重新部署。
  选择 Actions 而非 Vercel Cron 的原因：Vercel Cron 仅支持 UTC、Hobby 版每日仅一次且触发精度为 ±59 分钟、失败不重试；Actions 定时精确、无执行时长限制且日志完整。
- **M4 摘要可插拔**：统一 `summarize()` 接口，通过环境变量 `LLM_PROVIDER`（`deepseek` / `qwen` / `openai` / `none`）切换；未配置 Key 时自动降级为 `none`（只聚合、不摘要），不阻塞链路。
