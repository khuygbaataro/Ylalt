import 'server-only';
import { z } from 'zod';
import type { ApiScope } from '@/db/schema';
import { markOf } from '../client';
import { AppError, tooMany } from '../errors';
import { explain, readJson } from '../http';
import { hit } from '../limits';
import type { Actor } from '../listings/service';
import { ready } from '../ready';
import { ownerOf } from './keys';

/** Гаднын систем дууддаг хаягийн хүрээ: түлхүүр, хязгаар, алдааны нэг хэлбэр. Күүки уншихгүй. */

/** Түлхүүргүй хүн нэг минутад хэдэн удаа унших вэ. */
export const ANON_PER_MINUTE = 20;

export const ERROR_CODES: Record<number, { code: string; help: string }> = {
  400: { code: 'bad_request', help: 'Илгээсэн өгөгдөл уншигдахгүй байна' },
  401: { code: 'unauthorized', help: 'Түлхүүр байхгүй, буруу эсвэл цуцлагдсан' },
  403: { code: 'forbidden', help: 'Түлхүүр энэ үйлдлийн эрхгүй эсвэл өөр хүний зар' },
  404: { code: 'not_found', help: 'Ийм зар, хаяг алга' },
  409: { code: 'conflict', help: 'Зарын одоогийн төлөвт таарахгүй эсвэл давхардсан' },
  413: { code: 'too_large', help: 'Файл эсвэл хүсэлт хэт том' },
  415: { code: 'unsupported_media', help: 'Энэ төрлийн файлыг авахгүй' },
  422: { code: 'invalid', help: 'Талбар дутуу эсвэл буруу. Аль талбар болохыг fields-ээс харна' },
  429: { code: 'rate_limited', help: 'Хязгаар хэтэрсэн. Retry-After секундийн дараа дахин илгээнэ' },
  500: { code: 'server_error', help: 'Манай талын алдаа. Түр хүлээгээд дахин илгээнэ' },
  502: { code: 'upstream_error', help: 'Зураг хадгалах үйлчилгээ түр ажиллахгүй байна' },
};

export const errorBody = (status: number, message: string, fields: Record<string, string> = {}) =>
  ({ error: { code: ERROR_CODES[status]?.code ?? (status < 500 ? 'bad_request' : 'server_error'), message, fields } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After',
};

/** Browser-оос зөвхөн унших боломжтой: бичих эрхтэй түлхүүрийг хуудсан дээр ил тавихаас сэргийлнэ. */
export const preflight = (methods = 'GET') => () => new Response(null, {
  status: 204,
  headers: { ...CORS, 'Access-Control-Allow-Methods': `${methods}, OPTIONS`, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, MCP-Protocol-Version', 'Access-Control-Max-Age': '86400' },
});

type Entry = { headers: Record<string, string>; actor: Actor | null; name: string; phone: string | null };

/** Түлхүүрийг шалгаж, хязгаарыг тоолно. Буруу түлхүүрийн оролдлогыг IP-гээр нь хязгаарлана. */
async function enter(req: Request, scope: ApiScope | null, headers: Record<string, string>, anon: number): Promise<Entry> {
  const sent = req.headers.get('authorization');
  const owner = sent ? await ownerOf(/^Bearer\s+(\S+)$/i.exec(sent)?.[1] ?? '') : null;
  const max = owner?.perMinute ?? anon;
  const { ok, left, resetAt } = await hit(owner ? `api:key:${owner.keyId}` : `api:ip${anon}:${markOf(req.headers)}`, max, 60);
  headers['X-RateLimit-Limit'] = String(max);
  headers['X-RateLimit-Remaining'] = String(left);
  headers['X-RateLimit-Reset'] = String(Math.ceil(resetAt.getTime() / 1000));
  if (!ok) {
    headers['Retry-After'] = String(Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000)));
    throw tooMany();
  }
  if (sent && !owner) throw new AppError('Түлхүүр буруу эсвэл цуцлагдсан байна.', 401);
  if (scope && !owner) throw new AppError('Түлхүүрээ Authorization: Bearer толгойд илгээнэ үү.', 401);
  if (scope && !owner!.scopes.includes(scope)) throw new AppError('Энэ түлхүүр зөвхөн унших эрхтэй.', 403);
  // Түлхүүр алдагдсан ч бүх зарыг засаж чадахгүй: админы түлхүүр ч энгийн хэрэглэгчийн эрхтэй.
  const actor = owner && { id: owner.user.id, role: 'user' as const, dealerId: owner.user.dealerId };
  return { headers, actor, name: owner?.user.name ?? '', phone: owner?.user.phone ?? null };
}

type Call<P> = { req: Request; query: URLSearchParams; params: P; actor: Actor | null };
type Owned<P> = Call<P> & { actor: Actor; owner: { name: string; phone: string | null } };
type Context<P> = { params: Promise<P> };

function wrap<P>(scope: ApiScope | null, run: (c: Owned<P>) => Promise<unknown>, anon = ANON_PER_MINUTE) {
  return async (req: Request, ctx: Context<P>): Promise<Response> => {
    const headers: Record<string, string> = req.method === 'GET' || !scope ? { ...CORS } : {};
    let res: Response;
    try {
      await ready();
      const { actor, name, phone } = await enter(req, scope, headers, anon);
      const out = await run({ req, query: new URL(req.url).searchParams, params: await ctx.params, actor: actor as Actor, owner: { name, phone } });
      res = out instanceof Response ? out : Response.json(out);
    } catch (e) {
      const { status, message, fields } = explain(e);
      if (status === 401) headers['WWW-Authenticate'] = 'Bearer';
      // Өдрийн хязгаар минутын цонхоор сэргэхгүй.
      if (status === 429) headers['Retry-After'] ??= '3600';
      res = Response.json(errorBody(status, message, fields), { status });
    }
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  };
}

/** Түлхүүргүй ч уншиж болно. Түлхүүртэй бол өөрийнх нь хязгаар үйлчилнэ. */
export const open = <P = unknown>(run: (c: Call<P>) => Promise<unknown>, anon?: number) => wrap<P>(null, run, anon);
/** Түлхүүр заавал хэрэгтэй. */
export const keyed = <P = unknown>(scope: ApiScope, run: (c: Owned<P>) => Promise<unknown>) => wrap<P>(scope, run);

export function idOf(raw: string, what = 'Зар'): number {
  if (!/^\d{1,12}$/.test(raw)) throw new AppError(`${what} олдсонгүй.`, 404);
  return Number(raw);
}

export function check<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) {
    if (i.code === 'unrecognized_keys') for (const k of i.keys) fields[k] ??= 'Ийм талбар алга.';
    else fields[String(i.path[0] ?? 'body')] ??= i.message;
  }
  const [name, why] = Object.entries(fields)[0];
  throw new AppError(`${name}: ${why}`, 422, fields);
}

export const body = async <T>(req: Request, schema: z.ZodType<T>): Promise<T> => check(schema, await readJson(req, z.unknown()));
