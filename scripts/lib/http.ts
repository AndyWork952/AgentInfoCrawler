/** 带 UA、超时、重试的 HTTP 文本抓取。 */

const DEFAULT_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface FetchOptions {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 请求方法维度的扩展（默认 GET），GET 之外的调用方传这里 */
interface RequestExtras {
  method?: string;
  body?: string;
}

/**
 * 所有文本请求的公共实现：UA、超时、重试都收敛在这里。
 * fetchText（GET）与 postJson（POST）都走它，避免两套重试逻辑各写一遍。
 */
async function requestText(url: string, opts: FetchOptions, extra: RequestExtras = {}): Promise<string> {
  const { timeoutMs = 25_000, retries = 2, headers = {} } = opts;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: 'follow',
        method: extra.method ?? 'GET',
        body: extra.body,
        headers: {
          'user-agent': DEFAULT_UA,
          accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml;q=0.9,*/*;q=0.8',
          'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
          ...headers,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(700 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }

  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(`抓取失败 ${url} — ${msg}`);
}

export function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  return requestText(url, opts);
}

/**
 * 取 JSON 接口：带 JSON 的 Accept 头，其余与 fetchText 一致。
 *
 * 注意：有些站点（如东方财富财富号）在并发压力下会返回「HTTP 200 + 一段反爬 HTML」，
 * fetchText 只看状态码、察觉不到内容不是 JSON，因此这里单独再套一层重试。
 * 重试统一收敛在本函数（给 fetchText 传 retries:0），避免两层重试叠加成 9 次请求。
 */
export async function fetchJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const text = await fetchText(url, {
        ...opts,
        retries: 0,
        headers: { accept: 'application/json, text/plain, */*', ...opts.headers },
      });
      return JSON.parse(text) as T;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(700 * (attempt + 1));
    }
  }

  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(`取 JSON 失败（已重试 ${retries} 次）：${url} — ${msg}`);
}

/**
 * POST 一个 JSON 请求体并解析 JSON 响应。
 *
 * 有些站点没有 GET 接口，只开放 POST 网关（如 36氪的 gateway.36kr.com）。
 * 重试策略与 fetchJson 完全一致：状态码错误、以及「200 但返回的不是 JSON」都会重试。
 */
export async function postJson<T>(url: string, body: unknown, opts: FetchOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const text = await requestText(
        url,
        {
          ...opts,
          retries: 0,
          headers: {
            accept: 'application/json, text/plain, */*',
            'content-type': 'application/json',
            ...opts.headers,
          },
        },
        { method: 'POST', body: JSON.stringify(body) },
      );
      return JSON.parse(text) as T;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(700 * (attempt + 1));
    }
  }

  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(`POST JSON 失败（已重试 ${retries} 次）：${url} — ${msg}`);
}
