import 'server-only';
import { z } from 'zod';
import type { PayLink } from '@/db/schema';
import { AppError } from '../errors';

/** QPay v2 мерчант API: docs/research/04-tolbor-huuli-tatvar.md, 1-р хэсэг. */

const BASE = () => (process.env.QPAY_URL?.trim() || 'https://merchant.qpay.mn').replace(/\/$/, '');

/** Токен зөвхөн санах ойд. expires_in нь үлдсэн секунд биш, дуусах Unix цаг. */
const store = globalThis as unknown as { __qpay?: { token: string; until: number } };

async function token(fresh = false): Promise<string> {
  const kept = store.__qpay;
  if (!fresh && kept && kept.until > Date.now() / 1000 + 60) return kept.token;
  const basic = Buffer.from(`${process.env.QPAY_CLIENT_ID}:${process.env.QPAY_CLIENT_SECRET}`).toString('base64');
  const res = await send('POST', '/v2/auth/token', `Basic ${basic}`);
  const body = z.object({ access_token: z.string().min(1), expires_in: z.coerce.number() }).safeParse(res.body);
  if (!res.ok || !body.success) throw down('token', res);
  store.__qpay = { token: body.data.access_token, until: body.data.expires_in };
  return body.data.access_token;
}

type Reply = { ok: boolean; status: number; body: unknown };

async function send(method: string, path: string, authorization: string, body?: unknown): Promise<Reply> {
  try {
    const res = await fetch(`${BASE()}${path}`, {
      method, signal: AbortSignal.timeout(15_000), redirect: 'error',
      headers: { authorization, ...(body !== undefined && { 'content-type': 'application/json' }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** Токен хүчингүй болсон бол шинээр аваад нэг л удаа дахин оролдоно. */
async function call(method: string, path: string, body?: unknown): Promise<Reply> {
  const res = await send(method, path, `Bearer ${await token()}`, body);
  if (res.status !== 401 && res.status !== 403) return res;
  return send(method, path, `Bearer ${await token(true)}`, body);
}

const codeOf = (r: Reply) => String((r.body as { message?: unknown } | null)?.message ?? '').slice(0, 80);

function down(step: string, r: Reply): AppError {
  console.error('[qpay]', step, r.status, codeOf(r));
  return new AppError('QPay түр холбогдохгүй байна. Хэдэн минутын дараа дахин оролдоно уу.', 502);
}

/** Холбоосыг хуудсан дээр шууд тавих тул ажиллах код агуулсан хаягийг хаяна. */
const safeLink = (link: string) => /^[a-z][a-z0-9+.-]*:/i.test(link) && !/^(javascript|data|vbscript|file|blob):/i.test(link);

const Invoice = z.object({
  invoice_id: z.string().min(1), qr_text: z.string().min(1), qr_image: z.string().nullish(),
  urls: z.array(z.object({ name: z.string(), description: z.string().nullish(), logo: z.string().nullish(), link: z.string() })).catch([]),
});

export async function createInvoice(x: { code: string; receiver: string; description: string; amount: number; callbackUrl: string }):
Promise<{ invoiceId: string; qrText: string; qrImage: string | null; payLinks: PayLink[] }> {
  const res = await call('POST', '/v2/invoice', {
    invoice_code: process.env.QPAY_INVOICE_CODE, sender_invoice_no: x.code, invoice_receiver_code: x.receiver,
    invoice_description: x.description, amount: x.amount, callback_url: x.callbackUrl,
  });
  const body = Invoice.safeParse(res.body);
  if (!res.ok || !body.success) throw down('invoice', res);
  const { invoice_id, qr_text, qr_image, urls } = body.data;
  return {
    invoiceId: invoice_id, qrText: qr_text, qrImage: qr_image && /^[A-Za-z0-9+/=\s]+$/.test(qr_image) ? qr_image : null,
    payLinks: urls.filter((u) => safeLink(u.link)).slice(0, 40)
      .map((u) => ({ name: u.name, ...(u.description && { description: u.description }), ...(u.logo && { logo: u.logo }), link: u.link })),
  };
}

const Rows = z.object({
  rows: z.array(z.object({
    payment_id: z.coerce.string(), payment_status: z.string(), payment_amount: z.coerce.number().nullish(), payment_currency: z.string().nullish(),
  })).catch([]),
});
const Payment = z.object({
  payment_status: z.string(), payment_amount: z.coerce.number(), payment_currency: z.string().nullish(), object_id: z.string().nullish(),
});

/** Нэхэмжлэхэд бодитоор орсон дүн. Callback-ийн агуулгад итгэхгүй, зөвхөн эндээс баталгаажуулна. */
export async function paidOf(invoiceId: string): Promise<{ amount: number; paymentId: string | null }> {
  const res = await call('POST', '/v2/payment/check', { object_type: 'INVOICE', object_id: invoiceId, offset: { page_number: 1, page_limit: 100 } });
  if (res.status === 422 && codeOf(res) === 'PAYMENT_NOTFOUND') return { amount: 0, paymentId: null };
  const body = Rows.safeParse(res.body);
  if (!res.ok || !body.success) throw down('check', res);
  let amount = 0;
  let paymentId: string | null = null;
  for (const row of body.data.rows) {
    if (row.payment_status !== 'PAID') continue;
    let one: { payment_amount?: number | null; payment_currency?: string | null } = row;
    if (one.payment_amount == null) {
      // Төлөгдсөн мөрийн бүтэц баримтад дутуу бичигдсэн: дүн нь алга бол төлбөрийг өөрийг нь асууна.
      const detail = await call('GET', `/v2/payment/${encodeURIComponent(row.payment_id)}`);
      const p = Payment.safeParse(detail.body);
      if (!detail.ok || !p.success) throw down('payment', detail);
      if (p.data.payment_status !== 'PAID' || (p.data.object_id && p.data.object_id !== invoiceId)) continue;
      one = p.data;
    }
    if ((one.payment_currency ?? 'MNT') !== 'MNT') continue;
    amount += one.payment_amount ?? 0;
    paymentId ??= row.payment_id;
  }
  return { amount, paymentId };
}

/** Нэхэмжлэхийг хаана: дараа нь хүн хуучин QR-аар төлж мөнгө нь төөрөхгүй. */
export async function cancelInvoice(invoiceId: string): Promise<'cancelled' | 'paid'> {
  const res = await call('DELETE', `/v2/invoice/${encodeURIComponent(invoiceId)}`);
  if (res.ok) return 'cancelled';
  const code = codeOf(res);
  if (code === 'INVOICE_PAID') return 'paid';
  if (code === 'INVOICE_ALREADY_CANCELED' || code === 'INVOICE_NOTFOUND') return 'cancelled';
  throw down('cancel', res);
}
