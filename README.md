# AgentInfoCrawler · AI 情报站

每天定时搜罗过去 24 小时内国内外 AI 产品的更新，按「**主题 → 厂商**」两级 Tab 分层浏览，用于竞品调研。

- **六个主题**（主题行按此顺序）：
  - **AI 工作台** —— Agent 型产品（WorkBuddy / 豆包 / 扣子 Coze / QoderWake / 千问办公 / 妙想 Work / MiMo 桌面端 / 库库AI / Meta Muse 等）的功能更新与生态动作；基础模型公司不在此主题（见「大模型更新」）
  - **AI 移动端** —— 移动端 AI 助手的 **App 版本迭代**（阿里系：夸克 / 千问 App / Qoder App；字节系：豆包 App / 扣子 App / 即梦 / 豆包爱学 / 猫箱 / TRAE App；腾讯系：元宝 / WorkBuddy App / ima；另有文心 App / Kimi App / DeepSeek App / 纳米AI / 秘塔 / Perplexity / 可灵 AI / 星野）。信源是 App Store 公开接口，看的是版本号与发布说明；默认 7 天窗口。已有厂商一律带「App」后缀单列——移动端是分发形态而非产品品类，与 AI 工作台里同一厂商的产品动态互不覆盖
  - **财务 AI** —— 财务 / 费控 / 月结 / ERP 方向的 AI 工作台与 Agent（合思 / 每刻 / Ramp / Expensify / Xero / OneStream / Dynamics 365）。默认 7 天窗口（财务产品多为周更 / 月更）。边界：必须接账本 / 凭证 / 单据、Agent 能多步执行且有审计痕迹；通用大模型、纯记账开票 SaaS、单点 OCR 不进这里
  - **大模型更新** —— 国内外基础大模型的发版与迭代（含 Meta Muse Spark / World Labs 等），可按「大语言模型 / 多模态 / 世界模型」筛选
  - **AI 编程** —— AI 编程助手与代码 Agent（Cursor / Trae / Codex / Claude Code / GitHub Copilot / VS Code / Replit…）的产品进展
  - **AI 漫剧** —— 漫剧 / 短剧赛道的平台榜单、爆款剧集与行业动向（含红果 / 抖音 / 快手的站内热度）。排在最后：它是「内容赛道」情报，与其他「工具 / 模型」主题不是同一视角
- **覆盖厂商**：共 59 家（详见「信源覆盖情况」）
- **独立页**：`/reading`「WaytoAGI 精选」、`/trending`「GitHub 热榜」——这两者的数据不来自厂商快照，各有独立数据线，单独成页、不参与厂商 Tab 与「来源」筛选
- **部署**：Vercel；全流程无人值守——GitHub Actions 每天两轮抓取 → 快照提交回仓库 → Vercel 自动重新部署。唯一待办：中文对照与 AI 摘要需配置 `LLM_PROVIDER` 才生效（见「AI 摘要（可选）」）

## 架构：谁负责什么

```
GitHub Actions（每天北京时间 06:00 / 12:00 两轮）
   └─ npm run crawl
        ├─ 并发抓取全部信源（一手官方 + 补充媒体，媒体源进程内缓存只抓一次）
        ├─ 按窗口过滤 → 去重 → 归类到厂商
        ├─ （可选）调 LLM 生成中文标题与摘要
        └─ 写入 data/snapshots/YYYY-MM-DD.json → 提交回仓库
                                          │
                    Vercel 检测到提交自动重新部署；页面构建期静态生成
```

**为什么定时不用 Vercel Cron**：Hobby 版一天只能触发一次、精度 ±59 分钟、只认 UTC、易撞函数执行时限；GitHub Actions 精确到分钟、日志完整、同样免费。

## 本地运行

```bash
npm install
npm run dev                     # http://localhost:3000
npm run build                   # 生产构建（沙箱里会失败，见「踩过的坑」）
npm run typecheck               # 类型检查
```

### 抓取

```bash
npm run crawl                          # 抓过去 24 小时（线上每天跑的就是这条）
npm run crawl -- --hours=168           # 首次回填过去 7 天
npm run crawl -- --dry-run             # 只打印结果，不写文件
npm run crawl -- --only=openai,google  # 只跑指定厂商，调试用
npm run crawl -- --no-summarize        # 显式关闭 AI 摘要
```

- 抓完打印每个信源的「窗口内 N 条 / 抓到 M 条」及未接入原因；`crawl` 自动读取项目根目录 `.env`（需 Node ≥ 22.9，不存在也不报错）。
- `github.com` 在部分网络直连不通而 Node 的 `fetch` 不读系统代理：检测到 `HTTPS_PROXY` 时改用 `curl -x`（本地：`HTTPS_PROXY=http://127.0.0.1:10808 npm run crawl`）；CI 海外 runner 不设该变量，直接 `fetch`。

### 前端交互回归

改动筛选 / Tab / 卡片交互后跑一遍 e2e（真实 Chrome + CDP——jsdom 跑不了 Next 16 生产包，Turbopack 运行时读 `document.currentScript` 会直接崩）：

```bash
npm start &                    # 先把生产包跑起来
node scripts/e2e-ui.mjs         # 验证「来源」下拉、渠道筛选、一键清除、切厂商回落，全绿打印「全部通过 ✅」
```

### 目录结构

```
app/                  页面：首页 / reading / trending（构建期读数据、静态输出）；globals.css 设计系统；icon.svg
components/           NewsDashboard（两级 Tab + 时间筛选 + 卡片流）、ReadingView、TrendingView、SourceHealthPill、BrandMark
lib/                  types（数据模型）、catalog（主题与厂商字典，新增厂商只改这里）、source-status（信源状态，前后端共用）、
                      data / health / reading / trending（各数据线的读取、合并与统计）、format（北京时间）
scripts/
  crawl.ts            抓取入口（厂商快照 + 在读 + 热榜 + star 台账）
  sources/registry.ts 全部信源注册表（一手官方 + 补充媒体）
  sources/*.ts        各采集器：rss / media / ithome-tag / caifuhao / kuku / dataeye / models / meta / coding / reading / trending / finance / appstore
  lib/                http（UA / 超时 / 重试 / 代理）、dates、summarize、i18n、snapshot、reading-store、trending-store、star-ledger
  health-summary.mjs  CI 汇总：跨天比对 health，连续失败标红
  e2e-ui.mjs          前端交互回归（真实 Chrome + CDP，零依赖）
data/
  snapshots/YYYY-MM-DD.json  每日厂商快照（提交进仓库即历史存档）
  */archive/YYYY-MM.json     90 天前的每日快照按月归档：文件数封顶，条目一条不丢
  reading/  trending/        两条独立数据线，同样提交进仓库
  stars/ledger.json          star 台账：fullName → [{date, stars}]，跨天做差得实测增量
  i18n/zh.json               热榜译法词库（同仓只翻一次）
```

**数据保留**：三条数据线每天各写一个文件，只增不删迟早把仓库塞满文件。CI 每轮抓完会跑
`npm run prune`（`scripts/prune-data.ts`），把早于 90 天的每日文件合并成 `archive/YYYY-MM.json`，
读取侧展开 `days` 即可，页面「全部时间」照旧能回看。两个边界：归档只压文件数、**不减小 `.git`**
（每天的提交里都有一份完整快照 blob，真要瘦身得重写历史）；健康度只统计最近 7 天，归档里的
`health` 不再参与。本地调试：`npm run prune -- --dry-run --keep-days=30`。

## 信源覆盖情况

| 厂商 | 信源 | 抓取方式 | 状态 |
| --- | --- | --- | --- |
| ChatGPT | `openai.com/news/rss.xml` | RSS，只留 `category=Product` | ✅ |
| Codex | 同 OpenAI feed | RSS，按标题关键词分流 | ✅ |
| Claude | `anthropic.com/news` | 卡片列表（无官方 RSS） | ✅ |
| Gemini | Google AI 博客 + DeepMind 博客 | 两个 RSS 合并 | ✅ |
| Meta Muse | `about.fb.com/news/*/feed/` + IT之家标签页 | Meta Newsroom 官方 RSS 按 `Muse` 识别；媒体侧标签页 + 英文媒体关键词 | ✅ |
| WorkBuddy | `workbuddy.cn/docs/workbuddy/Changelog` | 标题即日期，切段 | ✅ |
| 扣子 Coze | `docs.coze.cn/recent-updates` | 月份(h2) + 条目(h3) 切段 | ✅ |
| 通义千问 | `help.aliyun.com/.../newly-released-models` | 表格逐行 | ✅ |
| QoderWake | `qoder.com/blog` | 列表取链接 + 详情页 meta 取日期 | ✅ |
| MiMo 桌面端 | `mimo.mi.com/.../updates/feature/desktop` | 标题即日期，切段 | ✅ |
| 豆包 | `ithome.com/tag/doubao/` + 媒体关键词 | 标签页列表（`data-ot` 精确时间）+ 媒体过滤 | ✅ |
| 妙想 Work | 东方财富财富号「妙想」官方号 | 公开作者接口，按标题过滤产品类（见「官网抓不到时怎么办」） | ✅ |
| 千问办公 | `docs.qwenwork.cn/release-notes/desktop` + IT之家标签页 | 更新日志 `.update-container[id]` 逐期解析 + 标签页列表；媒体侧关键词检索 | ✅ |
| 库库AI | `kukuai.cn/`（首页 meta） | `<meta name="app-version">` 版本号变化即一条发版（见「官网抓不到时怎么办」） | ✅ |

AI 工作台下 14 家厂商全部接入。普通厂商挂两类信源，页面「来源」下拉可分开看：

- **一手官方**（博客 / 更新日志 / 模型公告）：时效最快，但只反映厂商自己愿意说的。
- **补充媒体**（IT之家标签页 + 科技媒体关键词检索）：二手、略滞后，但厂商没写进更新日志的报道、生态动作都能捞到。

### 独立页：WaytoAGI 精选（`/reading`）

WaytoAGI（通往 AGI 之路）的「近 7 日更新日志」把社区每天值得读的文章打包成一份清单——它不是厂商也不是产品，混进主题 Tab 会破坏模型，故独立成页。来源是飞书知识库首页的 `🎏 近 7 日更新日志` 区块：抓 `docs.feishu.cn/v/wiki/<token>/a1` 的 SSR 正文，按 `h3` 日期切段、取每条 `《标题》` 及其原文链接（卡片内每篇单独跳转）。一天一期，独立快照 `data/reading/`，按 id 跨批次去重——飞书页只留最近约 7~10 天，更早的期数靠旧快照留存。不进主题 / 厂商 Tab，首页只放顶栏入口。

> 抓飞书的两个硬约束：**必须用 Googlebot UA**（普通请求只回登录壳 / 302 到登录页，匿名 wiki API 也是 `Login Required`）；地址必须带 `/a<n>` 页码后缀（不带直接 404）。站点自己的 `waytoagi.com/zh/blog` 主列表从 2026-10-21 起断更，已不再作为信源。

### 独立页：GitHub 热榜（`/trending`）

回答「**最近哪些开源项目在猛涨**」——没有发布时间、不属于任何厂商、按 star 增量排序，故独立成页。信源 `github.com/trending`（daily / weekly，服务端直出无需鉴权），解析 `article.Box-row` 取仓库名 / 描述 / 语言 / star 增量 / 总 star / fork，**取不到增量的条目直接跳过**（不写 0 误导）。**不过滤 AI**，卡面用「AI / 通用工具」标签区分并可筛选（榜单本身 AI 浓度已很高，通用提效工具也不该漏）。一天一期，独立快照 `data/trending/`；页面不做页码，先铺 3 天滚到底自动分批（提前 600px 预加载），筛选栏可按项目名 / 作者 / 中英文描述实时搜索。

三个补充口径：

- **新项目**：官方榜只收「今天涨得最多的 13 个」，持续高增速项目会漏（实测 Filee 建仓 19 天 4361 星、一次没进过日榜）——另开 GitHub Search API 取「建仓 ≤30 天且 ≥300 星」＋「建仓 ≤7 天且 ≥100 星」，合并取前 60。
- **star 台账**（`data/stars/ledger.json`）：热榜抓取每天本来就拿到在榜仓库的当前 star 数，按天记录、跨天做差即**实测增量**（零额外 API 请求）。新项目有 ≥31 天内观测时按实测日均排、卡片显示「+N · D 天实测」，否则回落日均星；每仓最多留 60 个观测点（约两个月）。台账只够算首尾差、不是增长曲线——它回答的是「近 30 天的项目现在还在涨吗」这一个问题。
- **同组织折叠**：同 owner 单期最多占 3 个位次（实测 storytold 30 天建 14 个高星仓，不折叠会占掉前 18 的 8 个）；≥3 仓打「同组织 N 仓」标签——只标注、不删数据，是不是刷的由人判断。

跨批次比对算「新上榜 / 连续在榜 N 天」（日期真的连续才累加，断一天重新计数，避免把「隔三周又上榜」标成连续）。中文描述需配 `LLM_PROVIDER`：逐句直译（不扩写不加评论）进 `descriptionZh`，页面「中文为主 + 英文小字」对照。

### 四个扩展主题（AI 漫剧 / 大模型更新 / AI 编程 / 财务 AI）

**AI 漫剧**（平台榜单 / 爆款剧集 / 行业动向）

| 厂商 | 信源 | 抓取方式 |
| --- | --- | --- |
| 红果短剧 / 抖音短剧 / 快手短剧 / 行业情报 | DataEye 短剧观察（澎湃号） | 两跳：移动端作者页拿 `route` cookie → `POST` 列表接口（`contStartTime` 游标翻页）→ 详情页解析 `__NEXT_DATA__` 正文；固定句式抽出「《剧名》… 热度达 N」热度指标 |

> 红果 / 抖音 / 快手的漫剧榜单都没有公开接口，DataEye 是目前唯一能稳定拿到真实站内热度与播放增量的来源。条目按正文提到的平台归类，都不沾的归「行业情报」；媒体侧另挂「短剧 / 漫剧 / 红果」关键词兜底（DataEye 对海外 IP 间歇性拦截时由科技媒体补位）。

**大模型更新**（可按 大语言模型 / 多模态 / 世界模型 筛选）

| 厂商 | 一手信源 | 抓取方式 |
| --- | --- | --- |
| DeepSeek | `api-docs.deepseek.com/zh-cn/updates` | `h2` 记日期 + `h3` 条目标题切段 |
| Kimi | `kimi.com/blog/` | 列表取链接 + 详情页取日期 |
| 智谱 GLM | `docs.bigmodel.cn/cn/update/new-releases` | `div.update[id=日期]` + `update-description` 取标题 |
| MiniMax | `minimax.cn/blog` | 卡片自带 `h3` 标题与日期（官网 `/news` 是客户端渲染，抓不到） |
| 腾讯混元 | 科技媒体关键词聚合 | 官方产品动态文档与 IT之家标签页均已失效，改按「混元 / Hunyuan」检索媒体 |
| 文心 ERNIE | `ernie.baidu.com/research/` | 列表卡片自带 `<time datetime>`（精选卡 + 文章卡同结构）；旧 Hugo RSS 已在 2026-11 改版后 404 |
| World Labs | `worldlabs.ai/blog` | 列表 + 详情页取日期（多数文章不公开日期，条目偏少） |
| Muse Spark | `about.fb.com/news/*/feed/` + `about.fb.com/sitemap.xml` | Newsroom 官方 RSS 按「Muse Spark」识别；RSS 只留最近 10 条，另用站点地图按 URL slug 回填历史，发布时间取详情页 `article:published_time` |
| ChatGPT / Claude / Gemini | 同「AI 工作台」的官方 feed | 换挂到「模型公告」下，只留模型发版 |

> 每条按标题 / 摘要关键词打「模型类型」标签（世界模型 > 多模态 > 大语言模型），分类只做启发式，宁少标不乱标。

**AI 编程**

| 厂商 | 一手信源 | 抓取方式 |
| --- | --- | --- |
| Cursor | `cursor.com/changelog` | 每条一个 `time[datetime]` + 标题链接 |
| Trae | `docs.trae.cn/ide/changelog` | `h2` 标题含「日期 + 类型」切段（主站 trae.ai 部分网络超时，走国内域名） |
| Claude Code | `raw.githubusercontent.com/.../CHANGELOG.md` | 解析 `## 版本` 段落（GitHub 不可达时静默跳过） |
| GitHub Copilot | `github.blog/changelog/label/copilot/` | `article` 里 `time[datetime]` + 标题 |
| VS Code | `code.visualstudio.com/updates` | 整页即当期，`h1` 版本号 + `p.release-metadata` 日期 |
| Replit | `docs.replit.com/updates` | 按日期分块切段 |
| Codex / 扣子 Coze / QoderWake | 复用「AI 工作台」下同一信源 | 信源声明多个主题，同一条内容在两个主题各出一份 |

> 主题归属由**信源自己声明**（`SourceDef.topicId`，可为数组），不由厂商反推——同一份 feed 抓一次、两个主题各出一份记录（`id` 带主题后缀，互不覆盖），避免写两套抓取逻辑。

**财务 AI**（财务 / 费控 / 月结 / ERP）

| 厂商 | 信源 | 抓取方式 |
| --- | --- | --- |
| 合思 HOSE-AI | `hosecloud.com/blog` | 列表卡片自带日期（形如「4 11 月, 2026」，需单独解析） |
| 每刻 | `maycur.com/news` | 列表卡片自带日期 |
| Ramp | `ramp.com/product-releases` | 产品更新按月发在博客，列表无日期 → 逐篇进详情页读 `datePublished` |
| OneStream | `onestream.com/blog` | 同上（列表不写日期，详情页取） |
| Expensify | `use.expensify.com/blog` | Squarespace 列表卡片自带 `<time datetime>` |
| Xero | `xero.com/blog/feed/` | 官方博客 RSS（自带 `pubDate`）；changelog 页是前端渲染，抓不到 |
| Dynamics 365 | `microsoft.com/en-us/dynamics-365/blog/feed/` | 官方博客 RSS，只留标题含 finance / ERP / Business Central 的条目（CRM 类不进本主题） |

> 财务类官网普遍是营销页：列表卡片绝大多数**不写发布时间**，详情页又常由前端渲染。因此只建了两种抓法（`finance.ts`）：`list`（卡片自带日期）与 `detail`（进详情页读 `datePublished` / `og:published_time`）；**拿不到日期的一律丢弃**——宁可漏，也不把「不知道哪天发的」塞进时间流。Ramp / OneStream 按月发版，7 天窗口里经常为空，属正常。
>
> 金蝶 / 用友 / QuickBooks / FloQast 实测既无可靠日期、也没有可用 feed（QuickBooks 域名直接连接失败），**不接入**，否则只会多出几个永远空白的厂商 Tab。

**AI 移动端**（App 版本迭代）

| 家族 | App（trackId） |
| --- | --- |
| 阿里 | 夸克 `1160172628` · 千问 App `6466733523` · Qoder App `6768317705` |
| 字节 | 豆包 App `6459478672` · 扣子 App `6747420043` · 即梦 `6503676563` · 豆包爱学 `6469102455` · 猫箱 `6475000292` · TRAE App `6761400733` |
| 腾讯 | 元宝 `6480446430` · WorkBuddy App `6761374913` · ima `6737188438` |
| 其他 | 文心 App `6446882473` · Kimi App `6474233312` · DeepSeek App `6737597349` · 纳米AI `6737763506` · 秘塔AI搜索 `6478196963` · Perplexity `1668000334`（美区） · 可灵 AI `6670396916` · 星野 `6463076337` |

> 已有厂商一律带「App」后缀单列：豆包（AI 工作台）与「豆包 App」（版本发版）是两个观察维度，共用一个 id 会让两个 Tab 内容混在一起。秘塔 2026-08 后未发版，长期空属正常。

> 抓法见 `appstore.ts`，主路是**详情页的版本历史**：`https://apps.apple.com/cn/app/id<id>` 的 SSR 数据里带着最多 25 个历史版本（版本号 / 发布时间 / 每版发布说明），一份 HTML 就能把整段发版轨迹拿到；解析不出时退回 `itunes.apple.com/lookup`，至少拿得到当前版本。三个坑：
>
> 1. **版本历史只保留最近 25 版**（按发版频率约 3 个月到 1 年）。好在窗口是按需过滤的，漏跑一天可以用 `--hours=336` 回补，不会像旧版「只返回当前版本」那样永久丢条目。
> 2. **并发会被限流**。十几个 App 同时打 Apple 时，实测每轮会随机挂一两个（单独跑都正常），所以采集器里加了串行闸门，每次请求间隔 200ms。
> 3. 发布说明仍由开发者填写，一半以上是「修复一些已知问题」这类占位文案——源本身没有更细的内容，我们照实展示，不臆造。

### 补充来源（每家都挂）

| 类型 | 覆盖厂商 | 说明 |
| --- | --- | --- |
| IT之家产品标签页 | 豆包、ChatGPT、Anthropic、Meta Muse | `ithome.com/tag/<slug>/`，列表本身就是「该产品的新闻流」，自带精确到秒的北京时间。只有一页约 20 条，适合日更窗口 |
| 国内科技媒体聚合 | 豆包、WorkBuddy、扣子 Coze、通义千问、QoderWake、MiMo、腾讯混元、Muse Spark | 12 家媒体（爱范儿/IT之家/量子位/雷峰网/钛媒体/极客公园/InfoQ/新浪科技/少数派/开源中国/Readhub/36氪）按产品关键词过滤 |
| 海外科技媒体聚合 | ChatGPT、Codex、Cursor、Claude、Gemini、Meta Muse、Xero、Dynamics 365 | TechCrunch / The Verge / Ars Technica / Wired 的 AI 频道 RSS + TechRadar 综合源 |
| 36氪热榜（兜海外厂商） | ChatGPT、Codex、Claude、Gemini、Meta Muse | 海外厂商默认只扫英文源会整片漏掉中文报道，用 `only: ['36氪']` 单独接上 |

> Readhub 无 RSS，走公开 JSON 接口；36氪官方 RSS 已全线撤下，改走官方网关 POST 接口取「24 小时热榜」（均无需签名，见 `media.ts`）。两者都是全站热点、非 AI 垂直，靠关键词过滤。
> 并发下同一媒体源一轮只请求一次：缓存的是**进行中的 Promise**（只缓存结果会让多家厂商同时各发一次请求、挂掉的源被重试 N 遍），失败也一并缓存。

媒体聚合的精度靠三条约束（改规则别丢）：

1. **关键词只用产品名，不用公司名**——「OpenAI」会捞回一堆公司新闻，「ChatGPT」不会；
2. **只认标题命中**（`matchIn: 'title'`），摘要顺带提一句的稿件不收；
3. **过滤栏目稿与拼盘稿**——早报 / 盘点类，以及标题里分隔符 ≥2 的拼串稿。

代价是召回下降（24h 内常 0~3 条），广度主要由 IT之家标签页提供；扣子 / 妙想的媒体报道极少（实测 7 天 0 条），补充来源属「有备无患」。

### 已下线的信源

- **新品雷达（Product Hunt 及其独立主题）**：日榜页对数据中心 IP 段做 Cloudflare 挑战，CI 从 2026-10-20 起天天失败、只能回退无名次的 Atom feed（一天 40+ 条），信息密度低于版面占用；「新玩家」信号已由 `/trending` 的新项目口径承担。代码留档 git 历史（`scripts/sources/discovery.ts`），恢复路径：给 Actions 配 `HTTPS_PROXY` 自建代理（`http.ts` 已支持 `curl -x`）再加回 vendor。
- **开源风向（AI 编程下的 github-trending 条目）**：`/trending` 是它的超集（同源数据、全榜、带排名与历史），已停用；未登记厂商的旧条目由数据层过滤，不会再出现在主页。

### 官网抓不到时怎么办

豆包 / 妙想 / 库库AI 的官网都是纯前端 SPA（库库AI 连公告列表都没有），而微信公众号没有可自动化的「账号 → 历史文章」入口（`profile_ext` 需微信客户端 cookie，搜狗微信搜索直接 302 反爬）——只能找「同一内容在别处的镜像」：

- **豆包** → IT之家标签页（列表全是豆包稿件，自带精确到秒的北京时间，1~3 天一条）+ 媒体关键词。
- **妙想 Work** → 东方财富财富号官方号的公开作者接口（内容与公众号同步）。这类「作者文章接口」常藏在页面引的 JS 里（`/gbapi/AuthorCFHList` 就是从 `js/article.js` 翻出来的），直接猜路径猜不到。见 `caifuhao.ts`。
- **库库AI** → 只剩首页 `<head>` 的 `<meta name="app-version">` 可抓，**版本号变化即一条发版**（`build-time` 每次都变，拿它当判据会天天噪音）；代价是讲不出「改了什么」，变更明细只能等媒体报道。见 `kuku.ts`。

### 踩过的坑（改抓取时容易再踩）

- **OpenAI 的 feed 七成是客户案例**：只有 `category=Product` 是真产品公告，其余（含无分类的客户案例）一律丢掉。
- **sitemap 的 `lastmod` 不能当发布时间**：Qoder 303 个 URL、World Labs 15 个 URL 共用同一个构建时间戳，拿来当发布时间会让「更新」凭空暴涨。但 sitemap 可以当**文章索引**：官方 RSS 只留最近 N 条（Meta Newsroom 仅 10 条，低频厂商很快被挤出去）时，按 URL slug 找全相关文章再逐篇取真实发布时间——只取它的 URL、不取 `lastmod`。
- **同页多条记录的 URL 必须带各自标识**：去重用「URL 哈希」，通义千问模型表格所有行都用页面 URL 会塌缩成 1 条，现在每行带 `#模型ID`。
- **窗口过滤要在汇总层统一兜底**：不能指望每个 collector 都过滤对，否则报告「窗口内 2 条」、实际收进 77 条。
- **Anthropic 的 Newsroom 头条用 `<h2>`、侧栏用 `<h4>`**，只匹配 h2 会漏掉大部分条目。
- **「日期在正文里」是常态**：很多博客没有 `article:published_time` / `<time>`，日期印在正文里——取日期按「meta → time → JSON-LD → 正文前 1200 字」四段兜底；完全不公开日期的站点别硬编。
- **日期字段按北京时间手动解析**：CI 跑在 UTC 机器上，`Date.parse('YYYY-MM-DD HH:mm:ss')` 会整体偏移 8 小时、窗口过滤就错了；非标准格式都走 `parseBeijingTime` 手动拼 `+08:00`。
- **RSS 只能回溯到 feed 当前窗口**（通常几天）：`--hours=720` 补不了媒体源的历史，补历史只能靠带归档列表的源（IT之家标签页、财富号接口）。
- **IT之家 2026-10 标签重组、slug 会被换名**：可用的是 `doubao / chatgpt / anthropic / claude / copilot / tongyi / zhipu / wenxin / muse`（通义是 `tongyi` 不是 `qwen`、文心是 `wenxin` 不是 `ernie`）；`cursor / deepseek / kimi / minimax / hunyuan / trae / vscode / replit` 等全部 404 下线，被下线的厂商改走媒体关键词聚合。**不要拿公司词兜底**（`google` / `openai` / `xiaomi` 标签全是公司新闻与家电开售）。
- **澎湃号的列表接口要「cookie + 自定义头」两件套**：先访问移动端作者页拿 `route` cookie，再 `POST` 并带 `client-type: 1`；少任一个返回 `code:99998`「系统繁忙」（容易误判成被反爬）。翻页是 `contStartTime` 游标不是 `pageNum`。详情页正文是 SSR 直出的 `__NEXT_DATA__`，不用上浏览器。
- **同一个产品主站与国内域名可能一个通一个不通**：`trae.ai` 部分网络超时，`docs.trae.cn` 秒开且内容一致——抓不到官方站先试国内镜像域名。
- **SPA 站点先找「同内容的静态出口」再考虑渲染方案**：火山引擎文档站、`ai.eastmoney.com` 正文都在 JS 里，但背后的内容平台都有可直接抓的 HTML / JSON 接口，成本低得多。
- **「连续失败 N 天」可能是多轮 cron 的误报**：澎湃对海外 IP 间歇性拦截，同一天多轮常只有一轮成功；health 若按「后一轮覆盖前一轮」合并会天天红灯而数据实际不缺（2026-11 实测连续三天报失败、条目一天没缺）。health 合并改成**成功优先**（任一轮成功即记 ok），告警才对准「当天一路数据都没进来」的真事故。
- **「本地能通 ≠ CI 能通」，接新源前先在 runner 出口探测**：数据中心 IP 与家用网络面对的反爬策略完全不同（澎湃就是只拦前者）。`.github/workflows/probe-sources.yml` 手动触发实测各端点（结果进 run Summary），比接进来天天报错再排查便宜得多。
- 本地开发环境两则：`next build` 在沙箱里会失败（Turbopack 缓存重命名被拒 `Operation not permitted`，本地走非沙箱，Vercel 不受影响）；无头截图用 `--headless`（老版），`--headless=new` 本机会卡住。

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

卡片正文的取值顺序：`summaryZh` → `summary` → 不显示。没配摘要模型时卡片也不会只剩一行标题，会展示信源原文。

## AI 摘要（可选）

配 `LLM_PROVIDER` 后每条资讯多出 `titleZh`（中文标题，专有名词保留原文）与 `summaryZh`（≤70 字中文摘要）；热榜仓库描述与英文信源卡片同时变双语——**逐句直译**（不摘要不扩写），译法缓存在 `data/i18n/zh.json`，同一个仓库只翻一次，历史页面不因换模型而改口。

```
LLM_PROVIDER=none        # 默认，只聚合不摘要
LLM_PROVIDER=qwen        # 需要 DASHSCOPE_API_KEY（阿里百炼 / DashScope）
LLM_PROVIDER=deepseek    # 需要 DEEPSEEK_API_KEY
LLM_PROVIDER=openai      # 需要 OPENAI_API_KEY
```

三家都走 OpenAI 兼容的 `/chat/completions`，共用一套调用代码；另支持 `LLM_BASE_URL` 指向任意兼容端点（SiliconFlow、月之暗面、本地 Ollama…）。**没配 Key 时自动降级为 `none`，不报错不阻塞抓取**；结果与原文一起存档，换模型只影响新抓的条目，历史不会「变脸」。

配置位置：线上在仓库 Settings → Secrets and variables → Actions（**Variables** 放 `LLM_PROVIDER`，**Secrets** 放 Key，下次定时任务生效）；本地 `cp .env.example .env`（已 gitignore）。只影响新抓到的条目，补历史跑一次长窗口回填（单轮摘要上限 `--limit`，默认 200）；单条失败只记日志不中断，跑完打印「成功 N / 失败 N」。

> 试过但不可用的免费翻译通道：Google 翻译网页接口（429 拦截）、微软 Edge 免密 token（404）、Pollinations（须 key）、MyMemory（1000 词/天且质量差）。默认不机翻——宁可只显示英文，也不放劣质译文上站。

## 新增一个厂商

1. `lib/catalog.ts` 的 `VENDORS` 里加一条（id、显示名、公司、主题色、官网）。
2. 把 id 加进对应主题的 `vendors` 数组。
3. `lib/source-status.ts` 里声明信源状态（`active` / `blocked` / `missing`）。
4. 若为 `active`，在 `scripts/sources/registry.ts` 里加一条 `SourceDef` 实现 `collect()`。

前两步做完页面就会出现新 Tab；信源没接上时页面会标「未接入」而不是假装没有更新。

## 部署

### Vercel

导入仓库即可，Vercel 自动识别 Next.js，**不需要任何配置，也不需要配环境变量**（页面不依赖 LLM）。

### GitHub Actions

工作流 `.github/workflows/daily-crawl.yml`，一天两轮：

| 时间（北京） | cron（UTC） | 作用 |
| --- | --- | --- |
| 06:00 | `0 22 * * *` | 主抓取，留 3 小时吸收排队延迟，保证 09:00 上班能看到最新 |
| 12:00 | `0 4 * * *` | 补抓一轮，兜住源站上午才发的更新（WaytoAGI 前一天的日志常次日上午才补全、DataEye 多一次命中机会） |

实情：**GitHub schedule 排队延迟普遍 1~3.5 小时、最坏 5h+，高负载时整轮可能被丢弃**；改 cron 后第一个触发点偶尔被跳过，某槽连续没触发就去 Actions 页把 workflow disable 再 enable 一次。快照按 id 合并去重，多跑不重；没新数据时不提交，不会白触发 Vercel 部署。

⚠️ **首次启用必须先改权限**：Settings → Actions → General → Workflow permissions 改成 **Read and write**（默认只读，提交快照会 403）。支持手动触发（Actions → Daily Crawl → Run workflow），可填 `hours` 回填历史。

### 信源健康度

每轮抓取把各信源结果写进当天快照的 `health` 字段：

```jsonc
{ "id": "cursor/changelog", "vendor": "Cursor", "label": "更新日志", "ok": true, "items": 2 }
```

CI 汇总（`scripts/health-summary.mjs`）回看最近 3 天快照（`HEALTH_DAYS` 可调）：连续 ≥2 天失败的信源在 Actions Summary 标 ⚠️ 附错误摘要、恢复的标 ✅。页面也有入口（`lib/health.ts` + `SourceHealthPill.tsx`）：首页顶栏一个 pill，全部正常时一个绿点不抢注意力，有失败时橙色变色并展开失败信源列表（连续天数 · 上次成功 · 错误摘要）——「信源悄悄挂了一个月」恰恰是没人会主动翻 run 记录的事故，所以要让它自己跳出来。

设计取舍：`health` 与快照**按键合并**（`--only` 调试不会冲掉其他信源状态）；同一天多轮**成功优先**（任一轮成功即记 ok，避免间歇性拦截的虚报）；只告警不阻断（单源失败不影响其他信源落盘、不让 workflow 失败）；统计只认 `ACTIVE_VENDOR_IDS`，下线厂商的 health 不再计入。

## 后续计划

- 观察库库AI 的版本号频率：若 `app-version` 一天一跳，说明它把日常构建也当发版，需要改成「只在次版本号变化时记录」；若长期不动，可以考虑补一条百度系公众号的第三方镜像。
- 观察豆包的媒体口径覆盖率，不够就再补媒体源（媒体标签页这条路对国内厂商很好用）。
- 若之后需要公众号原文，需要引入带微信客户端凭据的抓取服务——目前没有免费稳定的方案。
