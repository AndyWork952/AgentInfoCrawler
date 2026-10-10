/** RSS 2.0 / Atom 解析，统一成扁平的条目结构。 */
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  parseTagValue: false, // 保持原字符串，避免 "5.7" 被转成数字
});

export interface FeedEntry {
  title: string;
  link: string;
  pubDate: string;
  description: string;
  /** RSS <category> / Atom <category term="...">，用于按板块过滤（如 OpenAI feed 里的 Product） */
  categories: string[];
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function pickText(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(pickText).filter(Boolean).join(' ');
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return pickText(o['#text'] ?? o['#cdata'] ?? '');
  }
  return '';
}

/** 收集条目上的全部分类：RSS 用文本节点，Atom 用 term 属性 */
function pickCategories(v: unknown): string[] {
  return asArray(v)
    .map((c) => {
      if (typeof c === 'string') return c;
      if (typeof c === 'object' && c) {
        const o = c as Record<string, unknown>;
        return pickText(o['@_term']) || pickText(o['#text']);
      }
      return '';
    })
    .map((s) => s.trim())
    .filter(Boolean);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParseFeedOptions {
  /**
   * Atom 条目同时有 <updated> 与 <published> 时，默认取 updated（多数站两者接近）。
   * 但像 Product Hunt 这类，<updated> 会随产品页改动被反复刷新——
   * 拿它当发布时间会让旧产品反复「重回窗口」，这时要改用 <published>。
   */
  preferPublished?: boolean;
}

/** 解析 RSS 2.0 或 Atom，返回条目数组；无法识别时返回空数组 */
export function parseFeed(xml: string, opts: ParseFeedOptions = {}): FeedEntry[] {
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }

  // ---- Atom ----
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (feed) {
    return asArray(feed.entry as Record<string, unknown>[]).map((e) => {
      const links = asArray(e.link as Record<string, unknown> | Record<string, unknown>[]);
      const alt =
        links.find((l) => l && (l['@_rel'] === 'alternate' || l['@_rel'] === undefined)) ?? links[0];
      return {
        title: pickText(e.title),
        link: (alt?.['@_href'] as string) ?? pickText(e.link),
        pubDate: opts.preferPublished
          ? pickText(e.published) || pickText(e.updated)
          : pickText(e.updated) || pickText(e.published),
        description: stripHtml(pickText(e.summary) || pickText(e.content)),
        categories: pickCategories(e.category),
      };
    });
  }

  // ---- RSS 2.0 / RDF ----
  const channel = (doc.rss as Record<string, unknown> | undefined)?.channel as
    | Record<string, unknown>
    | undefined;
  const rawItems =
    asArray(channel?.item as Record<string, unknown>[]).length > 0
      ? (channel?.item as Record<string, unknown>[])
      : asArray(doc.item as Record<string, unknown>[]);

  return asArray(rawItems).map((it) => {
    const linkRaw = it.link;
    const link =
      typeof linkRaw === 'string'
        ? linkRaw
        : pickText((linkRaw as Record<string, unknown> | undefined)?.['#text']) ||
          ((linkRaw as Record<string, unknown> | undefined)?.['@_href'] as string) ||
          '';
    return {
      title: pickText(it.title),
      link,
      pubDate: pickText(it.pubDate) || pickText(it['dc:date']) || pickText(it.published),
      description: stripHtml(pickText(it.description) || pickText(it['content:encoded'])),
      categories: pickCategories(it.category),
    };
  });
}
