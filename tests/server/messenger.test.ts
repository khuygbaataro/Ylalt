import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, db, useMemoryDb } from '@/db';
import { aiThreads, listings, messengerMessages, messengerThreads, uploads } from '@/db/schema';
import { readToken } from '@/server/env';
import { claimDraft, createListing, getListing, publishListing } from '@/server/listings/service';
import { handleEvent } from '@/server/messenger/bot';
import { eventsOf, setupMessenger, toGraph, validSignature } from '@/server/messenger/facebook';
import type { InEvent, OutMessage } from '@/server/messenger/types';
import { car, makePhotos, makeUser } from './helpers';

beforeAll(async () => {
  await useMemoryDb();
  for (const [i, v] of [{ model: 'Prius 41', price: 23_800_000 }, { model: 'Aqua', price: 17_800_000, year: 2014 }, { model: 'Prius 30', price: 19_500_000, year: 2011 }].entries()) {
    const u = await makeUser();
    const l = await createListing({ userId: u.id }, car({ photos: await makePhotos(u.id), phone: `9922330${i}`, ...v }));
    await publishListing(u, l.id, { consent: true });
  }
});
afterAll(closeDb);

let n = 0;
/** Нэг хүний чат: мессеж илгээж, ботын хариуг авна. */
function person(psid = String(9_000_000 + ++n)) {
  const say = async (e: string | Partial<InEvent>) => {
    const out: OutMessage[] = [];
    await handleEvent({ psid, ...(typeof e === 'string' ? { text: e } : e) }, (m) => { out.push(m); });
    return { out, text: out.map((m) => m.text ?? '').join('\n'), last: out.at(-1) };
  };
  return { psid, say, thread: async () => (await db.select().from(messengerThreads).where(eq(messengerThreads.psid, psid)))[0] };
}
const shots = async (count: number) => {
  const rows = await db.insert(uploads).values(Array.from({ length: count }, () => ({ key: `2026/12/m${String(++n).padStart(19, '0')}`, userId: null, width: 1200, height: 900, bytes: 1, hash: String(++n).padStart(16, '0') }))).returning();
  return rows.map((r) => ({ src: r.key, w: 1200, h: 900 }));
};

describe('чатаар зар нэмэх', () => {
  it('зураг, бичвэрийг дурын дарааллаар аваад зөвхөн дутууг асууж, ноорог үүсгэнэ', async () => {
    const p = person();
    expect((await p.say('Сайн байна уу')).last?.replies?.map((r) => r.payload)).toEqual(['SELL', 'FIND', 'HUMAN']);
    expect((await p.say({ payload: 'SELL' })).text).toContain('Приус 41');
    expect((await p.say({ photos: await shots(2) })).text).toMatch(/2 зураг авлаа[\s\S]*марк, загвар[\s\S]*1 зураг/);
    const facts = await p.say('Приус 41, 2013/2023 он, хар, буруу хүрд, 150 мянган км явсан, эмэгтэй хүн унаж байсан');
    expect(facts.text).toContain('Toyota Prius 41, 2013/2023, 150,000 км');
    expect(facts.text).toMatch(/Одоо дутуу: үнэ; 1 зураг; утасны дугаар/);
    expect((await p.say('24')).text).toContain('24 сая ₮');
    expect((await p.say({ photos: await shots(1) })).text).toContain('утасны дугаар');
    const review = await p.say('99887766');
    expect(review.last?.buttons?.map((b) => b.payload)).toEqual(['OK', 'EDIT', 'CANCEL']);
    expect(review.text).toMatch(/Үнэ: 24 сая ₮[\s\S]*Гүйлт: 150,000 км[\s\S]*Зураг: 3/);
    await p.say({ payload: 'EDIT' });
    expect((await p.say('үнэ 22.5 сая')).text).toContain('Үнэ: 22.5 сая ₮');
    const done = await p.say({ payload: 'OK' });
    const url = new URL(done.last!.buttons![0].url!);
    const id = Number(readToken('claim', url.searchParams.get('t')!));
    const l = await getListing(id);
    expect(l).toMatchObject({ status: 'draft', source: 'messenger', userId: null, make: 'toyota', year: 2013, importYear: 2023, price: 22_500_000, mileage: 150_000, phone: '99887766', steering: 'right', color: 'black' });
    expect(l!.photos).toHaveLength(3);
    expect(l!.description).toContain('эмэгтэй хүн');
    expect(l!.description).not.toContain('99887766');
    expect((await p.thread()).listingId).toBe(id);

    const [a, b] = [await makeUser({ name: 'Сараа' }), await makeUser()];
    expect(await claimDraft(a, id)).toMatchObject({ userId: a.id, contactName: 'Сараа' });
    expect((await claimDraft(a, id)).id).toBe(id);
    await expect(claimDraft(b, id)).rejects.toMatchObject({ status: 409 });
    expect((await p.thread()).userId).toBe(a.id);
    expect((await db.select().from(uploads).where(eq(uploads.key, l!.photos[0].src)))[0].userId).toBe(a.id);
  });
  it('зураг нь алга болсон бол гацахгүй, дахин зураг гуйна', async () => {
    const p = person();
    await p.say({ payload: 'SELL' });
    await p.say({ photos: await shots(3) });
    const review = await p.say('Приус 30, 2010 он, 18 сая, 200 мянган км, 99887755');
    expect(review.last?.buttons?.map((b) => b.payload)).toContain('OK');
    await db.delete(uploads).where(eq(uploads.key, ((await p.thread()).state.photos as { src: string }[])[0].src));
    expect((await p.say({ payload: 'OK' })).text).toContain('Дахин илгээнэ үү');
    expect((await p.say({ photos: await shots(3) })).last?.buttons?.map((b) => b.payload)).toContain('OK');
    expect((await p.say({ payload: 'OK' })).last?.buttons?.[0].url).toContain('/messenger/zar?t=');
  });

  it('бүх мэдээллээ нэг мессежээр бичсэн ч ойлгоно', async () => {
    const p = person();
    const r = await p.say({ text: 'zarna! prius 30 2011 on 180000km 19.5 say utas 88112233', photos: await shots(4) });
    expect(r.text).toMatch(/Toyota Prius 30, 2011 он\nҮнэ: 19.5 сая ₮\nГүйлт: 180,000 км/);
  });
  it('«болих» бүгдийг мартана', async () => {
    const p = person();
    await p.say({ photos: await shots(3) });
    await p.say('Приус 41 2013 он');
    expect((await p.say('болих')).text).toContain('болилоо');
    expect((await p.thread()).state).toMatchObject({ mode: 'idle', photos: [], said: [] });
  });
  it('«тохирно», танигдаагүй марк', async () => {
    const p = person();
    await p.say({ payload: 'SELL' });
    await p.say({ text: '2020 он 40000 км 99001122', photos: await shots(3) });
    expect((await p.say('тохирно')).text).toMatch(/марк, загвар/);
    expect((await p.say('Voyah Dream')).text).toMatch(/Voyah Dream, 2020 он\nҮнэ: тохирно/);
  });
});

describe('чатаар машин хайх', () => {
  it('карт, бүгдийг харах холбоос', async () => {
    const r = await person().say('prius 25 saya hurtel');
    const cards = r.out.flatMap((m) => m.cards ?? []);
    expect(cards).toHaveLength(2);
    expect(cards[0].url).toContain('utm_source=messenger');
    expect(cards[0].title).toMatch(/Prius.*сая ₮/);
  });
  it('60 асуултаас хойш яриаг өөрөө шинээр эхлүүлнэ', async () => {
    const p = person();
    await p.say('prius 25 saya hurtel');
    const first = (await p.thread()).state.ai as string;
    expect(first).toBeTruthy();
    await db.update(aiThreads).set({ turns: 60 }).where(eq(aiThreads.id, first));
    const r = await p.say('aqua 20 saya hurtel');
    expect(r.out.flatMap((m) => m.cards ?? []).length).toBeGreaterThan(0);
    const second = (await p.thread()).state.ai;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });
  it('зарах, хайх нь тодорхойгүй бол асууна', async () => {
    const p = person();
    const r = await p.say('Prius 41 2012 он 23.8 сая 180000 км');
    expect(r.last?.replies?.map((x) => x.payload)).toEqual(['SELL_LAST', 'FIND_LAST']);
    expect((await p.say({ payload: 'SELL_LAST' })).text).toContain('Одоо дутуу: 3 зураг; утасны дугаар');
  });
  it('хүнтэй ярих гэвэл бот чимээгүй болно', async () => {
    const p = person();
    await p.say({ payload: 'HUMAN' });
    expect((await p.say('Prius байна уу')).out).toHaveLength(0);
    expect((await p.say('бот')).text).toContain('автомат туслах');
  });
});

describe('Facebook талын хэлбэр', () => {
  const body = { object: 'page', entry: [{ messaging: [
    { sender: { id: '77' }, message: { mid: 'm1', text: 'Сайн уу' } },
    { sender: { id: '1' }, message: { mid: 'm2', text: 'өөрийн хариу', is_echo: true } },
    { sender: { id: '77' }, message: { mid: 'm3', attachments: [{ type: 'image', payload: { url: 'https://x/y.jpg' } }, { type: 'image', payload: { url: 'https://x/like.png', sticker_id: 1 } }] } },
    { sender: { id: '77' }, postback: { payload: 'SELL' } }, { sender: { id: '77' }, read: { watermark: 1 } },
  ] }] };
  it('гарын үсэг', () => {
    const raw = JSON.stringify(body);
    const good = `sha256=${createHmac('sha256', 's').update(raw).digest('hex')}`;
    expect([validSignature(raw, good, 's'), validSignature(`${raw} `, good, 's'), validSignature(raw, good, 'x'), validSignature(raw, null, 's')]).toEqual([true, false, false, false]);
  });
  it('үйл явдлыг ялгана', () => {
    expect(eventsOf(body)).toMatchObject([{ psid: '77', text: 'Сайн уу' }, { mid: 'm3', images: ['https://x/y.jpg'] }, { payload: 'SELL' }]);
    expect(eventsOf({ object: 'user' })).toEqual([]);
  });
  it('сайтын холбоосоор орсон хүнд шууд зар нэмэхийг санал болгоно', async () => {
    const from = (m: object) => eventsOf({ object: 'page', entry: [{ messaging: [{ sender: { id: '78' }, ...m }] }] });
    expect(from({ referral: { ref: 'zar', source: 'SHORTLINK', type: 'OPEN_THREAD' } })).toMatchObject([{ psid: '78', payload: 'SELL' }]);
    expect(from({ postback: { mid: 'g1', payload: 'START', referral: { ref: 'haih' } } })).toMatchObject([{ payload: 'FIND' }]);
    expect(from({ postback: { mid: 'g2', payload: 'START' } })).toMatchObject([{ payload: 'START' }]);
    expect(from({ referral: { ref: 'OTHER', source: 'ADS' } })).toEqual([]);
    expect((await person().say({ payload: 'START' })).last?.replies).toHaveLength(3);
  });
  it('Page-ийн цэсийг зөвхөн холбогдсон үед тавина', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const real = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return Response.json({ success: true });
    });
    expect(await setupMessenger()).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);
    for (const k of ['MESSENGER_PAGE_ACCESS_TOKEN', 'MESSENGER_APP_SECRET', 'MESSENGER_VERIFY_TOKEN']) vi.stubEnv(k, 'turshilt');
    vi.stubEnv('FB_PAGE_ID', '123');
    expect(await setupMessenger()).toMatchObject({ ok: true });
    expect(calls.map((c) => c.url.split('/').slice(-2).join('/'))).toEqual(['123/subscribed_apps', '123/messenger_profile']);
    expect(calls[1].body).toMatchObject({ get_started: { payload: 'START' } });
    real.mockImplementation(async () => Response.json({ error: { code: 200 } }, { status: 403 }));
    expect(await setupMessenger()).toMatchObject({ ok: false, message: expect.stringContaining('200') as string });
    real.mockRestore();
    vi.unstubAllEnvs();
  });
  it('нэг мессеж хоёр ирвэл нэг л удаа хариулна', async () => {
    const p = person();
    expect((await p.say({ mid: 'dup', text: 'Сайн уу' })).out).toHaveLength(1);
    expect((await p.say({ mid: 'dup', text: 'Сайн уу' })).out).toHaveLength(0);
    expect(await db.select().from(messengerMessages).where(eq(messengerMessages.psid, p.psid))).toHaveLength(2);
  });
  it('«Мэдээллээ устгах» гэвэл чатын түүх, ноорог үлдэхгүй', async () => {
    const p = person();
    await p.say({ photos: await shots(3) });
    await p.say('Приус 30, 2011/2020 он, 170 мянган км, 18 сая, утас 88112299');
    const url = new URL((await p.say({ payload: 'OK' })).last!.buttons![0].url!);
    const id = Number(readToken('claim', url.searchParams.get('t')!));
    expect(await getListing(id)).toMatchObject({ status: 'draft' });
    expect((await p.say('Мэдээллээ устгах')).text).toContain('устлаа');
    expect(await getListing(id)).toBeNull();
    expect(await p.thread()).toBeUndefined();
    expect(await db.select().from(messengerMessages).where(eq(messengerMessages.psid, p.psid))).toHaveLength(0);
  });
  it('уртын хязгаарт багтаана', () => {
    const long = 'а'.repeat(900);
    const g = JSON.parse(JSON.stringify([toGraph({ text: long, buttons: [{ title: long, payload: 'X' }] }), toGraph({ cards: [{ title: long, subtitle: long, url: 'https://a.mn' }] }), toGraph({ text: 'x', replies: Array.from({ length: 20 }, () => ({ title: long, payload: 'X' })) })]));
    expect(g[0].attachment.payload.text).toHaveLength(640);
    expect(g[0].attachment.payload.buttons[0].title).toHaveLength(20);
    expect(g[1].attachment.payload.elements[0].subtitle).toHaveLength(80);
    expect(g[2].quick_replies).toHaveLength(13);
  });
  it('нэвтрээгүй эзэнгүй ноорогийг өөр хүн уншихгүй', async () => {
    const l = await createListing({ userId: null }, { brand: 'Toyota', model: 'Aqua', year: 2014 }, 'messenger');
    const u = await makeUser();
    await expect(publishListing(u, l.id, { consent: true })).rejects.toMatchObject({ status: 403 });
    await db.delete(listings).where(eq(listings.id, l.id));
  });
});
