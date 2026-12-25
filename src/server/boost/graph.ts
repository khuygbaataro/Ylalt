import 'server-only';
import { createHash, createHmac } from 'node:crypto';

/** Facebook Marketing API дуудлага ба алдааны ангилал: docs/research/03-facebook-api.md, 3.9–3.10. */

const GRAPH = 'https://graph.facebook.com/v27.0';

/** retry — түр зуурын, admin — эрх, тохиргоог хүн засна, fatal — дахин оролдоод нэмэргүй. */
export type FailKind = 'retry' | 'admin' | 'fatal';

export class GraphError extends Error {
  constructor(readonly kind: FailKind, message: string, readonly detail: Record<string, unknown> = {}) {
    super(message);
    this.name = 'GraphError';
  }
}

const RETRY = new Set([1, 2, 4, 17, 32, 613, ...[0, 1, 2, 3, 4].map((n) => 80_000 + n)]);
const ADMIN = new Set([190, 10, 200, 294]);

type FbError = {
  code?: number | string; error_subcode?: number | string; message?: string; error_user_msg?: string; is_transient?: boolean;
  fbtrace_id?: string; error_data?: unknown;
};

/** Алдааг текстээр биш, кодоор нь ялгана. */
export function classify(status: number, e: FbError | null): FailKind {
  const [code, sub] = [Number(e?.code), Number(e?.error_subcode)];
  if (ADMIN.has(code) || sub === 1_885_183) return 'admin';
  if (RETRY.has(code) || e?.is_transient || status >= 500 || status === 429) return 'retry';
  return 'fatal';
}

/** Ижил алхмыг ижил агуулгаар дахин илгээвэл Facebook шинэ зар үүсгэхгүй, өмнөхийг буцаана. UUID хэлбэртэй. */
export function idempotencyKey(boostId: number, step: string, body: unknown): string {
  const h = createHash('sha256').update(`${boostId}\n${step}\n${JSON.stringify(body)}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function graph(method: 'GET' | 'POST', path: string, params: Record<string, unknown>, key?: string): Promise<Record<string, unknown>> {
  const token = process.env.FB_ADS_ACCESS_TOKEN?.trim() ?? '';
  const secret = (process.env.FB_APP_SECRET || process.env.MESSENGER_APP_SECRET)?.trim();
  const all = { ...params, ...(secret && { appsecret_proof: createHmac('sha256', secret).update(token).digest('hex') }) };
  const query = method === 'GET' ? `?${new URLSearchParams(Object.entries(all).map(([k, v]) => [k, String(v)]))}` : '';
  let res: Response;
  try {
    res = await fetch(`${GRAPH}/${path}${query}`, {
      method, signal: AbortSignal.timeout(20_000), redirect: 'error',
      // Token хаягт орохгүй: лог, прокси дээр үлдэхээс сэргийлнэ.
      headers: { authorization: `Bearer ${token}`, ...(method === 'POST' && { 'content-type': 'application/json' }), ...(key && { 'X-Client-Idempotent-Key': key }) },
      ...(method === 'POST' && { body: JSON.stringify(all) }),
    });
  } catch {
    throw new GraphError('retry', 'Facebook-тэй холбогдсонгүй');
  }
  const body = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: FbError }) | null;
  if (res.ok && body && !body.error) return body;
  const e = body?.error ?? null;
  // Хариу ойлгомжгүй ч 2xx бол үүссэн байж болно: ижил түлхүүрээр дахин асууна.
  const kind = res.ok && !e ? 'retry' : classify(res.status, e);
  const text = String(e?.error_user_msg || e?.message || `Facebook ${res.status} хариулав`).replaceAll(token || '\0', '***').slice(0, 400);
  throw new GraphError(kind, text, {
    status: res.status, code: e?.code, subcode: e?.error_subcode, trace: e?.fbtrace_id,
    fields: (e?.error_data as { blame_field_specs?: unknown } | undefined)?.blame_field_specs,
  });
}
