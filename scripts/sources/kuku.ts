/**
 * 库库AI（百度文库 / 网盘，原 GenFlow）—— 官方版本信源。
 *
 * 这家厂商没有可抓的更新日志：
 *   - kukuai.cn / kuku.baidu.com 都是纯前端 SPA，/changelog、/docs、/release-notes
 *     这类路径全部 404，页面上也没有公告列表；
 *   - 微信公众号「库库AI」没有公开的文章列表接口（搜狗微信检索结果精度差且有反爬）；
 *   - IT之家没有库库AI 的标签页，「百度文库」标签页最新一篇还停在 2026-07。
 *
 * 唯一稳定、可静态解析的一手信号是首页 <head> 里的两个 meta：
 *   <meta name="app-version" content="1.6.19">
 *   <meta name="build-time"  content="2026-10-17_18:24:05">
 * 版本号变化即视为一次 Web 端发版，按构建时间落一条记录。
 *
 * 为什么只在版本号变化时产出：build-time 每次构建都会变（哪怕只改了一行文案），
 * 拿它当判据会天天冒出一条「更新」，那是噪音。版本号才是产品意义上的发布节点。
 *
 * 局限：官网不公布变更明细，所以卡片上只能说「发版了、版本号是多少」，
 * 讲不出「改了什么」。要拿到变更内容只能等媒体报道或官方公告。
 */
import { fetchText } from '../lib/http';
import { beijingIso } from '../lib/dates';
import type { CollectContext, RawItem } from './types';

const HOME = 'https://kukuai.cn/';

/** 取 <meta name="key" content="...">，只用正则——首页十几 KB，没必要上 cheerio */
function metaTag(html: string, key: string): string {
  const tag = html.match(new RegExp(`<meta[^>]*name=["']${key}["'][^>]*>`, 'i'))?.[0];
  if (!tag) return '';
  return (tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '').trim();
}

/** `2026-10-17_18:24:05`（北京时间）→ ISO */
function parseBuildTime(raw: string): string | null {
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})[_T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return beijingIso(+m[1], +m[2], +m[3], +m[4], +m[5]);
}

export async function collectKukuRelease(ctx: CollectContext): Promise<RawItem[]> {
  const html = await fetchText(HOME);
  const version = metaTag(html, 'app-version');
  const buildRaw = metaTag(html, 'build-time');
  const buildIso = parseBuildTime(buildRaw);
  if (!version || !buildIso) return [];

  const buildTs = Date.parse(buildIso);
  if (Number.isNaN(buildTs) || buildTs < ctx.sinceMs) return [];

  const [, mm, dd] = buildIso.match(/^\d{4}-(\d{2})-(\d{2})/) ?? [];
  const when = mm && dd ? `${mm}-${dd} ${buildRaw.slice(11, 16)}` : buildRaw;

  return [
    {
      vendorId: 'baidu-kuku',
      title: `网页端 ${version} 版本发布（构建于 ${when}）`,
      // 版本号进 query：不同版本必须是不同 id，否则跨版本会被去重塌缩成一条
      url: `${HOME}?v=${version}`,
      publishedAt: buildIso,
      summary:
        `官网首页声明的当前 Web 版版本号为 ${version}，构建时间 ${buildRaw.replace('_', ' ')}。` +
        '官网不公布变更明细，这条只记发版节点，具体改了什么要看后续报道或官方公告。',
      lang: 'zh',
      sourceName: '官网版本',
    },
  ];
}
