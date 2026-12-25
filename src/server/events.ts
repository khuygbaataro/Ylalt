import 'server-only';
import { arrayContains, and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { auditLog, notifications, webhookDeliveries, webhooks, type WebhookEvent } from '@/db/schema';

/** Зар өөрчлөгдсөнийг webhook бүртгүүлсэн системүүдэд хүргэх дараалалд нэмнэ. Илгээлт нь src/server/webhooks.ts */
export async function emitListing(event: WebhookEvent, listingId: number): Promise<void> {
  const hooks = await db
    .select({ id: webhooks.id })
    .from(webhooks)
    .where(and(eq(webhooks.active, true), arrayContains(webhooks.events, [event])));
  if (!hooks.length) return;
  await db.insert(webhookDeliveries).values(hooks.map((h) => ({ webhookId: h.id, event, payload: { listingId } })));
}

/** Хэрэглэгчийн "Мэдэгдэл" хэсэгт бичнэ. */
export async function notify(
  userId: string | null, message: { title: string; body?: string; href?: string },
): Promise<void> {
  if (userId) await db.insert(notifications).values({ userId, ...message });
}

/** Хэн, хэзээ, юу өөрчилснийг үлдээнэ. */
export async function audit(
  actorId: string | null, action: string, target: string, data: Record<string, unknown> = {},
): Promise<void> {
  await db.insert(auditLog).values({ actorId, action, target, data });
}
