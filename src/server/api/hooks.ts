import 'server-only';
import { randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { and, count, desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { db } from '@/db';
import { webhooks, type WebhookEvent } from '@/db/schema';
import { isLocal } from '../env';
import { AppError, notFound } from '../errors';
import { audit } from '../events';
import { isPrivateAddress } from '../safe-fetch';
import type { webhookNewOut, webhookOut } from './schema';

export const MAX_HOOKS = 10;

/** Бүртгэх үед илт буруу хаягийг буцаана. Жинхэнэ хамгаалалт нь илгээх агшинд, safeFetch дотор. */
function checkUrl(raw: string): string {
  const bad = (why: string) => new AppError(`url: ${why}`, 422, { url: why });
  if (!URL.canParse(raw)) throw bad('Хаяг буруу байна');
  const url = new URL(raw);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const local = host === 'localhost' || host === '127.0.0.1';
  if (local && isLocal && /^https?:$/.test(url.protocol)) return url.href;
  if (url.protocol !== 'https:') throw bad('https хаяг байна');
  if (url.username || url.password) throw bad('Хаягт нэр, нууц үг бичихгүй');
  if (isIP(host) ? isPrivateAddress(host) : !host.includes('.') || /\.(?:local|internal|localhost|lan|home)$/.test(host)) throw bad('Дотоод сүлжээний хаяг байж болохгүй');
  return url.href;
}

type Row = typeof webhooks.$inferSelect;
const show = (w: Row): z.output<typeof webhookOut> => ({ id: w.id, url: w.url, events: w.events, active: w.active, createdAt: w.createdAt.toISOString() });

export async function listHooks(userId: string): Promise<z.output<typeof webhookOut>[]> {
  return (await db.select().from(webhooks).where(eq(webhooks.userId, userId)).orderBy(desc(webhooks.id))).map(show);
}

/** Нууцыг зөвхөн энд нэг удаа буцаана. */
export async function createHook(userId: string, input: { url: string; events: WebhookEvent[] }): Promise<z.output<typeof webhookNewOut>> {
  const url = checkUrl(input.url);
  const [mine] = await db.select({ n: count() }).from(webhooks).where(eq(webhooks.userId, userId));
  if (mine.n >= MAX_HOOKS) throw new AppError(`${MAX_HOOKS} хүртэл webhook нэмж болно.`, 409);
  const secret = `whsec_${randomBytes(24).toString('hex')}`;
  const [row] = await db.insert(webhooks).values({ userId, url, events: [...new Set(input.events)], secret }).returning();
  await audit(userId, 'webhook.create', `webhook:${row.id}`, { host: new URL(url).host });
  return { ...show(row), secret };
}

export async function deleteHook(userId: string, id: number): Promise<void> {
  const [row] = await db.delete(webhooks).where(and(eq(webhooks.id, id), eq(webhooks.userId, userId))).returning({ id: webhooks.id });
  if (!row) throw notFound('Webhook');
  await audit(userId, 'webhook.delete', `webhook:${id}`);
}

/** Олон удаа алдаад зогссон хаягийг эзэн нь зассаныхаа дараа дахин асаана. */
export async function resumeHook(userId: string, id: number): Promise<void> {
  const [row] = await db.update(webhooks).set({ active: true, failures: 0 }).where(and(eq(webhooks.id, id), eq(webhooks.userId, userId))).returning({ id: webhooks.id });
  if (!row) throw notFound('Webhook');
}
