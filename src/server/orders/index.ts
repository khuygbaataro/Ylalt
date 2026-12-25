import 'server-only';
import { randomInt } from 'node:crypto';
import { and, asc, eq, gt, gte, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm';
import { absoluteUrl } from '@/config/site';
import { db, type Tx } from '@/db';
import { auditLog, boosts, listings, orders, type Order, type PayMethod, type User } from '@/db/schema';
import { formatPriceFull } from '@/domain/format';
import { isId } from '@/lib/listing';
import { adRoom, stopBoost, WHY } from '../boost';
import { connected, localTrial, sameText, sign } from '../env';
import { AppError, forbidden, notFound } from '../errors';
import { audit, notify } from '../events';
import { limit } from '../limits';
import { hasVipDays, hrefOf, listingTitle } from '../listings/card';
import { cutVip, extendVip, ownListing } from '../listings/service';
import { logError } from '../log';
import { cancelInvoice, createInvoice, paidOf } from '../payments/qpay';
import { getSetting, type VipPlan } from '../settings';
import { notifyStaff } from './staff';

/** VIP захиалга ба төлөлт. Үнэ, хоног зөвхөн серверийн тохиргооноос. Нэг төлбөр нэг л удаа VIP болгоно. */

export const VIP_MIN_PHOTOS = 5;
const DAY = 86_400_000;

/** Холбогдсон төлбөрийн аргууд, эхнийх нь анхдагч. Туршилт нь зөвхөн энэ компьютер дээр. */
export const payMethods = (): PayMethod[] => [
  ...(connected.qpay() ? ['qpay' as const] : []),
  ...(connected.bank() ? ['bank' as const] : []),
  ...(localTrial() ? ['test' as const] : []),
];

/** Одоо зарж болох багцууд. Facebook түгээлт нээгдээгүй, эсвэл сарын дүн дүүрсэн бол тэр хэсгийн мөнгийг үнээс хасна. */
export async function vipOffers(): Promise<VipPlan[]> {
  const [plans, room] = await Promise.all([getSetting('vipPlans'), adRoom()]);
  return plans.map((p) => (p.adBudget <= room ? p : { ...p, price: p.price - p.adBudget, adBudget: 0 }));
}

const onlyAdmin = (u: User) => { if (u.role !== 'admin') throw forbidden(); };

// 0/O, 1/I/L төөрөгдөхгүй. Зураасгүй: QPay дугаарт тусгай тэмдэгт авдаггүй.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => `YL${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`;

export async function createOrder(actor: User, listingId: number, planId: string, method: PayMethod): Promise<Order> {
  const l = await ownListing(actor, listingId);
  if (l.status !== 'active') throw new AppError('Зар идэвхтэй болсны дараа VIP болгоно.', 409);
  if (l.photos.length < VIP_MIN_PHOTOS) {
    throw new AppError(`VIP зард ${VIP_MIN_PHOTOS}-аас доошгүй зураг хэрэгтэй. Одоо ${l.photos.length} байна.`, 422, { photos: 'Зураг нэмнэ үү' });
  }
  const plan = (await vipOffers()).find((p) => p.id === planId);
  if (!plan) throw new AppError('Энэ багц алга. Хуудсаа дахин ачаалаад сонгоно уу.', 422);
  if (!payMethods().includes(method)) throw new AppError('Энэ төлбөрийн арга одоогоор нээгдээгүй байна.', 422);
  await limit(`order:${actor.id}`, 30, 3600);

  const { order, fresh } = await db.transaction(async (tx) => {
    // Товчийг хоёр дарсан ч нэг захиалга үүсгэхийн тулд зарын мөрийг түгжинэ.
    await tx.select({ id: listings.id }).from(listings).where(eq(listings.id, l.id)).for('update');
    const [same] = await tx.select().from(orders).where(and(
      eq(orders.userId, actor.id), eq(orders.listingId, l.id), eq(orders.status, 'pending'), eq(orders.plan, plan.id), eq(orders.method, method),
      eq(orders.amount, plan.price), eq(orders.adBudget, plan.adBudget), eq(orders.days, plan.days), gte(orders.createdAt, new Date(Date.now() - DAY)),
    )).limit(1);
    if (same) return { order: same, fresh: false };
    for (let i = 0; i < 5; i++) {
      const [row] = await tx.insert(orders).values({
        code: newCode(), userId: actor.id, listingId: l.id, plan: plan.id, days: plan.days, amount: plan.price, adBudget: plan.adBudget, method,
      }).onConflictDoNothing().returning();
      if (row) return { order: row, fresh: true };
    }
    throw new AppError('Захиалга үүссэнгүй. Дахин оролдоно уу.', 503);
  });
  if (!fresh || method !== 'qpay') return order;

  try {
    const invoice = await createInvoice({
      code: order.code, receiver: String(order.id), description: `VIP ${order.code}`, amount: order.amount,
      callbackUrl: absoluteUrl(`/api/qpay/callback?order=${order.id}&t=${callbackSign(order.id)}`),
    });
    const [row] = await db.update(orders).set(invoice).where(eq(orders.id, order.id)).returning();
    return row;
  } catch (e) {
    // QR-ыг нь хэн ч хараагүй захиалга: хааж, дараагийн оролдлогод шинэ дугаар өгнө.
    await db.update(orders).set({ status: 'cancelled' }).where(and(eq(orders.id, order.id), eq(orders.status, 'pending')));
    throw e;
  }
}

export async function orderFor(actor: User, id: number): Promise<Order> {
  const [row] = isId(id) ? await db.select().from(orders).where(eq(orders.id, id)) : [];
  // Өөр хүний захиалга байгаа эсэхийг ч хэлэхгүй.
  if (!row || (row.userId !== actor.id && actor.role !== 'admin')) throw notFound('Захиалга');
  return row;
}

const writeAudit = (tx: Tx, actorId: string | null, action: string, target: string, data: Record<string, unknown>) =>
  tx.insert(auditLog).values({ actorId, action, target, data });

/** pending → paid яг нэг удаа. VIP, boost нь нэг transaction-д тул хагас идэвхжихгүй. */
export async function markPaid(orderId: number, paymentId: string | null, by: string | null): Promise<boolean> {
  const done = await db.transaction(async (tx) => {
    if (paymentId) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${paymentId}))`);
      const [used] = await tx.select({ code: orders.code }).from(orders).where(and(eq(orders.paymentId, paymentId), ne(orders.id, orderId))).limit(1);
      if (used) throw new AppError(`Энэ төлбөрийг ${used.code} захиалгад аль хэдийн тооцсон.`, 409);
    }
    const [order] = await tx.update(orders).set({ status: 'paid', paymentId, paidAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, 'pending'))).returning();
    if (!order) return null;
    const listing = order.listingId ? await extendVip(tx, order.listingId, order.days) : null;
    if (listing && order.adBudget > 0) {
      await tx.insert(boosts).values({
        orderId: order.id, listingId: listing.id, budget: order.adBudget, days: order.days, landingUrl: absoluteUrl(hrefOf(listing)),
      });
    }
    await writeAudit(tx, by, 'order.paid', `order:${order.id}`, { amount: order.amount, method: order.method, paymentId, vip: !!listing });
    return { order, listing };
  });
  if (!done) return false;
  const { order, listing } = done;
  if (listing) {
    await notify(order.userId, { title: `${listingTitle(listing)} зар VIP боллоо`, body: `${order.days} хоног VIP байна.`, href: `/vip/${listing.id}` });
  } else {
    await notify(order.userId, {
      title: 'Төлбөр орсон ч VIP эхэлсэнгүй', body: 'Зар идэвхгүй байна. Мөнгөө буцааж авах, эсвэл өөр зард шилжүүлэх талаар бидэнтэй холбогдоно уу.', href: `/tolbor/${order.id}`,
    });
    await notifyStaff({ title: `${order.code}: төлөгдсөн ч зар идэвхгүй`, body: `${formatPriceFull(order.amount)} буцаах эсвэл шилжүүлэх хэрэгтэй.`, href: '/admin/tolbor' });
  }
  return true;
}

/** Мөнгө орох үед зар идэвхтэй байж, VIP нь эхэлсэн эсэх. */
export async function vipStarted(orderId: number): Promise<boolean> {
  const [row] = await db.select({ data: auditLog.data }).from(auditLog)
    .where(and(eq(auditLog.target, `order:${orderId}`), eq(auditLog.action, 'order.paid'))).limit(1);
  return row?.data.vip === true;
}

const callbackSign = (orderId: number) => sign('qpay-callback', String(orderId));

/** QPay-ээс бодит дүнг асууж, хүрсэн бол л төлөгдсөн гэж тооцно. */
async function settle(order: Order): Promise<boolean> {
  if (order.status !== 'pending') return order.status === 'paid';
  if (order.method !== 'qpay' || !order.invoiceId) return false;
  const paid = await paidOf(order.invoiceId);
  if (!paid.paymentId) return false;
  if (paid.amount < order.amount) {
    await notifyStaff({
      title: `${order.code}: дутуу төлбөр`, body: `${formatPriceFull(order.amount)}-өөс ${formatPriceFull(paid.amount)} орсон.`, href: '/admin/tolbor',
    }, `short:${order.id}`);
    return false;
  }
  await markPaid(order.id, paid.paymentId, null);
  return true;
}

/** QPay-ийн дуудлага. Гарын үсэг таарсан ч агуулгад нь итгэхгүй. false = манай захиалга биш. */
export async function qpayCallback(orderId: number, t: string): Promise<boolean> {
  if (!isId(orderId) || !sameText(t, callbackSign(orderId))) return false;
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return false;
  await settle(order);
  return true;
}

/** Захиалснаас хойш хэдэн минутад дахин асуух вэ. QPay давтан асуухыг хориглодог тул цөөхөн. */
const LOOK_AGAIN = [10, 60, 360, 1380];

/** QPay-ийн дуудлага алдагдсан (манай сервер унтарсан, сүлжээ тасарсан) төлбөрийг өөрсдөө олно. */
export async function settleMissed(): Promise<{ checked: number; paid: number }> {
  const out = { checked: 0, paid: 0 };
  if (!connected.qpay()) return out;
  const ago = (minutes: number) => sql`now() - make_interval(mins => ${minutes})`;
  const due = or(...LOOK_AGAIN.map((m) => and(lte(orders.createdAt, ago(m)), gt(orders.createdAt, ago(m + 11)))));
  const waiting = await db.select().from(orders)
    .where(and(eq(orders.status, 'pending'), eq(orders.method, 'qpay'), isNotNull(orders.invoiceId), due)).limit(100);
  for (const order of waiting) {
    out.checked++;
    if (await settle(order).catch((e: unknown) => { logError(`qpay ${order.code}`, e); return false; })) out.paid++;
  }
  return out;
}

/** Хэрэглэгч «Төлбөр шалгах» дарахад. QPay давтан асуухыг хориглодог тул минутад 4. */
export async function checkPayment(actor: User, orderId: number): Promise<boolean> {
  const order = await orderFor(actor, orderId);
  await limit(`pay-check:${order.id}`, 4, 60);
  return settle(order);
}

/** Мөнгө хөдлөхгүй туршилтын төлбөр. */
export async function payTest(actor: User, orderId: number): Promise<void> {
  const order = await orderFor(actor, orderId);
  if (order.method !== 'test' || !payMethods().includes('test')) throw forbidden();
  if (!(await markPaid(order.id, `test:${order.code}`, actor.id))) throw new AppError('Энэ захиалга аль хэдийн хаагдсан байна.', 409);
}

export async function confirmBank(admin: User, orderId: number, reference: string): Promise<void> {
  onlyAdmin(admin);
  const order = await orderFor(admin, orderId);
  const ref = reference.trim().toUpperCase().slice(0, 100);
  if (order.method !== 'bank') throw new AppError('Энэ захиалга банкны шилжүүлэг биш.', 409);
  if (!ref) throw new AppError('Банкны гүйлгээний дугаарыг бичнэ үү.', 422, { reference: 'Гүйлгээний дугаар' });
  if (!(await markPaid(order.id, `bank:${ref}`, admin.id))) throw new AppError('Энэ захиалга аль хэдийн хаагдсан байна.', 409);
}

export async function cancelOrder(actor: User, orderId: number): Promise<void> {
  const order = await orderFor(actor, orderId);
  if (order.status !== 'pending') throw new AppError('Энэ захиалга аль хэдийн хаагдсан байна.', 409);
  if (order.method === 'qpay' && order.invoiceId && connected.qpay() && (await cancelInvoice(order.invoiceId)) === 'paid') {
    await settle(order);
    throw new AppError('Төлбөр аль хэдийн орсон байна. Хуудсаа дахин ачаална уу.', 409);
  }
  const [row] = await db.update(orders).set({ status: 'cancelled' }).where(and(eq(orders.id, order.id), eq(orders.status, 'pending'))).returning();
  if (!row) throw new AppError('Энэ захиалга аль хэдийн хаагдсан байна.', 409);
  await audit(actor.id, 'order.cancel', `order:${order.id}`);
}

/** Төлбөргүй VIP. Захиалга үүсэхгүй, audit-д хэн өгсөн нь үлдэнэ. */
export async function grantVip(admin: User, listingId: number, days: number, adBudget: number): Promise<void> {
  onlyAdmin(admin);
  if (!Number.isInteger(days) || days < 1 || days > 60) throw new AppError('Хоног 1–60 байна.', 422, { days: '1–60 хоног' });
  if (!Number.isInteger(adBudget) || adBudget < 0 || adBudget > 10_000_000) throw new AppError('Facebook-ийн дүн 0–10 сая байна.', 422, { adBudget: '0–10 сая' });
  const listing = await db.transaction(async (tx) => {
    const l = await extendVip(tx, listingId, days);
    if (!l) throw new AppError('Зөвхөн идэвхтэй зарыг VIP болгоно.', 409);
    if (adBudget) await tx.insert(boosts).values({ listingId: l.id, budget: adBudget, days, landingUrl: absoluteUrl(hrefOf(l)) });
    await writeAudit(tx, admin.id, 'vip.grant', `listing:${l.id}`, { days, adBudget });
    return l;
  });
  await notify(listing.userId, { title: `${listingTitle(listing)} зар VIP боллоо`, body: `${days} хоног VIP байна.`, href: `/vip/${listing.id}` });
}

/** Мөнгийг админ гараар буцаана, энд тэмдэглэнэ. Үлдсэн VIP хоног, Facebook зарыг зогсооно. */
export async function refundOrder(admin: User, orderId: number, note: string): Promise<void> {
  onlyAdmin(admin);
  const text = note.trim().slice(0, 500);
  if (!text) throw new AppError('Хэзээ, яаж буцаасныг бичнэ үү.', 422, { note: 'Тайлбар бичнэ үү' });
  const order = await orderFor(admin, orderId);
  await db.transaction(async (tx) => {
    const unused = await unusedDays(tx, order);
    const [row] = await tx.update(orders).set({ status: 'refunded' }).where(and(eq(orders.id, order.id), eq(orders.status, 'paid'))).returning();
    if (!row) throw new AppError('Зөвхөн төлөгдсөн захиалгыг буцаана.', 409);
    if (row.listingId && unused) await cutVip(tx, row.listingId, unused);
    await writeAudit(tx, admin.id, 'order.refund', `order:${row.id}`, { amount: row.amount, note: text });
  });
  const running = await db.select({ id: boosts.id }).from(boosts)
    .where(and(eq(boosts.orderId, order.id), inArray(boosts.status, ['queued', 'dry_run', 'active'])));
  let stuck: unknown = null;
  for (const b of running) await stopBoost(b.id, WHY.refunded, admin.id).catch((e: unknown) => { stuck = e; });
  await notify(order.userId, { title: `${order.code} захиалгын мөнгийг буцаалаа`, body: `${formatPriceFull(order.amount)}. VIP зогссон.`, href: `/tolbor/${order.id}` });
  if (stuck) throw stuck; // Буцаалт тэмдэглэгдсэн. Facebook-ийг админ гараар зогсоох хэрэгтэйг хэлнэ.
}

/** Энэ захиалгын ашиглаагүй үлдсэн хоног: өөр захиалгаар авсан хоногийг хасахгүй. */
async function unusedDays(tx: Tx, order: Order): Promise<number> {
  if (!order.listingId) return 0;
  const [l] = await tx.select().from(listings).where(eq(listings.id, order.listingId)).for('update');
  if (!l?.vipUntil || !hasVipDays(l)) return 0;
  const paid = await tx.select().from(orders)
    .where(and(eq(orders.listingId, l.id), eq(orders.status, 'paid'), isNotNull(orders.paidAt))).orderBy(asc(orders.paidAt), asc(orders.id));
  let end = 0;
  for (const o of paid) {
    const start = Math.max(end, o.paidAt!.getTime());
    end = start + o.days * DAY;
    if (o.id === order.id) return Math.max(0, Math.ceil((Math.min(end, l.vipUntil.getTime()) - Math.max(start, Date.now())) / DAY));
  }
  return 0;
}
