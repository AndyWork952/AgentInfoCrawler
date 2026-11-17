/**
 * e2e 回归 —— 真实 Chrome（headless + CDP）驱动，无第三方依赖。
 *
 * 用法：先 npm start 把生产包跑在 3000 端口，然后 npm run e2e。
 * 会依次验证：来源筛选（全部 → 官方 → 媒体 → 具体来源 → 清除 → 切空内容厂商后回落）、
 * 大模型更新的模型类型筛选、AI 漫剧的热度指标、Meta Muse / Muse Spark 的接入、
 * 千问办公的接入、时间线页的筛选，
 * 以及两个独立页的渲染与隔离性：「WaytoAGI 精选」(/reading) 与「GitHub 热榜」(/trending)。
 * 断言只依赖交互逻辑、不依赖当天抓到多少条——所以先把时间范围放宽到「全部时间」。
 * 全绿打印「全部通过 ✅」。
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const CHROME =
  process.argv[2] ??
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].find((p) => existsSync(p));
if (!CHROME) {
  console.error('没找到 Chrome / Edge，可把浏览器路径作为参数传入：node scripts/e2e-ui.mjs <chrome>');
  process.exit(1);
}
const PAGE = 'http://127.0.0.1:3000/';
const PORT = 9223;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws;
let msgId = 0;
const pending = new Map();

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error('页面脚本异常: ' + JSON.stringify(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text).slice(0, 400));
  return res.result?.value;
}

async function main() {
  // 1. 启动 Chrome
  const chrome = spawn(CHROME, [
    '--headless', '--disable-gpu', '--no-proxy-server', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/chrome-e2e-profile',
    '--window-size=1440,1400', 'about:blank',
  ], { stdio: 'ignore' });
  process.on('exit', () => chrome.kill('SIGKILL'));

  try {
    // 2. 拿到页面 target 的 ws 地址
    let target = null;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        target = list.find((t) => t.type === 'page');
        if (target) break;
      } catch { /* chrome 还没起 */ }
    }
    if (!target) throw new Error('Chrome 调试端口没就绪');

    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const { resolve, reject } = pending.get(m.id);
        pending.delete(m.id);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      }
    };
    await send('Page.enable');
    await send('Runtime.enable');

    // 3. 打开页面并等水合（select 节点出现 __reactFiber$ 属性）
    await send('Page.navigate', { url: PAGE });
    const hydrated = await evalJs(`(async () => {
      for (let i = 0; i < 60; i++) {
        const el = document.querySelector('.source-select select');
        if (el && Object.keys(el).some(k => k.startsWith('__reactFiber$'))) return true;
        await new Promise(r => setTimeout(r, 500));
      }
      return false;
    })()`);
    if (!hydrated) throw new Error('30 秒内没有完成 React 水合');
    console.log('页面已水合 ✅');

    const snapshot = () => evalJs(`(() => ({
      cards: document.querySelectorAll('a.card').length,
      selected: document.querySelector('.source-select select')?.selectedOptions?.[0]?.textContent?.trim() ?? '',
      stats: document.querySelector('.toolbar-stats')?.textContent?.replace(/\\s+/g,' ').trim() ?? '',
      channels: [...document.querySelectorAll('a.card .src-tag')].map(t => t.getAttribute('data-channel')),
      names: [...document.querySelectorAll('a.card .src-tag')].map(t => t.textContent.trim()),
      options: [...document.querySelectorAll('.source-select select option')].map(o => o.textContent.trim() + ' [' + o.value + ']'),
    }))()`);

    const pick = (value) => `(() => {
      const sel = document.querySelector('.source-select select');
      const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      set.call(sel, ${JSON.stringify(value)});
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return 'ok';
    })()`;
    const settle = () => evalJs(`(async () => {
      await new Promise(r => setTimeout(r, 400)); return true; })()`);
    const clickTopic = (name) => evalJs(`(() => {
      const tab = [...document.querySelectorAll('.tab')].find(b => b.textContent.includes(${JSON.stringify(name)}));
      if (!tab) return false; tab.click(); return true; })()`);
    const pickWindow = (label) => evalJs(`(() => {
      const group = document.querySelector('.window-switch[aria-label="时间范围"]');
      const b = [...group.querySelectorAll('button')].find(x => x.textContent.trim() === ${JSON.stringify(label)});
      if (!b) return false; b.click(); return true; })()`);

    // 默认的「过去 24 小时」在新闻稀疏的日子可能一条官方来源都没有，那些「按来源筛选」的
    // 断言就会失去验证对象。统一先放宽到「全部时间」，让本脚本只验证交互逻辑、
    // 不受当天数据量影响（后面几个步骤也是同样的处理）。
    await pickWindow('全部');
    await settle(); await sleep(600);

    let s = await snapshot();
    console.log(`\n下拉选项：`);
    for (const o of s.options) console.log('   -', o);
    console.log(`\n初始（全部来源 · 全部时间）：${s.cards} 张卡片 选中=${s.selected}`);
    const initial = s.cards;
    const results = [['初始为全部来源', initial > 0 && s.selected.startsWith('全部来源')]];

    // ① 官方来源
    await evalJs(pick('channel:official')); await settle();
    s = await snapshot();
    console.log(`\n① 官方来源：${s.cards} 张卡片  tags=${JSON.stringify(s.names)}`);
    console.log(`   统计行：${s.stats}`);
    results.push(['按渠道筛出官方', s.cards > 0 && s.channels.every((c) => c === 'official')]);

    // ② 媒体报道
    await evalJs(pick('channel:media')); await settle();
    s = await snapshot();
    console.log(`\n② 媒体报道：${s.cards} 张卡片（标记全为 media: ${s.channels.every((c) => c === 'media')}）`);
    results.push(['按渠道筛出媒体', s.cards > 0 && s.channels.every((c) => c === 'media')]);

    // ③ 具体来源：IT之家（如有）
    const ithome = s.options.find((o) => o.includes('[') && o.endsWith('[name:IT之家]'));
    if (ithome) {
      await evalJs(pick('name:IT之家')); await settle();
      s = await snapshot();
      console.log(`\n③ 来源=IT之家：${s.cards} 张卡片 tags=${JSON.stringify(s.names)}`);
      console.log(`   统计行：${s.stats}`);
      results.push(['按具体来源筛选', s.cards > 0 && s.names.every((n) => n === 'IT之家')]);
      writeFileSync('/tmp/board-filtered.png',
        Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    } else {
      console.log('\n③（当前范围没有 IT之家 条目，跳过）');
    }

    // ④ 一键清除
    await evalJs(`(() => { document.querySelector('.stats-clear')?.click(); return 'ok'; })()`); await settle();
    s = await snapshot();
    console.log(`\n④ 清除后：${s.cards} 张卡片 选中=${s.selected}`);
    results.push(['一键清除回全部', s.cards === initial && s.selected.startsWith('全部来源')]);

    // ⑤ 切到「当前范围里没有内容的厂商」后，来源筛选应整体回落
    // 厂商 Tab 上没渲染出计数 = 该厂商在当前窗口 0 条，所以动态挑第一个这样的 Tab，
    // 不写死厂商名（写死会随当天数据变化而失效）。
    await evalJs(pick('channel:media')); await settle();
    const pickedVendor = await evalJs(`(() => {
      const tab = [...document.querySelectorAll('.tab.tab-vendor')].find(b => !b.querySelector('.count'));
      if (!tab) return null; const name = tab.textContent.trim(); tab.click(); return name; })()`);
    await settle(); await sleep(500);
    s = await snapshot();
    if (pickedVendor) {
      const dropped = s.selected === '' || s.selected.startsWith('全部来源');
      const chipGone = !s.stats.includes('来源：');
      console.log(`\n⑤ 切到空内容厂商「${pickedVendor}」后：${s.cards} 张卡片 下拉=${s.selected || '(已隐藏)'} 统计行=${s.stats}`);
      results.push(['切厂商后失效来源回落', dropped && chipGone]);
    } else {
      console.log('\n⑤（当前范围没有 0 条的厂商，跳过）');
    }

    // ⑥ 大模型更新：模型类型筛选（仅该主题出现）
    await clickTopic('大模型更新');
    await pickWindow('全部');
    await settle(); await sleep(600);
    const mt = await evalJs(`(() => ({
      hasFilter: !!document.querySelector('.model-filter'),
      labels: [...document.querySelectorAll('.model-filter .window-switch button')].map(b => b.textContent.trim()),
      cards: document.querySelectorAll('a.card').length,
    }))()`);
    console.log(`\n⑥ 大模型更新：模型类型筛选=${mt.hasFilter} 按钮=${JSON.stringify(mt.labels)} 卡片=${mt.cards}`);
    results.push(['大模型更新出现模型类型筛选', mt.hasFilter && mt.labels.length === 4]);

    const mmCount = Number((mt.labels.find((l) => l.startsWith('多模态')) ?? '').match(/\d+/)?.[0] ?? 0);
    if (mt.hasFilter && mmCount > 0) {
      await evalJs(`(() => {
        const b = [...document.querySelectorAll('.model-filter .window-switch button')].find(b => b.textContent.includes('多模态'));
        b?.click(); return 'ok'; })()`);
      await settle(); await sleep(400);
      const mm = await evalJs(`(() => ({
        cards: document.querySelectorAll('a.card').length,
        tags: [...document.querySelectorAll('a.card .type-tag')].map(t => t.textContent.trim()),
        stats: document.querySelector('.toolbar-stats')?.textContent?.replace(/\\s+/g,' ').trim() ?? '',
      }))()`);
      console.log(`\n⑥ 多模态：${mm.cards} 张卡片 类型标签=${JSON.stringify([...new Set(mm.tags)])} 统计=${mm.stats}`);
      results.push(['按多模态筛选只留多模态', mm.cards > 0 && mm.tags.every((t) => t === '多模态')]);
    } else {
      console.log('\n⑥（当前范围没有多模态条目，跳过类型筛选断言）');
    }

    // ⑥b 模型类型筛选排在时间范围之后，并且只在最右按需出现。
    //     它以前排在时间范围左边，一切窗口就出现、把时间按钮整体推走，
    //     刚点完「3 天」想再点「7 天」会点空——这里锁住「时间按钮位置不随它变化」。
    const orderOk = await evalJs(`(() => {
      const kids = [...document.querySelector('.toolbar-controls').children];
      const win = kids.findIndex(k => k.matches('.window-switch[aria-label="时间范围"]'));
      const mf = kids.findIndex(k => k.matches('.model-filter'));
      return { win, mf, total: kids.length };
    })()`);
    await pickWindow('7 天'); await settle(); await sleep(400);
    const geo = await evalJs(`(() => {
      const win = document.querySelector('.window-switch[aria-label="时间范围"]');
      const mf = document.querySelector('.model-filter');
      if (!mf) return { hasMf: false };
      const w = win.getBoundingClientRect(), m = mf.getBoundingClientRect();
      return { hasMf: true, winRight: Math.round(w.right), mfLeft: Math.round(m.left), winLeft: Math.round(w.left) };
    })()`);
    console.log(
      `\n⑥b 工具栏顺序：时间范围在第 ${orderOk.win + 1}/${orderOk.total} 位，模型类型在第 ${orderOk.mf + 1} 位（-1=未出现）`,
    );
    console.log(
      geo.hasMf
        ? `    几何：时间范围 [${geo.winLeft}, ${geo.winRight}] · 模型类型左边界 ${geo.mfLeft}`
        : '    几何：（当前范围没有模型类型筛选，跳过）',
    );
    results.push([
      '模型类型筛选排在时间范围之后（不推动时间按钮）',
      orderOk.mf === -1 || orderOk.mf > orderOk.win,
    ]);
    results.push(['模型类型筛选靠最右，不占时间按钮的位置', !geo.hasMf || geo.mfLeft >= geo.winRight]);

    // ⑥c 形态一致：24 小时窗口下模型类型筛选也常驻。
    //     曾按「有带标签条目才显示」，24 小时恰逢全是无标签媒体稿时整块消失，与 3 天/7 天不一致。
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('.model-filter button')].find(x => x.textContent.startsWith('全部'));
      b?.click(); return 'ok'; })()`);
    await settle();
    await pickWindow('24 小时'); await settle(); await sleep(400);
    const mt24 = await evalJs(`(() => {
      const mf = document.querySelector('.model-filter');
      const btns = mf ? [...mf.querySelectorAll('button')].map((b) => b.textContent.trim()) : [];
      const pressed = mf?.querySelector('[aria-pressed="true"]')?.textContent?.trim() ?? '';
      return { hasMf: !!mf, btns, pressed, cards: document.querySelectorAll('a.card').length };
    })()`);
    console.log(`\n⑥c 24 小时下：筛选=${mt24.hasMf} 按钮=${JSON.stringify(mt24.btns)} 选中=${mt24.pressed} 卡片=${mt24.cards}`);
    results.push([
      '24 小时窗口下模型类型筛选也常驻（形态一致）',
      mt24.hasMf && mt24.btns.length === 4 && mt24.pressed.startsWith('全部'),
    ]);

    // ⑦ AI 漫剧：卡片带热度指标（榜单数据）
    await clickTopic('AI 漫剧');
    await pickWindow('全部');
    await settle(); await sleep(600);
    const drama = await evalJs(`(() => ({
      cards: document.querySelectorAll('a.card').length,
      metrics: document.querySelectorAll('a.card .card-metrics .metric').length,
      sample: [...document.querySelectorAll('a.card .card-metrics .metric')].slice(0, 3).map(m => m.textContent.trim()),
    }))()`);
    console.log(`\n⑦ AI 漫剧：${drama.cards} 张卡片 · ${drama.metrics} 个热度指标 例=${JSON.stringify(drama.sample)}`);
    results.push(['AI 漫剧卡片带热度指标', drama.cards > 0 && drama.metrics > 0]);

    // ⑧ 切回 AI 工作台，模型类型筛选应消失（主题专属）
    await clickTopic('AI 工作台');
    await settle(); await sleep(400);
    const back = await evalJs(`(() => ({
      cards: document.querySelectorAll('a.card').length,
      hasModelFilter: !!document.querySelector('.model-filter'),
    }))()`);
    console.log(`\n⑧ 切回 AI 工作台：${back.cards} 张卡片 模型类型筛选=${back.hasModelFilter}`);
    results.push(['模型类型筛选仅大模型更新主题出现', !back.hasModelFilter]);

    // ⑨ 厂商归属：一对 Tab 只该出现一个主题下
    //    · AI 工作台 = 工作台 / Agent 产品，不该出现基础模型公司
    //    · 大模型更新   = 模型厂商，Meta 模型 / Grok / 海外三家都在这里
    await clickTopic('AI 工作台');
    await settle(); await sleep(400);
    const agentTabs = await evalJs(`[...document.querySelectorAll('.tab.tab-vendor')].map(b => b.textContent.trim())`);
    const museTab = agentTabs.some((t) => t.includes('Muse'));
    const workbuddyTab = agentTabs.some((t) => t.includes('WorkBuddy'));
    // 这四家是模型公司，动态统一归「大模型更新」，不该在AI 工作台里再挂一个同名 Tab
    const crossTopicVendors = ['ChatGPT', 'Claude', 'Gemini', '通义千问'].filter((n) =>
      agentTabs.some((t) => t.includes(n)),
    );

    await clickTopic('大模型更新');
    // 所有主题切过去都统一回到 24 小时：低频主题靠「没有内容时一键放宽」兜底
    await settle(); await sleep(400);
    const defaultWin = await evalJs(`(() => {
      const group = document.querySelector('.window-switch[aria-label="时间范围"]');
      if (!group) return null;
      const active = [...group.querySelectorAll('button')].find(b => b.getAttribute('aria-pressed') === 'true');
      return active ? active.textContent.trim() : null;
    })()`);
    await pickWindow('全部');
    await settle(); await sleep(400);
    const modelTabs = await evalJs(`[...document.querySelectorAll('.tab.tab-vendor')].map(b => b.textContent.trim())`);
    const sparkTab = modelTabs.some((t) => t.includes('Meta 模型'));
    const grokTab = modelTabs.some((t) => t.includes('Grok'));
    const modelVendorsHere = ['ChatGPT', 'Claude', 'Gemini', '通义千问'].filter((n) =>
      modelTabs.some((t) => t.includes(n)),
    );
    // xAI / Grok：官方 API 更新日志只挂「大模型更新」，不应出现在 AI 工作台
    await clickTopic('AI 工作台');
    await settle(); await sleep(300);
    const grokInAgent = await evalJs(`[...document.querySelectorAll('.tab.tab-vendor')].some(b => b.textContent.includes('Grok'))`);
    console.log(`\n⑨ 厂商归属：AI 工作台 WorkBuddy=${workbuddyTab} · Muse=${museTab} · 串入的模型公司=${crossTopicVendors.join(',') || '无'}`);
    console.log(`   大模型更新 Meta 模型=${sparkTab} · Grok=${grokTab} · 四家模型公司归位=${modelVendorsHere.join(',')}`);
    console.log(`   Grok 误入 AI 工作台=${grokInAgent} · 大模型更新默认窗口=${defaultWin}`);
    results.push(['AI 工作台只含工作台类厂商（Muse / WorkBuddy 在内）', museTab === true && workbuddyTab === true]);
    results.push(['模型公司不再出现在 AI 工作台', crossTopicVendors.length === 0]);
    results.push(['四家模型公司都在大模型更新下', modelVendorsHere.length === 4]);
    results.push(['Meta 模型 / Meta Muse 归位到对应主题', museTab === true && sparkTab === true]);
    results.push(['所有主题默认窗口统一为 24 小时', defaultWin === '24 小时']);
    results.push(['Grok 已接入大模型更新且未串到 AI 工作台', grokTab === true && grokInAgent === false]);

    // ⑩ 已下线的模块不能回来：Product Hunt「新品雷达」整块移除（CI 的 IP 段被 Cloudflare 拦，
    //    拿不到名次票数、只能退回无名次的 feed，噪音大于信号）；GitHub 热榜已迁成独立页，
    //    AI 编程下不应再有旧「开源风向」入口（防止旧路复活）
    await clickTopic('AI 工作台');
    await pickWindow('全部');
    await settle(); await sleep(400);
    const phVendorGone = await evalJs(
      `![...document.querySelectorAll('.tab.tab-vendor')].some(b => b.textContent.includes('新品雷达'))`,
    );
    const phTopicExists = await evalJs(
      `[...document.querySelectorAll('.tab-list[aria-label="主题"] .tab')].some(b => b.textContent.includes('新品雷达'))`,
    );
    await clickTopic('AI 编程');
    await pickWindow('全部');
    await settle(); await sleep(400);
    const ghTabGone = await evalJs(
      `![...document.querySelectorAll('.tab.tab-vendor')].some(b => b.textContent.includes('开源风向'))`,
    );
    console.log(`\n⑩ 主题归属：AI 工作台无新品雷达=${phVendorGone} · 主题层无新品雷达=${!phTopicExists} · AI 编程 已无开源风向=${ghTabGone}`);
    results.push(['AI 工作台下已无「新品雷达」', phVendorGone === true]);
    results.push(['主题行已无「新品雷达」（Product Hunt 下线）', phTopicExists === false]);
    results.push(['AI 编程下已无「开源风向」旧入口', ghTabGone === true]);

    // ⑩c 主题行顺序：AI 漫剧是「内容赛道」，排在所有工具 / 模型主题之后，
    //     免得它插在中间打断「AI 工作台 → 大模型 → 编程」的浏览路径
    const topicOrder = await evalJs(
      `[...document.querySelectorAll('.tab-list[aria-label="主题"] .tab')].map(b => (b.childNodes[0]?.textContent ?? '').trim())`,
    );
    console.log(`⑩c 主题行顺序：${topicOrder.join(' → ')}`);
    results.push(['AI 漫剧排在主题行最后', topicOrder[topicOrder.length - 1] === 'AI 漫剧']);

    // ⑪ 千问办公已接入「AI 工作台」（Tab 存在性；内容随当天数据波动，不作强断言）
    await clickTopic('AI 工作台');
    await pickWindow('全部');
    await settle(); await sleep(400);
    const qoClicked = await evalJs(
      `(() => { const b=[...document.querySelectorAll('.tab.tab-vendor')].find(x=>x.textContent.includes('千问办公')); if(!b) return false; b.click(); return true; })()`,
    );
    await settle(); await sleep(600);
    const qoView = await evalJs(`({ cards: document.querySelectorAll('a.card').length })`);
    console.log(`\n⑪ 千问办公：Tab 命中=${qoClicked} · 「全部」下 ${qoView.cards} 张卡片`);
    results.push(['千问办公已接入 AI 工作台', qoClicked === true]);

    // ⑪b 库库AI（百度文库 / 网盘，原 GenFlow）已接入 AI 工作台。
    //     它没有公开更新日志，信源是「官网版本号变化」，所以断言落在「Tab 存在 + 来源标是官网版本」，
    //     不假设一定有条目（窗口内没发版就是空的，这是信源的正常状态）。
    const kukuTab = await evalJs(`(() => {
      const b = [...document.querySelectorAll('.tab.tab-vendor')].find(x => x.textContent.includes('库库AI'));
      if (!b) return null;
      b.click();
      return b.textContent.trim();
    })()`);
    await settle(); await sleep(600);
    const kukuView = await evalJs(`(() => {
      const cards = [...document.querySelectorAll('a.card')];
      return {
        cards: cards.length,
        srcTags: [...new Set(cards.map(c => c.querySelector('.src-tag')?.textContent?.trim() ?? ''))].filter(Boolean),
        firstTitle: cards[0]?.querySelector('.card-title')?.textContent?.trim() ?? '',
      };
    })()`);
    console.log(
      `⑪b 库库AI：Tab 命中=${kukuTab !== null} · ${kukuView.cards} 张卡片 · 来源=${kukuView.srcTags.join('/') || '—'} · 首条「${kukuView.firstTitle}」`,
    );
    results.push(['库库AI 已接入 AI 工作台', kukuTab !== null]);
    results.push([
      '库库AI 卡片来源标为官网版本',
      kukuView.cards === 0 || kukuView.srcTags.every((s) => s === '官网版本'),
    ]);

    // ⑫ WaytoAGI 精选（独立页 /reading）：与厂商序列分开的「AI 圈在读」模块
    await send('Page.navigate', { url: 'http://127.0.0.1:3000/reading' });
    const readingHydrated = await evalJs(`(async () => {
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('.window-switch[aria-label="时间范围"]')) return true;
        await new Promise(r => setTimeout(r, 500));
      }
      return false;
    })()`);
    await settle(); await sleep(400);
    const rd = await evalJs(`(() => ({
      title: document.querySelector('.brand-title')?.textContent?.trim() ?? '',
      entries: document.querySelectorAll('.reading-card').length,
      posts: document.querySelectorAll('.reading-card .reading-post').length,
      hasBack: !!document.querySelector('a[href="/"]'),
      vendorTabs: document.querySelectorAll('.tab').length,
    }))()`);
    console.log(`\n⑫ WaytoAGI 独立页：水合=${readingHydrated} 标题=${rd.title} · ${rd.entries} 期 / ${rd.posts} 篇 · 返回入口=${rd.hasBack} · 厂商 Tab=${rd.vendorTabs}`);
    results.push([
      'WaytoAGI 独立页渲染正常',
      readingHydrated === true && rd.title.includes('WaytoAGI') && rd.entries > 0 && rd.posts >= rd.entries,
    ]);
    results.push(['独立页不含厂商 Tab（与厂商序列分离）', rd.vendorTabs === 0]);
    // 时间范围切换可用：切到「全部」应不少于默认的 14 天视图（同时守住「回看窗口够宽、历史不是空的」）
    const rdAll = await evalJs(`(async () => {
      const btn = [...document.querySelectorAll('.window-switch[aria-label="时间范围"] button')]
        .find(b => b.textContent.trim() === '全部');
      if (!btn) return { clicked: false, entries: 0 };
      btn.click();
      await new Promise(r => setTimeout(r, 400));
      return { clicked: true, entries: document.querySelectorAll('.reading-card').length };
    })()`);
    console.log(`⑫b 「全部」范围：切换=${rdAll.clicked} · ${rdAll.entries} 期（默认 14 天为 ${rd.entries} 期）`);
    results.push(['独立页时间范围切换可用（全部 ≥ 默认）', rdAll.clicked === true && rdAll.entries >= rd.entries]);
    writeFileSync('/tmp/reading-page.png',
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

    // ⑬ GitHub 热榜（独立页 /trending）：同样与厂商序列分离
    await send('Page.navigate', { url: 'http://127.0.0.1:3000/trending' });
    const trendHydrated = await evalJs(`(async () => {
      for (let i = 0; i < 60; i++) {
        if (document.querySelector('.window-switch[aria-label="榜单口径"]')) return true;
        await new Promise(r => setTimeout(r, 500));
      }
      return false;
    })()`);
    await settle(); await sleep(400);
    const tr = await evalJs(`(() => ({
      title: document.querySelector('.brand-title')?.textContent?.trim() ?? '',
      rows: document.querySelectorAll('a.trend-row').length,
      withDelta: [...document.querySelectorAll('a.trend-row')].filter(r => /^\\+[\\d.]+k?$/.test(r.querySelector('.trend-delta strong')?.textContent?.trim() ?? '')).length,
      // 名次只检查最新一期（第一个 .day-group）内部递增——日榜是按天分期的，
      // 每期名次各自从 1 开始，对整页累积列表断言全局递增本身就是错的
      ranks: [...(document.querySelector('.day-group')?.querySelectorAll('.trend-rank') ?? [])].map(e => Number(e.textContent.trim())),
      firstRepo: document.querySelector('.day-group a.trend-row .trend-repo')?.textContent?.trim() ?? '',
      hasBack: !!document.querySelector('a[href="/"]'),
      vendorTabs: document.querySelectorAll('.tab').length,
    }))()`);
    const ranksAscending = tr.ranks.every((n, i) => i === 0 || tr.ranks[i - 1] < n);
    console.log(`\n⑬ GitHub 热榜独立页：水合=${trendHydrated} 标题=${tr.title} · ${tr.rows} 个项目 · 带增量 ${tr.withDelta} · 名次递增=${ranksAscending} · 厂商 Tab=${tr.vendorTabs}`);
    results.push([
      'GitHub 热榜独立页渲染正常',
      trendHydrated === true && tr.title.includes('GitHub') && tr.rows > 0 && tr.withDelta === tr.rows,
    ]);
    results.push(['热榜按名次递增排列', tr.ranks.length > 0 && ranksAscending]);
    results.push(['热榜页不含厂商 Tab（与厂商序列分离）', tr.vendorTabs === 0]);

    // 切周榜：口径切换应可用，条数可以变但必须仍能渲染
    const trWeekly = await evalJs(`(async () => {
      const btn = [...document.querySelectorAll('.window-switch[aria-label="榜单口径"] button')]
        .find(b => b.textContent.trim() === '周榜');
      if (!btn) return { clicked: false, rows: 0, label: '' };
      btn.click();
      await new Promise(r => setTimeout(r, 400));
      return {
        clicked: true,
        rows: document.querySelectorAll('a.trend-row').length,
        label: document.querySelector('.trend-delta span')?.textContent?.trim() ?? '',
      };
    })()`);
    console.log(`⑬b 切周榜：切换=${trWeekly.clicked} · ${trWeekly.rows} 个项目 · 增量口径=${trWeekly.label}`);
    results.push(['热榜日/周榜切换可用', trWeekly.clicked === true && trWeekly.rows > 0 && trWeekly.label === '本周']);

    // ⑬c 新项目口径：排序维度从「区间增量」换成「日均星」，断言格式必须跟着变
    const trRising = await evalJs(`(async () => {
      const btn = [...document.querySelectorAll('.window-switch[aria-label="榜单口径"] button')]
        .find(b => b.textContent.trim() === '新项目');
      if (!btn) return { clicked: false, rows: 0, label: '', rates: [], ageBadges: 0 };
      btn.click();
      await new Promise(r => setTimeout(r, 400));
      const rows = [...document.querySelectorAll('a.trend-row')];
      const parse = (s) => {
        const m = (s || '').replace(/[,\\s]/g, '').match(/^均([\\d.]+)(k?)$/);
        return m ? Number(m[1]) * (m[2] === 'k' ? 1000 : 1) : NaN;
      };
      return {
        clicked: true,
        rows: rows.length,
        label: document.querySelector('.trend-delta span')?.textContent?.trim() ?? '',
        rates: rows.map(r => parse(r.querySelector('.trend-delta strong')?.textContent?.trim() ?? '')),
        ageBadges: [...document.querySelectorAll('.trend-badge')].filter(b => /建仓 \\d+ 天/.test(b.textContent)).length,
      };
    })()`);
    const ratesDescending = trRising.rates.every(
      (n, i) => Number.isFinite(n) && (i === 0 || trRising.rates[i - 1] >= n),
    );
    console.log(`⑬c 切新项目：切换=${trRising.clicked} · ${trRising.rows} 个项目 · 单位=${trRising.label} · 日均降序=${ratesDescending} · 建仓标签 ${trRising.ageBadges}`);
    results.push([
      '新项目口径可用（按日均星排序）',
      trRising.clicked === true && trRising.rows > 0 && trRising.label === '星/天' && ratesDescending,
    ]);
    results.push(['新项目卡片带建仓天数', trRising.ageBadges > 0]);

    // ⑬d 「新项目」只展示最新一期快照：时间范围开关对它没有意义，应当隐藏
    const trRisingMeta = await evalJs(`(() => ({
      hasRange: !!document.querySelector('.window-switch[aria-label="时间范围"]'),
      emptyMark: !!document.querySelector('.empty-mark'),
    }))()`);
    console.log(`⑬d 新项目下时间范围开关：${trRisingMeta.hasRange ? '仍显示（应为隐藏）' : '已隐藏'} · 无数据空态=${trRisingMeta.emptyMark}`);
    results.push(['新项目口径隐藏时间范围开关（只展示最新一期）', trRisingMeta.hasRange === false]);

    // ⑬e 搜索框：用当前榜首的仓库名去搜（写死某个项目名会因榜单轮换而失效）。
    // 注意先切回日榜——firstRepo 取自日榜第一期，而搜索前停留在「新项目」口径下，
    // 两个口径的仓库池不同，跨口径搜索会假阴性。受控输入要走原生 setter 才能触发 React
    const searchKeyword = (tr.firstRepo || '').split('/').pop();
    const trSearch = await evalJs(`(async () => {
      const daily = [...document.querySelectorAll('.window-switch[aria-label="榜单口径"] button')]
        .find(b => b.textContent.trim() === '日榜');
      if (daily) { daily.click(); await new Promise(r => setTimeout(r, 400)); }
      const input = document.querySelector('.trend-search-input');
      if (!input || !${JSON.stringify(searchKeyword || '')}) return { found: false, rows: 0, names: [], count: '' };
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(searchKeyword || '')});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 500));
      const rows = [...document.querySelectorAll('a.trend-row')];
      return {
        found: true,
        rows: rows.length,
        names: rows.map(r => r.querySelector('.trend-repo')?.textContent?.trim() ?? ''),
        count: document.querySelector('.trend-search-count')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
      };
    })()`);
    const searchHit = trSearch.names.some((n) =>
      n.toLowerCase().includes((searchKeyword || '').toLowerCase()),
    );
    console.log(`⑬e 搜索「${searchKeyword}」：${trSearch.rows} 条命中 ${trSearch.names.join(', ')} · 计数「${trSearch.count}」`);
    results.push(['热榜搜索能直接定位到项目', trSearch.found === true && trSearch.rows >= 1 && searchHit]);

    // ⑬f 清空搜索后应恢复完整榜单
    const trSearchCleared = await evalJs(`(async () => {
      const btn = document.querySelector('.trend-search-clear');
      if (!btn) return { rows: 0 };
      btn.click();
      await new Promise(r => setTimeout(r, 400));
      return { rows: document.querySelectorAll('a.trend-row').length };
    })()`);
    console.log(`⑬f 清空搜索：恢复 ${trSearchCleared.rows} 条`);
    results.push(['清空搜索恢复完整榜单', trSearchCleared.rows > 1]);


    await send('Page.navigate', { url: PAGE });
    await sleep(1200);

    writeFileSync('/tmp/trending-page.png',
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await send('Page.navigate', { url: PAGE });
    await sleep(1200);

    // ⑮ 信源健康度：顶栏 pill 能开合，面板要给出「按主题分组」的覆盖情况。
    //    这条改动原本只做在 Actions Summary 里，等于没人看；既然搬到页面上，就得验证它真的能看。
    const healthPill = await evalJs(`(() => {
      const pill = document.querySelector('.health-pill');
      return {
        exists: !!pill,
        text: pill?.textContent?.trim() ?? '',
        panelBeforeClick: !!document.querySelector('.health-panel'),
      };
    })()`);

    const healthOpen = await evalJs(`(async () => {
      document.querySelector('.health-pill')?.click();
      await new Promise(r => setTimeout(r, 350));
      const panel = document.querySelector('.health-panel');
      if (!panel) return { open: false, groups: [], head: '', note: '' };
      return {
        open: true,
        head: panel.querySelector('.health-panel-head strong')?.textContent?.trim() ?? '',
        groups: [...panel.querySelectorAll('.health-group')].map(g => g.textContent.replace(/\\s+/g, ' ').trim()),
        note: panel.querySelector('.health-note')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
      };
    })()`);

    // 点外面应收起（面板是浮层，不关会一直挡内容）。
    // 关闭监听挂的是 mousedown 而不是 click——只会点 click 是关不掉的。
    await evalJs(`document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
    await sleep(250);
    const healthDismissed = await evalJs(`!document.querySelector('.health-panel')`);

    console.log(`⑮ 信源健康度：pill「${healthPill.text}」· 面板标题「${healthOpen.head}」· 分组 ${healthOpen.groups.length} 组：${healthOpen.groups.join(' / ')}`);
    console.log(`   说明行：${healthOpen.note}`);
    results.push(['顶栏有信源健康度入口', healthPill.exists === true && /路信源(正常|异常)/.test(healthPill.text)]);
    results.push(['默认不展开面板', healthPill.panelBeforeClick === false]);
    results.push(['点开后面板按主题给出覆盖情况', healthOpen.open === true && healthOpen.groups.length >= 3]);
    results.push(['点空白处收起面板', healthDismissed === true]);

    // ⑯ 数据层：主题归类口径。UI 断言只能看到「渲染出来的东西」，
    //    归类错误（模型消息落 AI 工作台、下线主题残留）在页面上不一定看得出来，直接校验快照。
    //    规则：每个厂商只能出现在一个主题下——模型公司 → 大模型更新，工作台产品 → AI 工作台；
    //         快照里不允许出现已下线主题（如 new-products）的残留条目。
    //    这张表和 lib/catalog.ts 的 TOPICS 是两个主题的归属约定，改了那边记得同步这里。
    const TOPIC_OF_VENDOR = {
      'llm-update': [
        'deepseek', 'alibaba-qwen', 'moonshot-kimi', 'zhipu', 'minimax',
        'tencent-hunyuan', 'baidu-ernie', 'meta-muse-spark', 'xai-grok', 'worldlabs',
        'openai', 'anthropic', 'google',
      ],
      'super-agent': [
        'tencent-workbuddy', 'bytedance-doubao', 'bytedance-coze', 'qoderwake',
        'qwen-office', 'eastmoney-miaoxiang', 'xiaomi-mimo', 'baidu-kuku', 'meta-muse',
      ],
    };
    const snapDir = 'data/snapshots'; // 从项目根运行（npm run e2e / node scripts/e2e-ui.mjs）
    const latestSnap = existsSync(snapDir)
      ? readdirSync(snapDir).filter((f) => f.endsWith('.json')).sort().pop()
      : null;
    let topicAudit = { checked: false, misplaced: [], staleTopics: [], total: 0, media: null };
    if (latestSnap) {
      const snap = JSON.parse(readFileSync(`${snapDir}/${latestSnap}`, 'utf8'));
      const items = snap.items ?? [];
      const LIVE_TOPICS = ['super-agent', 'ai-mobile', 'finance-ai', 'llm-update', 'ai-coding', 'ai-drama'];
      const expectedTopic = new Map();
      for (const [topicId, vendors] of Object.entries(TOPIC_OF_VENDOR)) {
        for (const v of vendors) expectedTopic.set(v, topicId);
      }
      topicAudit = {
        checked: true,
        total: items.length,
        misplaced: items
          .filter((it) => expectedTopic.has(it.vendorId) && it.topicId !== expectedTopic.get(it.vendorId))
          .map((it) => `${it.vendorId} 在 ${it.topicId}（应在 ${expectedTopic.get(it.vendorId)}）`),
        staleTopics: [...new Set(items.filter((it) => !LIVE_TOPICS.includes(it.topicId)).map((it) => it.topicId))],
      };

      // 模型类型标签：媒体条目以前一个标签都不打，导致「模型类型」筛选只在官方源有料时出现。
      // 现在媒体侧按「发布动作 + 具体模型版本」打标，这里守住两条：
      //   ① 媒体条目确实能被打上标；② 打上标的一定是模型发版稿，不能拿商业 / 诉讼稿凑数。
      const mediaItems = items.filter((it) => it.topicId === 'llm-update' && it.sourceType === 'media');
      const mediaTagged = mediaItems.filter((it) => (it.tags ?? []).length > 0);
      const MODEL_VERSION =
        /gpt-?\d|claude\s*\d|gemini\s*\d|gemma\s*\d|qwen\s*-?\d|glm-?\d|kimi\s*k\d|\bm\d(\.\d+)?\b|llama\s*\d|grok\s*\d|deepseek[- ]?(v|r)\d|world\s*model|世界模型|大模型/i;
      topicAudit.media = {
        total: mediaItems.length,
        tagged: mediaTagged.length,
        badTag: mediaTagged.filter((it) => !MODEL_VERSION.test(it.title)).map((it) => it.title),
      };
    }
    console.log(`\n⑯ 归类体检（${latestSnap ?? '无快照'}，${topicAudit.total} 条）：厂商串主题 ${topicAudit.misplaced.length} 例 · 下线主题残留 ${topicAudit.staleTopics.length} 种`);
    if (topicAudit.misplaced.length) console.log(`   ${topicAudit.misplaced.slice(0, 5).join(' / ')}`);
    results.push(['快照无下线主题残留（如新品雷达）', topicAudit.checked === true && topicAudit.staleTopics.length === 0]);
    results.push(['每个厂商的条目都落在它自己的主题里', topicAudit.checked === true && topicAudit.misplaced.length === 0]);

    const mt2 = topicAudit.media ?? { total: 0, tagged: 0, badTag: [] };
    console.log(`   媒体条目标签：${mt2.tagged}/${mt2.total} 带类型 · 误标 ${mt2.badTag.length} 例`);
    if (mt2.badTag.length) console.log(`   ${mt2.badTag.slice(0, 3).join(' / ')}`);
    results.push(['媒体条目也能带上模型类型标签', mt2.total === 0 || mt2.tagged > 0]);
    results.push(['媒体侧类型标签只打在模型发版稿上', mt2.badTag.length === 0]);

    // 截一张最终整页图
    writeFileSync('/tmp/board-final.png',
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

    console.log('\n' + '═'.repeat(44));
    let fail = 0;
    for (const [name, ok] of results) {
      console.log(`  ${ok ? '✓' : '✗'} ${name}`);
      if (!ok) fail++;
    }
    console.log('═'.repeat(44));
    console.log(fail === 0 ? '全部通过 ✅' : `${fail} 项未通过 ❌`);
    process.exitCode = fail === 0 ? 0 : 1;
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => {
  console.error('e2e 失败：', err.message ?? err);
  process.exitCode = 1;
});
