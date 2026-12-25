import 'server-only';
import { createHmac } from 'node:crypto';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '@/db';
import { webhookDeliveries, webhooks } from '@/db/schema';
import { onePublic } from './api/read';
import { AppError } from './errors';
import { notify } from './events';
import { safeFetch } from './safe-fetch';

/** Амжилтгүй бол хэдэн минутын дараа дахин оролдох вэ. Дуусвал "failed". */
export const RETRY_MINUTES = [1, 5, 30, 180, 720];
/** Дараалан ингэж олон удаа алдвал хаягийг зогсооно. */
export const MAX_FAILURES = 50;
const BATCH = 20;
const BUDGET_MS = 45_000;

type Delivery = typeof webhookDeliveries.$inferSelect;

/** Хүлээн авагч мөн ингэж тооцоод харьцуулна. t хуучирсан бол давтсан хүсэлт гэж үзнэ. */
export const signatureOf = (secret: string, body: string, t = Math.floor(Date.now() / 1000)): string =>
  `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

/**
 * Илгээх ээлж нь болсон мөрүүдийг авна. Олон сервер зэрэг ажиллахад нэг мөрийг нэг нь л авна.
 * Илгээж байгаад сервер унавал 5 минутын дараа дахин авагдана.
 */
async function claim(): Promise<Delivery[]> {
  const due = db.select({ id: webhookDeliveries.id }).from(webhookDeliveries)
    .innerJoin(webhooks, eq(webhooks.id, webhookDeliveries.webhookId))
    .where(and(eq(webhookDeliveries.status, 'pending'), lte(webhookDeliveries.nextAt, sql`now()`), eq(webhooks.active, true)))
    .orderBy(webhookDeliveries.nextAt, webhookDeliveries.id).limit(BATCH)
    .for('update', { of: webhookDeliveries, skipLocked: true });
  return db.update(webhookDeliveries)
    .set({ attempts: sql`${webhookDeliveries.attempts} + 1`, nextAt: sql`now() + interval '5 minutes'` })
    .where(sql`${webhookDeliveries.id} = any(array(${due}))`)
    .returning();
}

/** Дараалалд байгаа webhook-уудыг илгээнэ. */
export async function deliverWebhooks(): Promise<{ sent: number; failed: number }> {
  const out = { sent: 0, failed: 0 };
  const until = Date.now() + BUDGET_MS;
  while (Date.now() < until) {
    const batch = await claim();
    if (!batch.length) break;
    for (const ok of await Promise.all(batch.map(deliver))) out[ok ? 'sent' : 'failed']++;
  }
  return out;
}

/** Биеийг илгээх агшинд бүрдүүлнэ: хүлээн авагч үргэлж сүүлийн үнэ, төлвийг авна. */
async function bodyOf(d: Delivery): Promise<string> {
  const id = Number((d.payload as { listingId?: unknown }).listingId);
  const listing = await onePublic(id).catch((e) => {
    // Нуугдсан, устсан зарын мэдээллийг гаргахгүй, зөвхөн буусныг нь хэлнэ.
    if (e instanceof AppError && e.status === 404) return { id, status: 'removed' };
    throw e;
  });
  return JSON.stringify({ id: d.id, event: d.event, createdAt: d.createdAt.toISOString(), listing });
}

async function deliver(d: Delivery): Promise<boolean> {
  const [hook] = await db.select().from(webhooks).where(eq(webhooks.id, d.webhookId));
  if (!hook) return false;
  const body = await bodyOf(d);
  let code: number | null = null;
  try {
    const res = await safeFetch(hook.url, {
      method: 'POST', body, timeoutMs: 10_000, maxBytes: 64 * 1024,
      headers: {
        'content-type': 'application/json; charset=utf-8', 'x-ylalt-event': d.event, 'x-ylalt-delivery': String(d.id),
        'x-ylalt-signature': signatureOf(hook.secret, body),
      },
    });
    code = res.status;
  } catch {
    // Холбогдсонгүй, хугацаа хэтэрсэн, дотоод хаяг: бүгд амжилтгүй оролдлого.
  }
  if (code !== null && code >= 200 && code < 300) {
    await db.update(webhookDeliveries).set({ status: 'ok', responseCode: code }).where(eq(webhookDeliveries.id, d.id));
    await db.update(webhooks).set({ failures: 0 }).where(eq(webhooks.id, hook.id));
    return true;
  }
  const wait = RETRY_MINUTES[d.attempts - 1];
  await db.update(webhookDeliveries).set({
    responseCode: code, ...(wait ? { nextAt: sql`now() + make_interval(mins => ${wait})` } : { status: 'failed' as const }),
  }).where(eq(webhookDeliveries.id, d.id));
  await db.update(webhooks).set({ failures: sql`${webhooks.failures} + 1` }).where(eq(webhooks.id, hook.id));
  const [stopped] = await db.update(webhooks).set({ active: false })
    .where(and(eq(webhooks.id, hook.id), eq(webhooks.active, true), gte(webhooks.failures, MAX_FAILURES))).returning();
  if (stopped) {
    await db.update(webhookDeliveries).set({ status: 'failed' }).where(and(eq(webhookDeliveries.webhookId, hook.id), eq(webhookDeliveries.status, 'pending')));
    await notify(stopped.userId, {
      title: 'Webhook зогслоо', body: `${new URL(stopped.url).host} хаяг ${MAX_FAILURES} удаа дараалан хариу өгсөнгүй. Засаад дахин асаана уу.`, href: '/hugjuulegch',
    });
  }
  return false;
}
