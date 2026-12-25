import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Локал хаяг, хуурамч түлхүүр: жинхэнэ тохиргоо тестэд нөлөөлөхгүй.
  for (const k of Object.keys(process.env)) if (/^(FB_|QPAY_|BANK_|MESSENGER_)/.test(k)) delete process.env[k];
  Object.assign(process.env, {
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000', BETTER_AUTH_SECRET: 'zuvhun-testiin-nuuts-ug-0123456789',
    QPAY_CLIENT_ID: 'test', QPAY_CLIENT_SECRET: 'test', QPAY_INVOICE_CODE: 'TEST_INVOICE',
    BANK_NAME: 'Тест банк', BANK_ACCOUNT: '0000000000', BANK_OWNER: 'Тест',
  });
});

import { GET, POST } from '@/app/api/qpay/callback/route';
import { closeDb, db, useMemoryDb } from '@/db';
import { boosts, listings, notifications, orders, settings, type Listing, type User } from '@/db/schema';
import { sign } from '@/server/env';
import { createListing, getListing, publishListing, setListingState } from '@/server/listings/service';
import { setSetting } from '@/server/settings';
import {
  cancelOrder, checkPayment, confirmBank, createOrder, grantVip, markPaid, orderFor, payMethods, payTest, refundOrder, settleMissed,
  vipOffers, vipStarted,
} from '@/server/orders';
import { car, makePhotos, makeUser } from './helpers';

const DAY = 86_400_000;
let seller: User;
let other: User;
let admin: User;
let listing: Listing;
let made = 0;

/** Хуурамч QPay. Өөр хаяг руу хандвал тест унана. */
const qpay = { paid: [] as { payment_id: string; payment_status: string; payment_amount: string; payment_currency: string }[], checks: 0, invoices: [] as Record<string, unknown>[], down: false };
const pay = (amount: number, id = 'P1', status = 'PAID') => qpay.paid.push({ payment_id: id, payment_status: status, payment_amount: String(amount), payment_currency: 'MNT' });

beforeAll(useMemoryDb);
afterAll(closeDb);
beforeEach(async () => {
  await db.delete(boosts);
  await db.delete(orders);
  await db.delete(listings);
  seller = await makeUser();
  other = await makeUser();
  admin = await makeUser({ role: 'admin' });
  listing = await live(5);
  Object.assign(qpay, { paid: [], checks: 0, invoices: [], down: false });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    if (u.host !== 'merchant.qpay.mn') throw new Error(`Тестээс гадагш хандлаа: ${u.host}`);
    if (qpay.down) return Response.json({ message: 'ERROR' }, { status: 500 });
    if (u.pathname === '/v2/auth/token') return Response.json({ access_token: 'tok', expires_in: Math.floor(Date.now() / 1000) + 3600 });
    if (u.pathname === '/v2/invoice') {
      qpay.invoices.push(JSON.parse(String(init?.body)));
      return Response.json({ invoice_id: `INV${qpay.invoices.length}`, qr_text: 'qr', qr_image: 'AAAA', urls: [
        { name: 'Khan bank', description: 'Хаан банк', logo: 'https://qpay.mn/x.png', link: 'khanbank://q?qPay_QRcode=1' }, { name: 'bad', link: 'javascript:alert(1)' },
      ] });
    }
    if (u.pathname === '/v2/payment/check') { qpay.checks++; return Response.json({ count: qpay.paid.length, rows: qpay.paid }); }
    if (init?.method === 'DELETE') return Response.json({});
    throw new Error(`Танихгүй дуудлага: ${u.pathname}`);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

async function live(photos: number, u = seller): Promise<Listing> {
  const l = await createListing({ userId: u.id }, car({ photos: await makePhotos(u.id, photos), year: 2012 - (++made % 8), mileage: 100_000 + made * 7_000 }));
  return publishListing(u, l.id, { consent: true });
}
const callback = (order: number, t = sign('qpay-callback', String(order)), handler = GET) =>
  handler(new Request(`http://localhost:3000/api/qpay/callback?order=${order}&t=${encodeURIComponent(t)}`, { method: handler === POST ? 'POST' : 'GET' }));
const boostCount = async () => (await db.select().from(boosts)).length;

describe('захиалга', () => {
  it('үнэ, хоног, Facebook-ийн дүн зөвхөн серверийн багцаас', async () => {
    // Клиентээс илүү талбар явуулсан ч хэрэгсэхгүй.
    const forged = [seller, listing.id, 'vip7', 'test', { amount: 1, price: 1, adBudget: 9_000_000 }] as unknown as Parameters<typeof createOrder>;
    expect(await createOrder(...forged)).toMatchObject({ amount: 79_000, adBudget: 63_000, days: 7, status: 'pending' });
    await expect(createOrder(seller, listing.id, 'vip-unegui', 'test')).rejects.toMatchObject({ status: 422 });
  });

  it('Facebook түгээлт хаалттай, эсвэл сарын дүн дүүрсэн бол тэр мөнгийг авахгүй', async () => {
    const boost = { enabled: true, monthlyCap: 100_000, usdRate: 3_600 };
    await setSetting('boost', boost);
    // 14 хоногийн багцын 126,000 нь 100,000-д багтахгүй.
    expect((await vipOffers()).map((p) => [p.price, p.adBudget])).toEqual([[39_000, 27_000], [79_000, 63_000], [23_000, 0]]);
    await setSetting('boost', { ...boost, enabled: false });
    const order = await createOrder(seller, listing.id, 'vip7', 'test');
    expect(order).toMatchObject({ amount: 16_000, adBudget: 0, days: 7 });
    await payTest(seller, order.id);
    expect(await boostCount()).toBe(0);
    await db.delete(settings);
  });

  it('өөр хүний зар, өөр хүний захиалгад хүрэхгүй', async () => {
    await expect(createOrder(other, listing.id, 'vip7', 'test')).rejects.toMatchObject({ status: expect.toSatisfy((s) => s === 403 || s === 404) });
    const order = await createOrder(seller, listing.id, 'vip7', 'test');
    for (const run of [() => orderFor(other, order.id), () => payTest(other, order.id), () => cancelOrder(other, order.id), () => checkPayment(other, order.id), () => orderFor(seller, 999_999)]) {
      await expect(run()).rejects.toMatchObject({ status: 404 });
    }
    expect(await orderFor(admin, order.id)).toMatchObject({ id: order.id });
  });

  it('5-аас цөөн зурагтай, идэвхгүй зарыг авахгүй', async () => {
    await expect(createOrder(seller, (await live(4)).id, 'vip7', 'test')).rejects.toMatchObject({ status: 422 });
    await setListingState(seller, listing.id, 'sold');
    await expect(createOrder(seller, listing.id, 'vip7', 'test')).rejects.toMatchObject({ status: 409 });
  });

  it('товчийг зэрэг хоёр дарахад нэг захиалга, нэг нэхэмжлэх', async () => {
    const [a, b] = await Promise.all([createOrder(seller, listing.id, 'vip7', 'qpay'), createOrder(seller, listing.id, 'vip7', 'qpay')]);
    expect(a.id).toBe(b.id);
    expect(qpay.invoices).toHaveLength(1);
  });
});

describe('туршилтын төлбөр', () => {
  it('VIP, Facebook-ийн мөр нэг л удаа үүснэ', async () => {
    expect(payMethods()).toEqual(['qpay', 'bank', 'test']);
    const order = await createOrder(seller, listing.id, 'vip7', 'test');
    const results = await Promise.allSettled([payTest(seller, order.id), payTest(seller, order.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const l = (await getListing(listing.id))!;
    expect(Math.round((l.vipUntil!.getTime() - Date.now()) / DAY)).toBe(7);
    expect(await db.select().from(boosts)).toMatchObject([{ orderId: order.id, budget: 63_000, days: 7, status: 'queued' }]);
    expect(await markPaid(order.id, 'x', null)).toBe(false);
  });

  it('өөр аргаар үүсгэсэн захиалгыг туршилтаар төлөхгүй', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'bank');
    await expect(payTest(seller, order.id)).rejects.toMatchObject({ status: 403 });
  });
});

describe('QPay', () => {
  it('нэхэмжлэхэд серверийн дүн явж, аюултай холбоос хаягдана', async () => {
    const order = await createOrder(seller, listing.id, 'vip3', 'qpay');
    expect(qpay.invoices[0]).toMatchObject({ amount: 39_000, sender_invoice_no: order.code });
    expect(order.payLinks.map((p) => p.link)).toEqual(['khanbank://q?qPay_QRcode=1']);
  });

  it('давхар callback VIP-ийг нэг л удаа сунгана', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'qpay');
    pay(79_000);
    const all = await Promise.all([callback(order.id), callback(order.id, undefined, POST), callback(order.id)]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect((await callback(order.id)).status).toBe(200);
    expect(Math.round(((await getListing(listing.id))!.vipUntil!.getTime() - Date.now()) / DAY)).toBe(7);
    expect(await boostCount()).toBe(1);
    expect(await orderFor(seller, order.id)).toMatchObject({ status: 'paid', paymentId: 'P1' });
  });

  it('хуурамч гарын үсэгт QPay-ээс ч асуухгүй', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'qpay');
    const second = await createOrder(seller, listing.id, 'vip3', 'qpay');
    pay(79_000);
    for (const t of ['', 'x', sign('qpay-callback', String(second.id)), sign('other', String(order.id))]) expect((await callback(order.id, t)).status).toBe(403);
    expect(qpay.checks).toBe(0);
    expect(await orderFor(seller, order.id)).toMatchObject({ status: 'pending' });
  });

  it('дутуу дүн, төлөгдөөгүй мөр VIP болгохгүй, ажилтанд мэдэгдэнэ', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'qpay');
    pay(79_000, 'P0', 'FAILED');
    expect(await checkPayment(seller, order.id)).toBe(false);
    pay(78_999);
    expect((await callback(order.id)).status).toBe(200);
    expect(await orderFor(seller, order.id)).toMatchObject({ status: 'pending' });
    expect(await boostCount()).toBe(0);
    const notes = await db.select().from(notifications).where(eq(notifications.userId, admin.id));
    expect(notes.filter((n) => n.title.includes('дутуу'))).toHaveLength(1);
  });

  it('нэг төлбөрийг хоёр захиалгад тооцохгүй', async () => {
    const a = await createOrder(seller, listing.id, 'vip7', 'qpay');
    const b = await createOrder(seller, listing.id, 'vip3', 'qpay');
    pay(79_000);
    await callback(a.id);
    await expect(checkPayment(seller, b.id)).rejects.toMatchObject({ status: 409 });
    expect(await boostCount()).toBe(1);
  });

  it('QPay-ийн мэдэгдэл алдагдсан ч өөрөө шалгаж VIP-ийг эхлүүлнэ', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'qpay');
    pay(order.amount, 'P7');
    expect(await settleMissed()).toEqual({ checked: 0, paid: 0 });
    const age = (minutes: number) => db.update(orders).set({ createdAt: new Date(Date.now() - minutes * 60_000) }).where(eq(orders.id, order.id));
    qpay.down = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await age(12);
    expect(await settleMissed()).toEqual({ checked: 1, paid: 0 });
    vi.restoreAllMocks();
    qpay.down = false;
    // Дундын хугацаанд дахин дахин асуухгүй.
    await age(30);
    expect(await settleMissed()).toEqual({ checked: 0, paid: 0 });
    await age(62);
    expect(await settleMissed()).toEqual({ checked: 1, paid: 1 });
    expect(await orderFor(seller, order.id)).toMatchObject({ status: 'paid' });
    expect(await vipStarted(order.id)).toBe(true);
  });

  it('QPay унасан үед амжилттай гэж хариулахгүй; шалгах нь минутад 4', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'qpay');
    qpay.down = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await callback(order.id)).status).toBe(503);
    qpay.down = false;
    for (let i = 0; i < 4; i++) expect(await checkPayment(seller, order.id)).toBe(false);
    await expect(checkPayment(seller, order.id)).rejects.toMatchObject({ status: 429 });
  });
});

describe('банк, админ', () => {
  it('зөвхөн админ батална, нэг гүйлгээ нэг захиалгад', async () => {
    const a = await createOrder(seller, listing.id, 'vip7', 'bank');
    const b = await createOrder(seller, listing.id, 'vip3', 'bank');
    await expect(confirmBank(seller, a.id, 'TX1')).rejects.toMatchObject({ status: 403 });
    await confirmBank(admin, a.id, 'TX1');
    await expect(confirmBank(admin, b.id, ' tx1 ')).rejects.toMatchObject({ status: 409 });
    expect(await boostCount()).toBe(1);
  });

  it('буцаахад үлдсэн VIP, Facebook зар зогсоно', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'bank');
    await confirmBank(admin, order.id, 'TX2');
    await expect(refundOrder(seller, order.id, 'x')).rejects.toMatchObject({ status: 403 });
    await refundOrder(admin, order.id, 'Дансаар буцаасан');
    expect(await orderFor(seller, order.id)).toMatchObject({ status: 'refunded' });
    expect((await getListing(listing.id))!.vipUntil?.getTime() ?? 0).toBeLessThanOrEqual(Date.now() + 1000);
    expect(await db.select().from(boosts)).toMatchObject([{ status: 'paused' }]);
    await expect(refundOrder(admin, order.id, 'дахин')).rejects.toMatchObject({ status: 409 });
  });

  it('буулгасан зарын мөнгийг буцаахад зөвхөн тэр захиалгын хоног хасагдана', async () => {
    const first = await createOrder(seller, listing.id, 'vip3', 'bank');
    await confirmBank(admin, first.id, 'TX5');
    const second = await createOrder(seller, listing.id, 'vip7', 'bank');
    await confirmBank(admin, second.id, 'TX6');
    await setListingState(seller, listing.id, 'archive');
    await refundOrder(admin, second.id, 'Дансаар буцаасан');
    const left = ((await getListing(listing.id))!.vipUntil!.getTime() - Date.now()) / DAY;
    expect(left).toBeGreaterThan(2.9);
    expect(left).toBeLessThan(3.1);
  });

  it('VIP хоног зарын хугацаанаас урт байвал зар нь хамт сунгагдана', async () => {
    await db.update(listings).set({ expiresAt: new Date(Date.now() + 2 * DAY) }).where(eq(listings.id, listing.id));
    await grantVip(admin, listing.id, 7, 0);
    const l = (await getListing(listing.id))!;
    expect(l.expiresAt!.getTime()).toBeGreaterThanOrEqual(l.vipUntil!.getTime());
  });

  it('төлсний дараа зар зарагдсан байвал VIP биш, хоёр талд мэдэгдэнэ', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'bank');
    await setListingState(seller, listing.id, 'sold');
    await confirmBank(admin, order.id, 'TX3');
    expect(await vipStarted(order.id)).toBe(false);
    expect(await boostCount()).toBe(0);
    expect((await db.select().from(notifications).where(eq(notifications.userId, admin.id))).some((n) => n.title.includes(order.code))).toBe(true);
  });

  it('цуцалсан захиалга төлөгдөхгүй; үнэгүй VIP-ийг зөвхөн админ өгнө', async () => {
    const order = await createOrder(seller, listing.id, 'vip7', 'test');
    await cancelOrder(seller, order.id);
    await expect(payTest(seller, order.id)).rejects.toMatchObject({ status: 409 });
    await expect(grantVip(seller, listing.id, 7, 0)).rejects.toMatchObject({ status: 403 });
    await grantVip(admin, listing.id, 3, 0);
    expect((await getListing(listing.id))!.vipUntil!.getTime()).toBeGreaterThan(Date.now() + 2 * DAY);
    expect(await boostCount()).toBe(0);
  });
});
