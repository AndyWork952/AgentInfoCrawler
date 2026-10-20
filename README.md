# AgentInfoCrawler · AI 情报站

每天定时搜罗过去 24 小时内国内外 AI 产品的更新，按「**主题 → 厂商**」两级 Tab 分层浏览，用于竞品调研。

- **五个主题**（主题行按此顺序）：
  - **超级智能体** —— 各家 Agent 型产品（ChatGPT / Claude / Gemini / Meta Muse / WorkBuddy / 豆包 / 扣子 Coze / 通义千问 / QoderWake / 妙想 Work / MiMo 桌面端 / 千问办公 / 库库AI…）的功能更新与生态动作
  - **新品雷达** —— Product Hunt 当日榜上的 AI 新产品，带名次与票数，用来发现还没进视野的新玩家
  - **大模型更新** —— 国内外基础大模型的发版与迭代（含 Meta Muse Spark / World Labs 等），可按「大语言模型 / 多模态 / 世界模型」筛选
  - **AI 编程** —— AI 编程助手与代码 Agent（Cursor / Trae / Codex / Claude Code / GitHub Copilot / VS Code / Replit…）的产品进展
  - **AI 漫剧** —— 漫剧 / 短剧赛道的平台榜单、爆款剧集与行业动向（含红果 / 抖音 / 快手的站内热度）。排在最后：它是「内容赛道」的情报，与前面四个「工具 / 模型」主题不是同一类视角
- **覆盖厂商**：共 33 家（详见「信源覆盖情况」）
- **独立页**：
  - `/reading`「**WaytoAGI 精选**」——收录 WaytoAGI（通往 AGI 之路）每日「知识库精选」的文章清单，一天一期
  - `/trending`「**GitHub 热榜**」——近期 star 涨得最快的开源项目，日榜 / 周榜切换，按增量排名，一天一期
  - 两个模块都**既不是厂商也不是产品**，所以单独成页，不参与厂商 Tab 与「来源」筛选
- **部署目标**：Vercel

## 当前进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| M1 | 项目骨架（Next.js + TypeScript） | ✅ |
| M2 | 数据结构 + 两级 Tab 界面 | ✅ |
| M3 | 抓取器：信源适配、窗口过滤、去重、厂商归类 | ✅ |
| M4 | 摘要层：可插拔 LLM provider（默认关闭） | ✅ |
| M5 | 自动化：GitHub Actions 每日定时抓取并提交 JSON | ✅ |
| M6 | 部署到 Vercel | ✅ |
| M7 | 新增「AI 漫剧 / 大模型更新 / AI 编程」三个主题 + 模型类型筛选 + 榜单热度指标 | ✅ |
| M8 | 新增 Meta Muse（超级智能体）与 Meta Muse Spark（大模型更新）两个厂商 | ✅ |
| M9 | 补充媒体源（开源中国 / Readhub / TechRadar）+ 两个「发现型」信源（新品雷达 / 开源风向） | ✅ |
| M10 | 接入 36氪热榜（官方网关 POST 接口）；为海外厂商补「只扫 36氪」规则；修复并发下媒体源被重复请求 | ✅ |
| M11 | 新增千问办公（超级智能体）：官方更新日志 + IT之家标签页 + 媒体关键词；通义千问排除千问办公避免重复归类 | ✅ |
| M12 | 新增独立页「WaytoAGI 精选」(`/reading`)：WaytoAGI 每日精选，一天一期 + 文章清单；独立数据线 `data/reading/`，不接入厂商 Tab | ✅ |
| M13 | 新增独立页「GitHub 热榜」(`/trending`)：日榜 + 周榜全榜，按 star 增量排名；独立数据线 `data/trending/`。原「开源风向」（AI 编程下的发现型条目）迁出并停用，避免同源数据两处展示 | ✅ |
| M14 | 中文对照层：`scripts/lib/i18n.ts` 逐句直译 + `data/i18n/zh.json` 词库，热榜卡片「中文为主 + 英文小字」；定时任务加 12:00 补抓一轮，修掉源站上午补发导致线上晚一天 | 🟡 代码就绪，待配 `LLM_PROVIDER` 后生效 |
| M15 | 热榜滚动与搜索：新项目口径改**只展示最新一期**（快照语义，修掉同项目连续多天重复铺开的问题）；日榜/周榜滚到底自动分批加载；筛选栏加搜索框（项目名/作者/描述实时过滤） | ✅ |
| M16 | 新品雷达重构：源从 Atom feed 换成 **Product Hunt 日榜**（markdown 直出），拿到官方名次 + 社区票数，卡片显示「日榜第 N · 票数 XXX」；从「超级智能体」移出、成为**独立主题**（旧形态一天 20 多条新品占全站 46%，把真实厂商动态压住）；日榜被 Cloudflare 拦时自动回退 Atom feed | ✅ |
| M15 | 「GitHub 热榜」加第三口径**新项目**：Search API 取建仓 ≤30 天的高星新仓，按日均星排序；同组织折叠 + 「同组织 N 仓」标签。补上官方日榜「只收单日爆发前 13」漏掉的持续高增速项目 | ✅ |
| M17 | 主题行重排：**AI 漫剧移到最后一格**（内容赛道与工具 / 模型主题分开，不打断浏览路径）；超级智能体新增 **库库AI**（百度文库 / 网盘，原 GenFlow）——官网无更新日志，改用「首页 `app-version` 版本号变化」当发版信号 + 媒体关键词补充 | ✅ |

## 架构：谁负责什么

```
GitHub Actions（每天北京时间 06:00 / 12:00 / 18:00 三轮）
   └─ npm run crawl
        ├─ 并发抓取全部信源（一手官方 + 补充媒体，媒体源进程内缓存只抓一次）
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

### 前端交互回归

改动筛选 / Tab / 卡片这类交互之后，跑一遍 e2e（会拉起真实 Chrome，逐项验证「来源」下拉、
渠道筛选、一键清除、切厂商回落）：

```bash
npm start &                    # 先把生产包跑起来
node scripts/e2e-ui.mjs        # 全绿会打印「全部通过 ✅」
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

> `crawl` / `crawl:dry` 会自动读取项目根目录的 `.env`（不存在也不报错）。想让本地也出中文摘要，照着 `.env.example` 建一个 `.env` 填 Key 即可。

### 目录结构

```
app/
  layout.tsx          根布局
  page.tsx            首页（构建期读取数据，静态输出）
  reading/page.tsx    「WaytoAGI 精选」独立页（构建期读取数据，静态输出）
  trending/page.tsx   「GitHub 热榜」独立页（构建期读取数据，静态输出）
  globals.css         设计系统：浅色 + 紫色 + 轻玻璃拟态
  icon.svg            站点图标（Next 文件约定，自动注入 <link rel="icon">）
components/
  NewsDashboard.tsx   两级 Tab + 时间范围筛选 + 资讯卡片流（客户端交互）
  ReadingView.tsx     「WaytoAGI 精选」独立页视图（一天一期 + 文章清单）
  TrendingView.tsx    「GitHub 热榜」独立页视图（日/周榜 + 按天分期的排名列表）
  BrandMark.tsx       左上角品牌标记
lib/
  types.ts            数据模型：NewsItem / Snapshot / Topic / Vendor / ReadingEntry / TrendingRepo
  catalog.ts          主题与厂商字典（新增厂商只改这里）
  source-status.ts    各厂商信源接入状态（前端与抓取脚本共用）
  format.ts           北京时间格式化与相对时间
  data.ts             读取并合并 data/snapshots 下的全部批次
  reading.ts          读取并合并 data/reading 下的全部批次（独立于厂商快照）
  trending.ts         读取并合并 data/trending 下的全部批次，并算「连续在榜天数」
scripts/
  crawl.ts            抓取入口（厂商快照 + 「AI 圈在读」+「GitHub 热榜」）
  e2e-ui.mjs          前端交互回归（真实 Chrome + CDP，跑「来源」下拉筛选全流程）
  lib/http.ts         带 UA / 超时 / 重试的 fetch
  lib/dates.ts        日期解析与北京时间换算
  lib/summarize.ts    可插拔 AI 摘要层
  lib/snapshot.ts     厂商快照读写与 id 生成
  lib/reading-store.ts 「AI 圈在读」快照读写（data/reading/）
  lib/trending-store.ts 「GitHub 热榜」快照读写（data/trending/）
  sources/registry.ts 全部信源注册表（一手官方 + 补充媒体）
  sources/rss.ts      RSS / Atom 解析
  sources/media.ts    科技媒体关键词聚合（国内 12 家 + 海外 4 家）
  sources/ithome-tag.ts  IT之家产品标签页（豆包 / ChatGPT / Anthropic / Meta Muse / 千问办公）
  sources/caifuhao.ts 东方财富财富号「妙想」官方号接口
  sources/kuku.ts     库库AI：官网首页 app-version / build-time（无更新日志时的替代信号）
  sources/dataeye.ts  AI 漫剧：DataEye 短剧观察（澎湃号）榜单与行业观察
  sources/models.ts   大模型更新：DeepSeek / Kimi / 智谱 / MiniMax / 混元 / 文心 / World Labs / 海外三家
  sources/meta.ts     Meta Muse / Muse Spark（Newsroom RSS + 站点地图回填）
  sources/coding.ts   AI 编程：Cursor / Trae / Claude Code / Copilot / VS Code / Replit / Codex
  sources/reading.ts  「AI 圈在读」：WaytoAGI 每日「知识库精选」（独立数据线）
  sources/trending.ts 「GitHub 热榜」：Trending 日榜 + 周榜（独立数据线）
data/
  snapshots/
    YYYY-MM-DD.json   每日抓取快照（提交进仓库，即历史存档）
  reading/
    YYYY-MM-DD.json   「AI 圈在读」快照（独立于厂商快照，同样提交进仓库）
  trending/
    YYYY-MM-DD.json   「GitHub 热榜」快照（日榜 daily / 周榜 weekly 两段）
```

## 信源覆盖情况

| 厂商 | 信源 | 抓取方式 | 状态 |
| --- | --- | --- | --- |
| ChatGPT | `openai.com/news/rss.xml` | RSS，只留 `category=Product` | ✅ |
| Codex | 同 OpenAI feed | RSS，按标题关键词分流 | ✅ |
| Claude | `anthropic.com/news` | 卡片列表（无官方 RSS） | ✅ |
| Gemini | Google AI 博客 + DeepMind 博客 | 两个 RSS 合并 | ✅ |
| Meta Muse | `about.fb.com/news/*/feed/` + `ithome.com/tag/muse/` | Meta Newsroom 官方 RSS 按 `Muse` 关键词识别；媒体侧另有 IT之家「Muse」标签页与英文媒体关键词聚合 | ✅ |
| WorkBuddy | `workbuddy.cn/docs/workbuddy/Changelog` | 标题即日期，切段 | ✅ |
| 扣子 Coze | `docs.coze.cn/recent-updates` | 月份(h2) + 条目(h3) 切段 | ✅ |
| 通义千问 | `help.aliyun.com/.../newly-released-models` | 表格逐行 | ✅ |
| QoderWake | `qoder.com/blog` | 列表取链接 + 详情页 meta 取日期 | ✅ |
| MiMo 桌面端 | `mimo.mi.com/.../updates/feature/desktop` | 标题即日期，切段 | ✅ |
| 豆包 | `ithome.com/tag/doubao/` + 科技媒体关键词检索 | 标签页列表（`data-ot` 精确时间）+ 多家媒体 RSS 关键词过滤 | ✅ |
| 妙想 Work | 东方财富财富号「妙想」官方号 | 调用公开的作者文章接口 `gbapi/AuthorCFHList`，按标题过滤出产品类 | ✅ |
| 千问办公 | `docs.qwenwork.cn/release-notes/desktop` + `ithome.com/tag/qianwenbangong/` | 更新日志 `.update-container[id]` 逐期解析（`id` 取日期，`update-description` 取版本号，`update-content` 取变更明细）+ 标签页列表；媒体侧另有关键词检索 | ✅ |
| 库库AI | `kukuai.cn/`（首页 meta） | 官网是纯前端 SPA、没有更新日志，取 `<meta name="app-version">` + `<meta name="build-time">`，**版本号变化即一条发版记录**（build-time 每次都变，拿它当判据会天天噪音）；媒体侧关键词检索作补充，命中稀疏 | ✅ |

超级智能体下 14 家厂商全部接入。普通厂商挂两类信源，页面上的「来源」下拉可以把它们分开看：

- **一手官方**（官方博客 / 更新日志 / 模型公告 / 官方发布）：时效最快，但只反映厂商自己愿意说的。
- **补充媒体**（IT之家产品标签页 + 科技媒体关键词检索）：二手、时效略滞后，但覆盖面广——
  厂商没写进更新日志的媒体报道、第三方生态动作都能捞到。

### 独立页：WaytoAGI 精选（`/reading`）

WaytoAGI（通往 AGI 之路）是中文 AI 圈的知识库与共学社区，它的「知识库精选」每天把当天值得读的文章（论文、教程、复盘、产品动态）打包成一份清单。**它不是厂商、也不是产品**，硬塞进「主题 → 厂商」会破坏 Tab 模型，所以单开一个独立页。

| 项目 | 说明 |
| --- | --- |
| 信源 | **只认主列表** `waytoagi.com/zh/blog`（服务端直出，一页约 32 期，够覆盖一个月）。站点自己的索引列什么我们就收什么，它不列的期（含打不开的）也不收 |
| 抓取方式 | 解析每张卡片的日期（`/blog/news-YYYYMMDD`）+ 卡面里的文章标题清单（`《…》`）；链接直接用卡片自身的 `href`，不自行拼装 |
| 数据 | 独立快照 `data/reading/YYYY-MM-DD.json`，与厂商快照 `data/snapshots/` 互不干扰 |
| 条目粒度 | 一天一期（条内是当天的一批标题），不拆成多条卡片 |
| 窗口策略 | 固定回看 30 天（精选按天打包、发布时刻不定），靠 id 跨批次去重；宽窗口既便于一次补齐历史，也让 CI 断几周不至于永久漏期 |
| 与其他模块的边界 | 不进任何主题 / 厂商 Tab，不参与「来源」下拉，首页只放一个顶栏入口 |

> 之所以记成「一天一期」而不是「一条资讯」：它的每条内容是**当天的精选书单**，本身是二次加工（聚合别人的文章），与一手厂商更新不是一回事，混在一起会把两种语义搅乱。

> **为什么不去并采首页**：首页的「知识库精选」模块曾挂着一张 2026-10-12 的卡（标题、5 篇清单、配图俱全，`href` 指向 `/zh/blog/news-20261012`），但那期详情页实测 **HTTP 404**——同期的 10-09 / 10 / 11 / 13 / 14 全部 200 且有正文；而且**主列表本身就跳过了 10-12**（…10-14 → 10-13 → 10-11 → 10-10…）。可见那是源站一张没走完发布流程的坏卡，主列表才是它自己的权威索引。早期版本曾把首页当作「补漏源」，结果只补进来这一张点了打不开的卡，现已回退为**单信源**；也刻意不加逐条可达性探测——省掉每天几十次多余请求，也不必去猜源站的发布状态。

### 独立页：GitHub 热榜（`/trending`）

回答的是「**最近哪些开源项目在猛涨**」——抖音/推特上被博主安利的那类提效工具，大多先在这里冒头。它和「厂商更新」是两种东西：没有发布时间、不属于任何厂商、排序维度是 star 增量而非时间，所以独立成页。

| 项目 | 说明 |
| --- | --- |
| 信源 | `github.com/trending?since=daily`（日榜）与 `?since=weekly`（周榜），服务端直出、无需鉴权 |
| 抓取方式 | 解析 `article.Box-row`：仓库名、描述、语言、**star 增量**（`N stars today` / `this week`）、总 star、fork；取不到增量的条目直接跳过（不写 0 误导） |
| 数据 | 独立快照 `data/trending/YYYY-MM-DD.json`，`{ daily, weekly }` 两段 |
| 条目粒度 | 一天一期，期内按增量降序排名；页面按天往回翻 |
| 口径 | **不过滤 AI**，卡面用「AI / 通用工具」标签区分并可筛选——榜单本身 AI 浓度已经很高（实测日榜 9/13、周榜 6/10），但「filee 这类通用提效工具」也不该被漏掉 |
| 在榜统计 | 跨批次比对算出「新上榜」「连续在榜 N 天」；连续只在**日期真的连续**时累加，中间断一天就重新计数，避免把「隔了三周又上榜」标成连续 |
| 新项目口径 | 官方榜是「今天涨得最多的 13 个」，**持续高增速**的项目会漏——实测 `KnifeLemon/Filee` 建仓 19 天 4361 星、日均 226 星，日榜一次都没进。所以另开一路：GitHub Search API 取「建仓 ≤30 天且 ≥300 星」＋「建仓 ≤7 天且 ≥100 星」，合并后按**日均星**（总星 ÷ 建仓天数）取前 60 |
| 同组织折叠 | 同一 owner 单期最多占 3 个位次（实测 `storytold` 一家 30 天建了 14 个高星仓，不折叠会把前 18 占掉 8 个）；≥3 仓的组织同时打「同组织 N 仓」标签——**只标注、不删数据**，是不是刷的由人判断 |
| 中文描述 | 可选。配了摘要模型后，抓取时把英文描述**逐句直译**进 `descriptionZh`，页面按「中文为主 + 英文小字」对照展示；译法缓存在 `data/i18n/zh.json`，同一个仓库只翻一次。没配就只显示英文原文，不占位、不机翻 |
| 滚动与搜索 | 页面**不做页码**：日榜/周榜先铺 3 天，滚到底自动接下一批（提前 600px 预加载）；「新项目」是当前快照、只展示最新一期（否则同一项目会连续多天重复出现）；筛选栏有搜索框，按项目名 / 作者 / 中英文描述实时过滤，搜索时直接铺全部命中结果 |
| 与其他模块的边界 | 不进任何主题 / 厂商 Tab，不参与「来源」下拉，首页只放一个顶栏入口 |

> **为什么没有「star 增长曲线」**：GitHub 官方只给「今日 / 本周涨了多少」这一个数字，不提供历史序列。想要曲线必须自建台账（每天记总 star、自己算差值），要攒几天才有东西看——先按官方口径上线，后续再考虑。

> **和旧「开源风向」的关系**：原来「AI 编程」下有个 `github-trending` 条目，只收 AI 关键词命中的项目、每天 5~22 条、混在时间流里。新模块是它的超集（同源数据、全榜、带排名与历史），所以旧入口已停用——数据层会把「未登记在任何主题下的厂商」条目过滤掉，历史快照里的旧数据不会再出现在主页。

> **本地跑抓取的注意点**：`github.com` 在部分网络下直连不通，而 Node 的 `fetch` 不读 macOS 系统代理。采集器检测到 `HTTPS_PROXY` 时会改用 `curl -x` 走代理；CI（海外 runner）不设该变量，直接 `fetch`。本地命令：`HTTPS_PROXY=http://127.0.0.1:10808 npm run crawl`。

### M7 新增的三个主题

**AI 漫剧**（平台榜单 / 爆款剧集 / 行业动向）

| 厂商 | 信源 | 抓取方式 |
| --- | --- | --- |
| 红果短剧 / 抖音短剧 / 快手短剧 / 行业情报 | DataEye 短剧观察（澎湃号） | 两跳：移动端作者页拿 `route` cookie → `POST` 列表接口（`contStartTime` 游标翻页）→ 进详情页解析 `__NEXT_DATA__` 正文；再用固定句式抽出「《剧名》… 热度达 N」的热度指标 |

> 红果 / 抖音 / 快手的漫剧榜单都没有公开接口；红果网页版是第三方聚合站，详情页的点赞 / 收藏 / 热度全是 0。DataEye 是行业数据机构，其日榜与行业观察里带真实的站内热度与播放增量，是目前唯一能稳定拿到的热度来源。条目按正文提到的平台归到红果 / 抖音 / 快手，都不沾的归「行业情报」。

**大模型更新**（可按 大语言模型 / 多模态 / 世界模型 筛选）

| 厂商 | 一手信源 | 抓取方式 |
| --- | --- | --- |
| DeepSeek | `api-docs.deepseek.com/zh-cn/updates` | `h2` 记日期 + `h3` 条目标题切段 |
| Kimi | `kimi.com/blog/` | 列表取链接 + 详情页取日期 |
| 智谱 GLM | `docs.bigmodel.cn/cn/update/new-releases` | `div.update[id=日期]` + `update-description` 取标题 |
| MiniMax | `minimax.cn/blog` | 卡片自带 `h3` 标题与日期（官网 `/news` 是客户端渲染，抓不到） |
| 腾讯混元 | 科技媒体关键词聚合 | 官方产品动态文档与 IT之家「混元」标签页均已失效，改按产品名「混元 / Hunyuan」检索科技媒体 |
| 文心 ERNIE | `ernie.baidu.com/blog/index.xml` | Hugo 标准 RSS |
| World Labs | `worldlabs.ai/blog` | 列表 + 详情页取日期（多数文章不公开日期，条目偏少） |
| Muse Spark | `about.fb.com/news/*/feed/` + `about.fb.com/sitemap.xml` | Newsroom 官方 RSS 按「Muse Spark」识别；RSS 只留最近 10 条，故另用站点地图按 URL slug 回填历史文章，发布时间取详情页 `article:published_time` |
| ChatGPT / Claude / Gemini | 同「超级智能体」的官方 feed | 换挂到「模型公告」下，只留模型发版 |

> 每条会按标题 / 摘要关键词打一个「模型类型」标签（世界模型 > 多模态 > 大语言模型），页面据此做二级筛选。分类只做启发式，宁可少标不乱标。

**AI 编程**

| 厂商 | 一手信源 | 抓取方式 |
| --- | --- | --- |
| Cursor | `cursor.com/changelog` | 每条一个 `time[datetime]` + 标题链接 |
| Trae | `docs.trae.cn/ide/changelog` | `h2` 标题含「日期 + 类型」切段（主站 trae.ai 在部分网络下超时，走国内域名） |
| Claude Code | `raw.githubusercontent.com/.../CHANGELOG.md` | 解析 `## 版本` 段落（GitHub 不可达时静默跳过） |
| GitHub Copilot | `github.blog/changelog/label/copilot/` | `article` 里 `time[datetime]` + 标题 |
| VS Code | `code.visualstudio.com/updates` | 整页即当期，`h1` 版本号 + `p.release-metadata` 日期 |
| Replit | `docs.replit.com/updates` | 按日期分块切段 |
| Codex / 扣子 Coze / QoderWake | 复用「超级智能体」下同一信源 | 信源声明多个主题，同一条内容在两个主题各出一份 |

> 主题归属由**信源自己声明**（`SourceDef.topicId`，可为数组），不由厂商反推——Codex 同时出现在「超级智能体」和「AI 编程」，两条记录的 `id` 带主题后缀，互不覆盖。

一手信源如下（补充来源见下一节）：

| 厂商 | 一手信源 | 抓取方式 |
| --- | --- | --- |
| ChatGPT | `openai.com/news/rss.xml` | RSS，只留 `category=Product` |
| Codex | 同 OpenAI feed | RSS，按标题关键词分流 |
| Claude | `anthropic.com/news` | 卡片列表（无官方 RSS） |
| Gemini | Google AI 博客 + DeepMind 博客 | 两个 RSS 合并 |
| Meta Muse | Meta Newsroom 分类 feed | RSS，按标题/摘要里的 `Muse` 识别 |
| WorkBuddy | `workbuddy.cn/docs/workbuddy/Changelog` | 标题即日期，切段 |
| 扣子 Coze | `docs.coze.cn/recent-updates` | 月份(h2) + 条目(h3) 切段 |
| 通义千问 | `help.aliyun.com/.../newly-released-models` | 表格逐行 |
| QoderWake | `qoder.com/blog` | 列表取链接 + 详情页 meta 取日期 |
| MiMo 桌面端 | `mimo.mi.com/.../updates/feature/desktop` | 标题即日期，切段 |
| 豆包 | `ithome.com/tag/doubao/` | 标签页列表（`data-ot` 精确时间） |
| 妙想 Work | 东方财富财富号「妙想」官方号 | 公开作者文章接口 `gbapi/AuthorCFHList`，按标题过滤出产品类 |

### 补充来源（每家都挂）

| 类型 | 覆盖厂商 | 说明 |
| --- | --- | --- |
| IT之家产品标签页 | 豆包、ChatGPT、Anthropic、Meta Muse | `ithome.com/tag/<slug>/`，列表本身就是「该产品的新闻流」，每条都讲这个产品，自带精确到秒的北京时间。只有一页约 20 条，适合日更窗口 |
| 国内科技媒体聚合 | 豆包、WorkBuddy、扣子 Coze、通义千问、QoderWake、MiMo、腾讯混元、Muse Spark | 12 家媒体源（爱范儿/IT之家/量子位/雷峰网/钛媒体/极客公园/InfoQ/新浪科技/少数派/开源中国/Readhub/36氪）按产品关键词过滤 |
| 海外科技媒体聚合 | ChatGPT、Codex、Cursor、Claude、Gemini、Meta Muse | TechCrunch / The Verge / Ars Technica / Wired 的 AI 频道 RSS + TechRadar 综合源，补英文一手报道 |
| 36氪热榜（兜海外厂商） | ChatGPT、Codex、Claude、Gemini、Meta Muse | 中文媒体里海外厂商的 AI 报道密度最高，但海外厂商默认只扫英文源、会整片漏掉——用 `only: ['36氪']` 单独给它们接上 |

> Readhub 没有 RSS，走公开 JSON 接口 `api.readhub.cn/news`（见 `media.ts` 的 `kind: 'readhub'`）；它本身是科技资讯聚合器，返回的是综合资讯流、不是独立 AI 频道，仍靠关键词过滤。
> 36氪的官方 RSS 已全线撤下（`/feed`、`/rss` 等所有路径都返回同一个首页空壳），改走官方网关的 POST 接口 `gateway.36kr.com/api/mis/nav/home/nav/rank/hot` 取「24 小时热榜」（实测无需签名，见 `media.ts` 的 `kind: '36kr'`）。它同样是全站热点、非 AI 垂直，靠关键词过滤。
> 同一轮抓取里同一个媒体源只会请求一次：缓存的是**进行中的 Promise**——信源在 `crawl.ts` 里是 `Promise.all` 并发跑的，若只缓存结果，8 家厂商会同时各发一次请求，一个挂掉的源就被超时重试 8 遍。失败也一并缓存。

扣子 Coze 和妙想 Work 的媒体报道太少（实测 7 天 0 条），所以它们的补充来源挂了也基本不出数据，属于「有备无患」。

媒体聚合的精度靠三条约束撑着，改规则时别丢：

1. **关键词只用产品名，不用公司名**——「OpenAI」会捞到一堆公司新闻，「ChatGPT」不会；
2. **只认标题命中**（`matchIn: 'title'`），摘要里顺带提一句的稿件不收；
3. **过滤栏目稿与拼盘稿**——「早报 / 盘点」类，以及标题里用分号串起 N 件事的（判据：分隔符 ≥ 2 个）。

### 发现型信源（新品雷达）

前面所有信源都是「盯着一家厂商的官方入口」，看得深，但看不到**新玩家**。这条来源补的是另一路信号——市面上又冒出了什么新东西。实现见 `scripts/sources/discovery.ts`。

| 主题 | 条目名 | 来源 | 说明 |
| --- | --- | --- | --- |
| 新品雷达（独立主题） | 新品雷达 | Product Hunt 日榜 `producthunt.com/leaderboard/daily/YYYY/M/D` | 取**当天日榜**的 AI 新产品，带官方名次与社区票数，卡片上显示「日榜第 N · 票数 XXX」 |

设计要点：

- **数据源是日榜而不是 Atom feed**：feed 只有「今天发了哪些」，没有票数也没有名次，二三十条新品长得一模一样；日榜页带 `Score` 与排名，而且服务端按请求头返回 **markdown**，比解析 HTML 稳得多。
- **两条降级路径**：榜单页被 Cloudflare 挑战（实测国内 IP 403、Node fetch 也会被拦）→ 先走 curl（可挂 `HTTPS_PROXY`，CI 海外 runner 直连可过）→ 仍失败则退回 Atom feed，代价是当天卡片没有名次和票数。
- **AI 过滤双保险**：优先认 Product Hunt 自己打的 `Artificial Intelligence` 标签（人工打的、会漏），再用 `AI_RE` 关键词兜一层（如 shim-cli 这种「coding agent 安全代理」没打标签但明显是 AI 工具）。
- **单独成主题，不塞进「超级智能体」**：它回答的是「市面上又冒出了谁」，和「我盯着的那几家今天做了什么」是两个问题；以前混在厂商堆里时一天 20 多条新品会把真实厂商的动态整个压住（实测占比 46%）。
- **发布时间记成榜单归属日中午（UTC）**，避免美西/东八区跨日把条目甩出 24 小时窗口；每天早 6 点 / 中午 12 点两轮抓取会对同一天的榜刷票数。

> GitHub 热榜曾是这里的第二个发现型条目（「AI 编程 → 开源风向」），现已迁成独立页 `/trending`，见上文「独立页：GitHub 热榜」。

### 官网抓不到时怎么办

豆包和妙想 Work 的官网都是纯前端 SPA（火山引擎公告页、`doubao.com/work`、`ai.eastmoney.com`），
静态抓获取不到正文；而**微信公众号拿不到「账号 → 历史文章」这条链路**——
`mp.weixin.qq.com/mp/profile_ext` 需要微信客户端 cookie，搜狗微信搜索有反爬（实测直接 302）。
所以这两家改走「其他来源」，各找了一条稳定可行的路：

- **豆包**：IT之家给它开了个标签页（`ithome.com/tag/doubao/`），列表里全是豆包的稿件，
  自带精确到秒的发布时间，实测每 1~3 天一条；另外再扫一遍主流科技媒体的 RSS 做补充。
- **妙想 Work**：妙想在东方财富财富号上的官方号有一个公开的作者文章接口，
  内容与公众号同步（文章 id 前缀就是发布时间戳）。见 `scripts/sources/caifuhao.ts`。
- **库库AI**：官网更彻底——连公告列表都没有，`/changelog`、`/docs`、`/release-notes` 全是 404，
  IT之家也没有它的标签页（「百度文库」标签最新一篇停在 2026-07）。只剩首页 `<head>` 里的
  `app-version` 与 `build-time` 两个 meta 可抓：**版本号变化**就落一条「版本发布」。
  代价是讲不出「改了什么」——变更明细只能等媒体报道或官方公告。见 `scripts/sources/kuku.ts`。

### 踩过的坑（改抓取时容易再踩）

- **OpenAI 的 feed 七成是客户案例**。`openai.com/news/rss.xml` 里混着「XX 公司用 ChatGPT 做了什么」、政策、安全、研究文章。实测只有 `category=Product` 是真正的产品公告，其余（含无分类的客户案例）一律丢掉。`description` 里带客户名的条目基本都是这类。
- **Qoder 的 sitemap 不能当发布时间用**。`qoder.com/sitemap.xml` 的 303 个 URL 共用同一个 `lastmod`（站点构建时间），拿它当发布时间会让一天凭空冒出 65 条"更新"。只有详情页的 `<meta property="article:published_time">` 是真的。
- **同一页面上的多条记录，URL 必须带上各自的标识**。去重用的是「URL 哈希」，通义千问的模型表格里如果所有行都用页面 URL，540 行会塌缩成 1 条。现在每行带 `#模型ID`。
- **窗口过滤要有兜底**。各 collector 自己会尽量过滤，但不能指望它们都对——汇总环节统一再过滤一次，否则报告说"窗口内 2 条"、实际收进 77 条。
- **Anthropic 的 Newsroom 头条用 `<h2>`、侧栏用 `<h4>`**，只匹配 `h2` 会漏掉大部分条目。
- **`next build` 在沙箱里会失败**（Turbopack 缓存重命名被拒，`Operation not permitted`），本地构建要走非沙箱；Vercel 上不会出现。
- **要试无头截图就用 `--headless`（老版）**，`--headless=new` 在本机会卡住。
- **微信公众号没有可自动化的「账号文章列表」入口**。`mp.weixin.qq.com/mp/profile_ext` 不带微信客户端 cookie 只会返回「请在微信客户端打开」；搜狗微信搜索（`weixin.sogou.com`）带不带 cookie 都直接 302 反爬。第三方公众号 RSS 服务也基本不收录长尾账号。想覆盖公众号内容，只能找「同一内容在别处的镜像」——妙想就是这么解决的（公众号文章同步发在东方财富财富号上）。
- **SPA 站点先别急着写渲染方案，先找「同内容的静态出口」**。火山引擎文档站是 garfish 微前端、`ai.eastmoney.com` 是 Vite SPA，正文都在 JS 里；但两者背后的内容平台（东方财富财富号、IT之家标签页）都有可直接抓的 HTML 或 JSON 接口，成本低得多。
- **「作者文章列表」这类接口常常藏在页面引的 JS 里**。妙想的接口 `/gbapi/AuthorCFHList?uid=...` 就是从文章页引的 `js/article.js` 里翻出来的，直接猜路径猜不到。
- **IT之家标签页只有一页（约 20 条）**，`/tag/doubao/2/` 这类翻页地址是 404。所以标签页适合日更窗口，长回填（30 天）时覆盖不了，得靠一手信源兜底。
- **媒体关键词聚合极易被公司名污染**。第一版用「OpenAI / Anthropic / 谷歌」当关键词，7 天捞回来 13 条里一半是软银投资、高管离职、估值争论这类公司新闻；换成产品名 + 只认标题 + 拼盘稿过滤之后，噪音基本归零，代价是召回下降（24h 内常常只有 0~3 条），这是可接受的取舍——广度主要由 IT之家标签页提供。
- **jsdom 跑不了 Next 16 的生产包**：Turbopack 运行时在异步脚本里读 `document.currentScript`，jsdom 返回 null 直接抛 `Invariant` 崩掉水合；手动补一个假 script 又会因为缺 `src` 在 `registerChunk` 里炸。所以前端 e2e 用真实 Chrome + CDP（Node 22 自带 WebSocket，零依赖，见 `scripts/e2e-ui.mjs`）。
- **日期字段一定要按北京时间手动解析**。CI 跑在 UTC 机器上，`Date.parse('2026-10-09 07:05:58')` 会按 UTC 解释，整体偏移 8 小时，窗口过滤就错了。凡是 `YYYY-MM-DD HH:mm:ss` 这种非标准格式，都走 `parseBeijingTime` 手动拼 `+08:00`。
- **媒体源要滤掉「早报 / 早知道 / 盘点」这类栏目**。一条带过 N 条资讯，命中关键词也只是顺带提一句，收进来就是噪音。
- **RSS 只能回溯到 feed 当前窗口内**（通常几天）。别指望用 `--hours=720` 把媒体源回填到一个月前——想补历史只能靠带归档列表的源（如 IT之家标签页、财富号接口）。
- **IT之家 2026-10 做了一次标签重组，且 slug 会被换名**。逐 slug 复核（2026-10）后：① 产品词标签 `doubao / chatgpt / anthropic / claude / copilot / tongyi / glm / zhipu / wenxin / muse` 可用；② 但通义是 **`tongyi` 不是 `qwen`**、文心是 **`wenxin` 不是 `ernie`**（旧 slug 已 404）；③ `cursor / qwen / hunyuan / 混元 / deepseek / kimi / minimax / ernie / trae / vscode / replit / worldlabs / mimo / workbuddy / codex / coze` 全部 404 下线。**不要拿公司词兜底**——实测 `google` 标签全是 Passkey / Bing / Edge 这类公司新闻、`xiaomi` 全是家电开售、`openai` / `tencent` 也偏公司新闻，加进来只会污染情报站。被下线的厂商改由 `media.ts` 的关键词聚合承担（Cursor 与腾讯混元都是被下线后改走媒体聚合的例子）。
- **澎湃号的列表接口要「cookie + 自定义头」两件套**：先访问移动端作者页拿 `route` cookie，再 `POST` 列表接口并带 `client-type: 1`；少任一个都会返回 `code:99998`「系统繁忙」（很容易误判成被反爬）。翻页不是 `pageNum` 而是 `contStartTime` 游标。好消息是详情页正文是 SSR 直出的 `__NEXT_DATA__`，不用上浏览器。
- **「日期在正文里」是常态，详情页 meta 靠不住**。Kimi / Trae / World Labs 这类博客没有 `<meta property="article:published_time">`、也没有 `<time datetime>`，日期就印在正文头部——所以取日期要「meta → time → JSON-LD → 正文前 1200 字」四段兜底。反过来，World Labs 这类**完全不公开日期**的站点就别硬编日期。
- **sitemap 的 `lastmod` 不能当发布时间**。除了 Qoder，World Labs 也踩同一个坑：整站 15 个博客 URL 共用同一个构建时间戳，拿来当发布时间会让「更新」凭空暴涨。详情页里找不到真日期时，宁可放弃这个源。
- **官方 RSS 只保留最近若干条，低频厂商会「查无此人」**。Meta Newsroom 的 feed 只有最近 10 条，Muse Spark 这种半年发一版的模型很快就被挤出去（4 月首发、7 月那篇都不在里面）。补救办法是把**站点地图当文章索引**：按 URL slug 找出全部相关文章，再逐篇进详情页取真实发布时间。这时用得上 sitemap，但**只取它的 URL、不取 `lastmod`**（见上一条）。
- **同一个产品主站与国内域名可能一个通一个不通**。`trae.ai` 在部分网络下直接超时，`docs.trae.cn` 秒开且内容一致——抓不到官方站时，先试试它的国内镜像域名。
- **一个信源可以同时服务多个主题**。主题归属由信源声明的 `topicId`（可为数组）决定，不由厂商反推：Codex 既是「超级智能体」又是「AI 编程」，同一份 feed 抓一次、两个主题各出一份记录（`id` 带主题后缀，互不覆盖）。这样避免为同一家厂商写两套抓取逻辑。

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
      "sourceType": "official-blog", // official-blog | changelog | release-note | official-post | media | ranking
      "publishedAt": "2026-10-09T00:10:00+08:00",
      "lang": "en",
      "metrics": [{ "label": "《剧名》", "value": "热度达 6814W" }], // 可选：AI 漫剧的榜单热度 / 播放增量
      "tags": ["multimodal"]         // 可选：大模型更新的模型类型（llm | multimodal | world）
    }
  ]
}
```

`lib/data.ts` 读取全部批次、按 `id` 去重（优先保留带摘要的版本），按发布时间倒序输出。页面上的「现在」取最近一次快照的 `generatedAt`，所以「过去 24 小时」= **截至本次抓取前的 24 小时**，和定时任务的语义严格对齐。

卡片正文的取值顺序：`summaryZh` → `summary` → 不显示。所以**没配摘要模型时卡片也不会只剩一行标题**，会展示信源原文。

## AI 摘要（可选）

开启后每条资讯会多出 `titleZh`（中文标题，专有名词保留原文）与 `summaryZh`（≤70 字中文摘要）。改一个环境变量即可切换供应商，爬虫和页面都不用动：

```
LLM_PROVIDER=none        # 默认，只聚合不摘要
LLM_PROVIDER=qwen        # 需要 DASHSCOPE_API_KEY（阿里百炼 / DashScope）
LLM_PROVIDER=deepseek    # 需要 DEEPSEEK_API_KEY
LLM_PROVIDER=openai      # 需要 OPENAI_API_KEY
```

三家都走 OpenAI 兼容的 `/chat/completions`，共用一套调用代码。**没配 Key 时自动降级为 `none`，不会报错也不会阻塞抓取**。摘要结果写进当天快照和原文一起存档，所以以后换模型只影响新抓的资讯，历史记录不会"变脸"。

### 两个场景，配置位置不同

| 场景 | 配在哪里 | 怎么配 |
| --- | --- | --- |
| **线上每日自动抓取** | GitHub 仓库设置（**不是**文件） | Settings → Secrets and variables → Actions：**Variables** 加 `LLM_PROVIDER=qwen`；**Secrets** 加 `DASHSCOPE_API_KEY=sk-xxx`。下次定时任务自动生效 |
| **本地手动跑** | 项目根目录的 `.env` | `cp .env.example .env`，填上面两行即可。`crawl` / `crawl:dry` 会自动读取（`.env` 已 gitignore，不会外泄） |

> 本地这条靠 Node 内置的 `--env-file-if-exists`，**需要 Node ≥ 22.9**，不需要额外依赖；`.env` 不存在时静默跳过。

### 两点注意

- **只影响"新抓到"的条目**。已存档的历史条目不会自动补摘要；要补就跑一次长窗口回填（`--hours=168` 等），单轮摘要上限由 `--limit` 控制（默认 200 条）。
- 单条调用失败只记日志、不中断整批，跑完会打印「成功 N 条 / 失败 N 条」——首次配好后建议看一眼这个数字。

### 中英对照（同一个开关，两个用途）

开了 `LLM_PROVIDER` 之后，除了厂商条目的中文标题与摘要，还有两处会变成双语：

| 位置 | 行为 | 落盘字段 |
| --- | --- | --- |
| 「GitHub 热榜」仓库描述 | **逐句直译**（不是摘要，不扩写不加评论），页面「中文为主 + 英文小字」 | `TrendingRepo.descriptionZh` |
| 「新品雷达」/ 英文信源卡片 | 中文摘要为主，英文原文压成浅色小字附在下面 | `NewsItem.summaryZh` + 原文 `summary` |

译法与摘要分两个模块：`scripts/lib/summarize.ts` 负责「重写成一句话中文」，`scripts/lib/i18n.ts` 负责「原文照译」。后者带 `data/i18n/zh.json` 长期词库——热门仓库天天在榜，同一个描述只翻一次，也保证历史页面不会因为换模型而改口。

另外支持 `LLM_BASE_URL`：指向任意 OpenAI 兼容端点（SiliconFlow、月之暗面、本地 Ollama…），只换地址不改代码。

> **试过但不可用的免费通道**：Google 翻译网页接口（429 拦截）、微软 Edge 免密 token 接口（已 404）、Pollinations（改为必须申请 key）、MyMemory（免费额度 1000 词/天，且把 "Mask what you can" 译成「尽量戴上口罩」）。所以默认不机翻——宁可只显示英文，也不放劣质译文上站。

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

工作流在 `.github/workflows/daily-crawl.yml`，一天跑**三轮**：

| 时间（北京） | cron（UTC） | 作用 |
| --- | --- | --- |
| 06:00 | `0 22 * * *` | 主抓取，早于用户上班时间 |
| 12:00 | `0 4 * * *` | 补抓一轮，专门补源站上午的迟到更新 |
| 18:00 | `0 10 * * *` | 兜住「下午才补发」的情况 |

为什么要有后面两轮：WaytoAGI 的「知识库精选」不按点发，补发时间也不固定——实测 10-16 / 10-17 两期是 10-19 上午才上列表页；而 10-18 / 10-19 两期更晚，10-20 的 06:00 那轮（实际排到 08:53 才跑完）仍然没有，直到 **14:39 手动触发才抓到**，说明这次补发落在 12:00 之后。只跑 06:00 的话，线上要等到**第二天**才看得到，看起来就像「没抓到」。

所以最后一轮的时点要放在源站补发之后。另外 GitHub 的 schedule 本身有排队延迟（实测 06:00 那轮 08:53 才完成），时点必须留冗余，不能指望某一轮准点执行。厂商快照按 id 合并、阅读快照按 id 去重，多跑几轮都不会产生重复条目；没有新数据时也不会提交，不会白白触发一次 Vercel 部署。

⚠️ **首次启用必须先改权限**：仓库 Settings → Actions → General → Workflow permissions 改成 **Read and write**。默认是只读的，Action 跑完没权限把快照提交回仓库，日志里会报 403。

支持手动触发：Actions → Daily Crawl → Run workflow，可填 `hours` 参数回填历史数据。

## 后续计划

- 观察库库AI 的版本号频率：若 `app-version` 一天一跳，说明它把日常构建也当发版，需要改成「只在次版本号变化时记录」；若长期不动，可以考虑补一条百度系公众号的第三方镜像。
- 观察豆包的媒体口径覆盖率，不够就再补媒体源（媒体标签页这条路对国内厂商很好用）。
- 若之后需要公众号原文，需要引入带微信客户端凭据的抓取服务——目前没有免费稳定的方案。
