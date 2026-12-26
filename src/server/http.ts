import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { site } from '@/config/site';
import { fieldErrors } from '@/domain/listing-input';
import type { Result } from '@/lib/result';
import { AppError } from './errors';
import { logError } from './log';
import { ready } from './ready';

/** Алдааг хэрэглэгчид ойлгомжтой нэг хэлбэрт оруулна. Дотоод алдааны утгыг гадагш гаргахгүй. */
export function explain(e: unknown): { status: number; message: string; fields: Record<string, string> } {
  if (e instanceof AppError) return { status: e.status, message: e.message, fields: e.fields };
  if (e instanceof z.ZodError) {
    const fields = fieldErrors(e);
    return { status: 422, message: Object.values(fields)[0] ?? 'Мэдээллээ шалгана уу.', fields };
  }
  logError('алдаа', e);
  return { status: 500, message: 'Манай талд саатал гарлаа. Дахин оролдоно уу.', fields: {} };
}

/** Server action-ийн хариу: алдаа шидэхгүй, маягт дээр харуулах хэлбэрээр буцаана. */
export async function act<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (e) {
    unstable_rethrow(e); // redirect(), notFound() нь алдаа биш.
    const { message, fields } = explain(e);
    return { ok: false, message, fields };
  }
}

/** Сайтын өөрийн JSON хаяг. Өөр сайтаас хэрэглэгчийн нэрээр илгээсэн хүсэлтийг авахгүй. */
export function route<C = unknown>(run: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      if (req.method !== 'GET' && !sameOrigin(req)) throw new AppError('Хүсэлтийн эх сурвалж буруу байна.', 403);
      await ready();
      const out = await run(req, ctx);
      return out instanceof Response ? out : Response.json(out ?? { ok: true });
    } catch (e) {
      const { status, message, fields } = explain(e);
      return Response.json({ message, fields }, { status });
    }
  };
}

function sameOrigin(req: Request): boolean {
  const from = req.headers.get('sec-fetch-site');
  if (from) return from === 'same-origin';
  const origin = req.headers.get('origin');
  return origin === new URL(site.url).origin || (!!origin && URL.canParse(origin) && new URL(origin).host === req.headers.get('host'));
}

/** Биеийг урсгалаар нь уншиж, хязгаараас хэтэрмэгц зогсооно. content-length-д итгэхгүй. */
export async function readBytes(req: Request, maxBytes: number, tooBig = 'Хэт том хүсэлт байна.'): Promise<Buffer<ArrayBuffer>> {
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) throw new AppError(tooBig, 413);
  const reader = req.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let r = await reader?.read(); r && !r.done; r = await reader!.read()) {
    size += r.value.byteLength;
    if (size > maxBytes) {
      reader!.cancel().catch(() => {});
      throw new AppError(tooBig, 413);
    }
    parts.push(r.value);
  }
  return Buffer.concat(parts);
}

/** Файлтай маягт. Маягт биш бол null. */
export async function readForm(req: Request, maxBytes: number, tooBig?: string): Promise<FormData | null> {
  const bytes = await readBytes(req, maxBytes, tooBig);
  return new Response(bytes, { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData().catch(() => null);
}

/** Хүсэлтийн JSON-ыг шалгаж авна. */
export async function readJson<T>(req: Request, schema: z.ZodType<T>, maxBytes = 100_000): Promise<T> {
  const text = (await readBytes(req, maxBytes)).toString('utf8');
  let body: unknown;
  try {
    body = JSON.parse(text || '{}');
  } catch {
    throw new AppError('JSON буруу байна.', 400);
  }
  return schema.parse(body);
}
