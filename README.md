# AgentInfoCrawler · AI 情报看板

每天定时搜罗过去 24 小时内国内外 AI 产品的更新，按「**主题 → 厂商**」两级 Tab 分层浏览，用于竞品调研。

- **第一版主题**：超级智能体
- **覆盖厂商**：ChatGPT（OpenAI）、Codex（OpenAI）、Claude（Anthropic）、Gemini（Google）、Perplexity、WorkBuddy（腾讯）、豆包（字节）、扣子 Coze（字节）、通义千问（阿里）、QoderWake（阿里）、妙想 Work（东方财富）、MiMo 桌面端（小米）
- **部署目标**：Vercel

## 当前进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| M1 | 项目骨架（Next.js + TypeScript） | ✅ |
| M2 | 数据结构 + 两级 Tab 界面 | ✅ |
| M3 | 抓取器：12 家信源适配、窗口过滤、去重、厂商归类 | ✅ |
| M4 | 摘要层：可插拔 LLM provider（默认关闭） | ✅ |
| M5 | 自动化：GitHub Actions 每日定时抓取并提交 JSON | ✅ |
| M6 | 部署到 Vercel | ⬜ |

## 架构：谁负责什么

```
GitHub Actions（每天北京时间 06:00）
   └─ npm run crawl
        ├─ 并发抓取 12 个信源（RSS / 网页定点）
        ├─ 按窗口过滤 → 去重 → 归类到厂商
        ├─ （可选）调 LLM 生成中文标题与摘要
        └─ 写入 data/snapshots/YYYY-MM-DD.json  → 提交回仓库
                                                    │
                              Vercel 检测到提交，自动重新部署
                                                    │
                                         页面是构建期静态生成
```

**为什么定时不用 Vercel Cron**：Hobby 版一天只能触发一次、精度是 ±59 分钟（说好 9 点可能 9:59 才跑完，正好踩线）、且只认 UTC；再加上「抓 12 个源 + 可能调 LLM」很容易撞上函数执行时限。GitHub Actions 精确到分钟、单次最长 6 小时、日志完整、同样免费。

**代价**：数据更新后必须触发一次重新部署页面才会变。现在是 git 提交自动触发，所以是通的。

## 本地运行

```bash
npm install
npm run dev                    # http://localhost:3000
npm run build                  # 生产构建
npm run typecheck              # 类型检查
```

### 抓取

```bash
npm run crawl                        # 抓过去 24 小时（线上每天跑的就是这条）
npm run crawl -- --hours=168         # 首次回填过去 7 天
npm run crawl -- --hours=720         # 回填过去 30 天
npm run crawl -- --dry-run           # 只打印结果，不写文件
npm run crawl -- --only=openai,google  # 只跑指定厂商，调试用
npm run crawl -- --no-summarize      # 显式关闭 AI 摘要
```

抓完会打印每个信源的「窗口内 N 条 / 抓到 M 条」，以及未接入信源的原因。

### 目录结构

```
app/
  layout.tsx          根布局
  page.tsx            首页（构建期读取数据，静态输出）
  globals.css         设计系统：浅色 + 紫色 + 轻玻璃拟态
  icon.svg            站点图标（Next 文件约定，自动注入 <link rel="icon">）
components/
  NewsDashboard.tsx   两级 Tab + 时间范围筛选 + 资讯卡片流（客户端交互）
  BrandMark.tsx       左上角品牌标记
lib/
  types.ts            数据模型：NewsItem / Snapshot / Topic / Vendor
  catalog.ts          主题与厂商字典（新增厂商只改这里）
  source-status.ts    各厂商信源接入状态（前端与抓取脚本共用）
  format.ts           北京时间格式化与相对时间
  data.ts             读取并合并 data/snapshots 下的全部批次
scripts/
  crawl.ts            抓取入口
  lib/http.ts         带 UA / 超时 / 重试的 fetch
  lib/dates.ts        日期解析与北京时间换算
  lib/summarize.ts    可插拔 AI 摘要层
  lib/snapshot.ts     快照读写与 id 生成
  sources/registry.ts 12 家厂商的抓取实现
  sources/rss.ts      RSS / Atom 解析
data/
  snapshots/
    YYYY-MM-DD.json   每日抓取快照（提交进仓库，即历史存档）
```

## 信源覆盖情况

| 厂商 | 信源 | 抓取方式 | 状态 |
| --- | --- | --- | --- |
| ChatGPT | `openai.com/news/rss.xml` | RSS，只留 `category=Product` | ✅ |
| Codex | 同 OpenAI feed | RSS，按标题关键词分流 | ✅ |
| Claude | `anthropic.com/news` | 卡片列表（无官方 RSS） | ✅ |
| Gemini | Google AI 博客 + DeepMind 博客 | 两个 RSS 合并 | ✅ |
| WorkBuddy | `workbuddy.cn/docs/workbuddy/Changelog` | 标题即日期，切段 | ✅ |
| 扣子 Coze | `docs.coze.cn/recent-updates` | 月份(h2) + 条目(h3) 切段 | ✅ |
| 通义千问 | `help.aliyun.com/.../newly-released-models` | 表格逐行 | ✅ |
| QoderWake | `qoder.com/blog` | 列表取链接 + 详情页 meta 取日期 | ✅ |
| MiMo 桌面端 | `mimo.mi.com/.../updates/feature/desktop` | 标题即日期，切段 | ✅ |
| Perplexity | — | 站点对非浏览器请求返回 403 | ⛔ 未接入 |
| 豆包 | — | 火山引擎公告页是客户端渲染 | ⛔ 未接入 |
| 妙想 Work | — | 官网是纯前端 SPA，无公开更新日志 | ⛔ 未接入 |

未接入的 3 家在页面上会明确标「未接入」，点进去的提示也和「真的没有更新」区分开——不会让看板显得像坏了。

### 踩过的坑（改抓取时容易再踩）

- **OpenAI 的 feed 七成是客户案例**。`openai.com/news/rss.xml` 里混着「XX 公司用 ChatGPT 做了什么」、政策、安全、研究文章。实测只有 `category=Product` 是真正的产品公告，其余（含无分类的客户案例）一律丢掉。`description` 里带客户名的条目基本都是这类。
- **Qoder 的 sitemap 不能当发布时间用**。`qoder.com/sitemap.xml` 的 303 个 URL 共用同一个 `lastmod`（站点构建时间），拿它当发布时间会让一天凭空冒出 65 条"更新"。只有详情页的 `<meta property="article:published_time">` 是真的。
- **同一页面上的多条记录，URL 必须带上各自的标识**。去重用的是「URL 哈希」，通义千问的模型表格里如果所有行都用页面 URL，540 行会塌缩成 1 条。现在每行带 `#模型ID`。
- **窗口过滤要有兜底**。各 collector 自己会尽量过滤，但不能指望它们都对——汇总环节统一再过滤一次，否则报告说"窗口内 2 条"、实际收进 77 条。
- **Anthropic 的 Newsroom 头条用 `<h2>`、侧栏用 `<h4>`**，只匹配 `h2` 会漏掉大部分条目。
- **`next build` 在沙箱里会失败**（Turbopack 缓存重命名被拒，`Operation not permitted`），本地构建要走非沙箱；Vercel 上不会出现。
- **要试无头截图就用 `--headless`（老版）**，`--headless=new` 在本机会卡住。

## 数据模型

一个快照文件对应一天的抓取结果：

```jsonc
{
  "date": "2026-10-09",              // 数据覆盖日期（北京时间）
  "generatedAt": "2026-10-09T06:03:00.000Z",
  "source": "live",                  // demo = 示例数据，live = 真实抓取
  "items": [
    {
      "id": "openai-3f9a2c1b8d47",   // 由 URL 哈希得到，跨批次去重用
      "topicId": "super-agent",
      "vendorId": "openai",
      "title": "原文标题",
      "titleZh": "中文标题（未接入摘要模型时 = title）",
      "summary": "信源自带的原文摘要",
      "summaryZh": "中文摘要（未接入摘要模型时为空）",
      "url": "https://...",
      "sourceName": "官方博客",
      "sourceType": "official-blog", // official-blog | changelog | release-note | media
      "publishedAt": "2026-10-09T00:10:00+08:00",
      "lang": "en"
    }
  ]
}
```

`lib/data.ts` 读取全部批次、按 `id` 去重（优先保留带摘要的版本），按发布时间倒序输出。页面上的「现在」取最近一次快照的 `generatedAt`，所以「过去 24 小时」= **截至本次抓取前的 24 小时**，和定时任务的语义严格对齐。

卡片正文的取值顺序：`summaryZh` → `summary` → 不显示。所以**没配摘要模型时卡片也不会只剩一行标题**，会展示信源原文。

## AI 摘要（可选）

见 `.env.example`。改一行环境变量即可切换供应商，爬虫和页面都不用动：

```
LLM_PROVIDER=none        # 默认，只聚合不摘要
LLM_PROVIDER=deepseek    # 需要 DEEPSEEK_API_KEY
LLM_PROVIDER=qwen        # 需要 DASHSCOPE_API_KEY
LLM_PROVIDER=openai      # 需要 OPENAI_API_KEY
```

三家都走 OpenAI 兼容的 `/chat/completions`，共用一套调用代码。**没配 Key 时自动降级为 `none`，不会报错也不会阻塞抓取**。摘要结果写进当天快照和原文一起存档，所以以后换模型只影响新抓的资讯，历史记录不会"变脸"。

在 GitHub Actions 里开启：仓库 Settings → Secrets and variables → Actions，加变量 `LLM_PROVIDER` 和对应的 `*_API_KEY`。

## 新增一个厂商

1. `lib/catalog.ts` 的 `VENDORS` 里加一条（id、显示名、公司、主题色、官网）。
2. 把 id 加进对应主题的 `vendors` 数组。
3. `lib/source-status.ts` 里声明信源状态（`active` / `blocked` / `missing`）。
4. 若为 `active`，在 `scripts/sources/registry.ts` 里加一条 `SourceDef` 实现 `collect()`。

前两步做完页面就会出现新 Tab；信源没接上时页面会标「未接入」而不是假装没有更新。

## 部署

### Vercel

导入仓库即可，Vercel 会自动识别 Next.js，**不需要任何配置，也不需要配环境变量**（页面不依赖 LLM）。

### GitHub Actions

工作流在 `.github/workflows/daily-crawl.yml`，每天 UTC 22:00（北京时间 06:00）跑。

⚠️ **首次启用必须先改权限**：仓库 Settings → Actions → General → Workflow permissions 改成 **Read and write**。默认是只读的，Action 跑完没权限把快照提交回仓库，日志里会报 403。

支持手动触发：Actions → Daily Crawl → Run workflow，可填 `hours` 参数回填历史数据。

## 后续计划

- **M6**：部署到 Vercel 并验证自动重新部署链路。
- 补齐 3 家未接入的信源（Perplexity / 豆包 / 妙想 Work）——它们要么反爬、要么是纯前端 SPA，需要专门的抓取方案（如外部渲染服务）。
- 新增主题 Tab：AI 漫剧、大模型更新、AI 编程（目前是「筹备中」占位，不可点击）。
- 考虑加入中文科技媒体的 RSS（机器之心、量子位）作为广度补充。
