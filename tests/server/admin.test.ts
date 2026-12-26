import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { car, makePhotos, makeUser } from './helpers';

/** Нэвтрэлтийг л орлуулна: needStaff, needAdmin жинхэнээрээ ажиллана. */
const who = { id: null as string | null };
vi.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/server/auth', () => ({ auth: async () => ({ api: { getSession: async () => (who.id ? { user: { id: who.id } } : null) } }) }));

const { closeDb, db, useMemoryDb } = await import('@/db');
const { apiKeys, auditLog, boosts, importRuns, importSources, listings, orders, reports, session, user } = await import('@/db/schema');
const admin = await import('@/server/admin');
const actions = await import('@/app/admin/actions');
const { createListing, publishListing } = await import('@/server/listings/service');
const { getSetting } = await import('@/server/settings');

let boss: Awaited<ReturnType<typeof makeUser>>;
let mod: typeof boss;
let plain: typeof boss;

beforeAll(async () => {
  await useMemoryDb();
  boss = await makeUser({ id: 'boss', role: 'admin' });
  mod = await makeUser({ id: 'mod', role: 'moderator' });
  plain = await makeUser({ id: 'plain' });
});
afterAll(closeDb);
beforeEach(() => { who.id = null; });
afterEach(() => vi.unstubAllEnvs());

let n = 0;
/** Шалгалтад зогссон эсвэл идэвхтэй зар бүхий шинэ эзэн. */
async function listed(status: 'active' | 'pending' = 'pending', values: Parameters<typeof car>[0] = {}) {
  const owner = await makeUser({ id: `o${++n}` });
  const photos = await makePhotos(owner.id);
  const draft = await createListing({ userId: owner.id }, car({ photos, mileage: 100_000 + n * 10_000, phone: `99${String(n).padStart(6, '0')}`, ...values }));
  await publishListing(owner, draft.id, { consent: true });
  await db.update(listings).set({ status }).where(eq(listings.id, draft.id));
  return { owner, id: draft.id };
}
const statusOf = async (id: number) => (await db.select().from(listings).where(eq(listings.id, id)))[0].status;
const audited = async (action: string) => (await db.select().from(auditLog).where(eq(auditLog.action, action))).length;
const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };

describe('эрх', () => {
  it('нэвтрээгүй, энгийн хэрэглэгч юу ч хийж чадахгүй', async () => {
    const { id, owner } = await listed();
    for (const as of [null, plain.id]) {
      who.id = as;
      for (const call of [
        () => actions.approve(id), () => actions.reject(id, form({ preset: 'Давхардсан зар' })), () => actions.ban(owner.id, true),
        () => actions.saveListingRules(form({ days: '30', freePerDay: '3' })), () => actions.importNow(1),
      ]) expect((await call()).ok).toBe(false);
    }
    expect(await statusOf(id)).toBe('pending');
    await expect(admin.pendingListings(plain)).rejects.toMatchObject({ status: 403 });
    await expect(admin.findListings(plain, {})).rejects.toMatchObject({ status: 403 });
    await expect(admin.findUsers(plain, {})).rejects.toMatchObject({ status: 403 });
  });

  it('модератор зар хянана, харин хүмүүс, тохиргоонд хүрэхгүй', async () => {
    const { id, owner } = await listed();
    who.id = mod.id;
    expect((await actions.approve(id)).ok).toBe(true);
    expect((await actions.ban(owner.id, true)).ok).toBe(false);
    expect((await actions.saveListingRules(form({ days: '30', freePerDay: '3' }))).ok).toBe(false);
    await expect(admin.findUsers(mod, {})).rejects.toMatchObject({ status: 403 });
  });
});

describe('хянах', () => {
  it('зөвшөөрөхөд нийтлэгдэж, гомдол нь хаагдана', async () => {
    const { id } = await listed();
    await db.insert(reports).values({ listingId: id, reason: 'scam' });
    who.id = boss.id;
    expect((await actions.approve(id)).ok).toBe(true);
    expect(await statusOf(id)).toBe('active');
    expect((await admin.openReports(boss)).some((g) => g.listing.id === id)).toBe(false);
    expect(await audited('listing.approve')).toBeGreaterThan(0);
  });

  it('татгалзахад шалтгаан заавал хэрэгтэй, хадгалагдана', async () => {
    const { id } = await listed();
    who.id = boss.id;
    expect((await actions.reject(id, form({ preset: '', note: '' }))).ok).toBe(false);
    expect((await actions.reject(id, form({ preset: 'Давхардсан зар', note: 'Нэгийг нь үлдээнэ үү' }))).ok).toBe(true);
    const [row] = await db.select().from(listings).where(eq(listings.id, id));
    expect(row).toMatchObject({ status: 'rejected', rejectReason: 'Давхардсан зар. Нэгийг нь үлдээнэ үү' });
  });

  it('ижил утас, ижил зурагтай зарыг хажууд нь харуулна', async () => {
    const owner = await makeUser();
    const photos = await makePhotos(owner.id, 3, 'abcdef0123456789');
    const first = await createListing({ userId: owner.id }, car({ photos, phone: '95550000', brand: 'Honda', model: 'Fit' }));
    await db.update(listings).set({ status: 'active' }).where(eq(listings.id, first.id));
    const { id } = await listed('pending', { phone: '95550000' });
    const other = await makeUser();
    const copy = await createListing({ userId: other.id }, car({ photos: await makePhotos(other.id, 3, 'abcdef0123456789'), brand: 'Kia' }));
    await db.update(listings).set({ status: 'pending' }).where(eq(listings.id, copy.id));
    const { rows } = await admin.pendingListings(boss);
    expect(rows.find((r) => r.listing.id === id)!.similar).toContainEqual(expect.objectContaining({ id: first.id, why: ['phone'] }));
    expect(rows.find((r) => r.listing.id === copy.id)!.similar).toContainEqual(expect.objectContaining({ id: first.id, why: ['photo'] }));
  });

  it('дугаар, утас, нэрээр хайна', async () => {
    const { id } = await listed('active', { phone: '88001122', contactName: 'Цэцэгмаа' });
    for (const q of [String(id), `№${id}`, '8800 1122', 'цэцэгмаа']) {
      expect((await admin.findListings(mod, { q })).rows.map((r) => r.id), q).toContain(id);
    }
    expect((await admin.findListings(mod, { q: String(id), status: 'sold' })).total).toBe(0);
  });
});

describe('хүмүүс', () => {
  it('хориглоход сеш устаж, идэвхтэй зар нь хянах дараалалд орно', async () => {
    const { id, owner } = await listed('active');
    await db.insert(session).values({ id: 's1', token: 't1', userId: owner.id, expiresAt: new Date(Date.now() + 86_400_000) });
    who.id = boss.id;
    expect((await actions.ban(owner.id, true)).ok).toBe(true);
    expect(await db.select().from(session).where(eq(session.userId, owner.id))).toHaveLength(0);
    expect(await statusOf(id)).toBe('pending');
    // Хориглосон хүний зарыг санамсаргүй нийтлэхгүй.
    expect((await actions.approve(id)).ok).toBe(false);
    expect(await audited('user.ban')).toBe(1);
  });

  it('өөрийгөө хориглож, эрхээ хасаж болохгүй', async () => {
    who.id = boss.id;
    expect(await actions.ban(boss.id, true)).toMatchObject({ ok: false, message: 'Өөрийгөө хориглох боломжгүй.' });
    expect((await actions.changeRole(boss.id, form({ role: 'user' }))).ok).toBe(false);
    const [me] = await db.select().from(user).where(eq(user.id, boss.id));
    expect(me).toMatchObject({ role: 'admin', banned: false });
  });

  it('дугааргүй хүний утсыг баталгаажуулахгүй', async () => {
    who.id = boss.id;
    expect((await actions.verifyPhone(plain.id, true)).ok).toBe(false);
  });
});

describe('тохиргоо', () => {
  const plan = { '0.name': '3 хоног', '0.days': '3', '0.price': '39,000', '0.adBudget': '27000' };

  it('буруу утгыг талбар дээр нь хэлж, хадгалахгүй', async () => {
    who.id = boss.id;
    const before = await getSetting('vipPlans');
    for (const [field, value] of [['0.adBudget', '39000'], ['0.days', '61'], ['0.days', '0'], ['0.price', 'үнэгүй']]) {
      expect(await actions.savePlans(['vip3'], form({ ...plan, [field]: value })), `${field}=${value}`)
        .toMatchObject({ ok: false, fields: { [field]: expect.any(String) } });
    }
    expect(await getSetting('vipPlans')).toEqual(before);
    const boost = { enabled: 'on', monthlyCap: '1000000', usdRate: '3600' };
    for (const [field, value] of [['usdRate', '1999'], ['usdRate', '10001'], ['monthlyCap', '100000001'], ['monthlyCap', '-1'], ['monthlyCap', '']]) {
      expect(await actions.saveBoost(form({ ...boost, [field]: value }))).toMatchObject({ ok: false, fields: { [field]: expect.any(String) } });
    }
  });

  it('зөв утгыг хадгалж, бүртгэл үлдээнэ', async () => {
    who.id = boss.id;
    expect((await actions.savePlans(['vip3'], form(plan))).ok).toBe(true);
    expect(await getSetting('vipPlans')).toEqual([{ id: 'vip3', name: '3 хоног', days: 3, price: 39_000, adBudget: 27_000 }]);
    expect((await actions.saveBoost(form({ monthlyCap: '0', usdRate: '3500' }))).ok).toBe(true);
    expect(await getSetting('boost')).toEqual({ enabled: false, monthlyCap: 0, usdRate: 3500 });
    expect(await audited('settings.save')).toBe(2);
  });
});

describe('импорт', () => {
  it('зөвхөн https feed нэмнэ', async () => {
    who.id = mod.id;
    const good = { name: 'Туршилт', url: 'https://example.com/feed.json', dealerId: '', everyMinutes: '15' };
    expect(await actions.addFeed(form({ ...good, url: 'http://example.com' }))).toMatchObject({ ok: false, fields: { url: expect.any(String) } });
    expect((await actions.addFeed(form(good))).ok).toBe(true);
    const [row] = await db.select().from(importSources).where(eq(importSources.name, 'Туршилт'));
    expect(row).toMatchObject({ kind: 'feed', enabled: true });
  });

  it('гараар ажиллуулж, алдааг бүртгэнэ. Зэрэг хоёр удаа татахгүй', async () => {
    // Дотоод хаягийг safeFetch хаадаг тул гадагш хүсэлт гарахгүй.
    const [source] = await db.insert(importSources).values({ slug: 'bad', name: 'Эвдэрхий', kind: 'feed', url: 'https://127.0.0.1/feed' }).returning();
    who.id = mod.id;
    expect(await actions.importNow(source.id)).toMatchObject({ ok: false, message: expect.stringContaining('Татаж чадсангүй') });
    const runs = () => db.select().from(importRuns).where(eq(importRuns.sourceId, source.id));
    expect(await runs()).toMatchObject([{ status: 'failed' }]);
    expect(await audited('import.run')).toBe(1);
    await db.insert(importRuns).values({ sourceId: source.id });
    expect((await actions.importNow(source.id)).ok).toBe(false);
    expect(await runs()).toHaveLength(2);
  });
});

it('түлхүүрийн утгыг харуулахаас өмнө арилгана', () => {
  vi.stubEnv('FB_ADS_ACCESS_TOKEN', 'EAAsecretvalue123');
  const out = admin.redact({ url: '/x?access_token=abc123def', note: 'EAAsecretvalue123', auth: 'Bearer zzz.yyy' });
  expect(out).not.toMatch(/abc123def|EAAsecretvalue123|zzz\.yyy/);
});

describe('төлбөр, Facebook, API түлхүүр', () => {
  let code = 0;
  async function order(userId: string, listingId: number) {
    const [row] = await db.insert(orders).values({
      code: `YLTEST${++code}`, userId, listingId, plan: 'vip7', days: 7, amount: 30_000, adBudget: 10_000, method: 'bank',
    }).returning();
    return row;
  }
  const boost = async (listingId: number, status: 'queued' | 'dry_run' | 'completed') =>
    (await db.insert(boosts).values({ listingId, status, budget: 10_000, days: 7, landingUrl: 'http://localhost/zar/1' }).returning())[0];
  const boostStatus = async (id: number) => (await db.select().from(boosts).where(eq(boosts.id, id)))[0].status;

  it('зөвхөн админ төлбөр баталгаажуулж, VIP өгч, зар зогсооно', async () => {
    const { id, owner } = await listed('active');
    const o = await order(owner.id, id);
    const b = await boost(id, 'queued');
    for (const as of [null, plain.id, mod.id]) {
      who.id = as;
      for (const call of [
        () => actions.bankPaid(o.id, form({ reference: 'A1' })), () => actions.dropOrder(o.id), () => actions.refund(o.id, form({ note: 'x' })),
        () => actions.giveVip(id, form({ days: '7', adBudget: '0' })), () => actions.haltBoost(b.id), () => actions.rerunBoost(b.id),
      ]) expect((await call()).ok).toBe(false);
    }
    expect((await db.select().from(orders).where(eq(orders.id, o.id)))[0].status).toBe('pending');
    expect(await boostStatus(b.id)).toBe('queued');
    await expect(admin.findOrders(mod, {})).rejects.toMatchObject({ status: 403 });
    await expect(admin.apiKeyList(mod)).rejects.toMatchObject({ status: 403 });
    await expect(admin.findBoosts(plain, {})).rejects.toMatchObject({ status: 403 });
    expect((await admin.findBoosts(mod, { status: 'queued' })).rows.map((r) => r.boost.id)).toContain(b.id);
  });

  it('банкны шилжүүлгийг гүйлгээний дугаараар баталгаажуулна', async () => {
    const { id, owner } = await listed('active');
    const o = await order(owner.id, id);
    who.id = boss.id;
    expect(await actions.bankPaid(o.id, form({ reference: '' }))).toMatchObject({ ok: false });
    expect((await actions.bankPaid(o.id, form({ reference: 'TX-100' }))).ok).toBe(true);
    const { rows } = await admin.findOrders(boss, { q: o.code.toLowerCase(), status: 'paid' });
    expect(rows.map((r) => r.order.id)).toEqual([o.id]);
  });

  it('VIP үнэгүй өгөхөд хоногийг шалгана', async () => {
    const { id } = await listed('active');
    who.id = boss.id;
    expect((await actions.giveVip(id, form({ days: '0', adBudget: '0' }))).ok).toBe(false);
    expect((await actions.giveVip(id, form({ days: '7', adBudget: '0' }))).ok).toBe(true);
    expect((await db.select().from(listings).where(eq(listings.id, id)))[0].vipUntil).not.toBeNull();
  });

  it('хориглоход дараалалд буй Facebook зар зогсоно', async () => {
    const { id, owner } = await listed('active');
    const queued = await boost(id, 'queued');
    const trial = await boost(id, 'dry_run');
    const done = await boost(id, 'completed');
    who.id = boss.id;
    expect((await actions.ban(owner.id, true)).ok).toBe(true);
    expect([await boostStatus(queued.id), await boostStatus(trial.id), await boostStatus(done.id)]).toEqual(['paused', 'paused', 'completed']);
  });

  it('API түлхүүрийг цуцална', async () => {
    const [k] = await db.insert(apiKeys).values({ userId: plain.id, name: 'туршилт', prefix: 'yl_live_aaaa', hash: 'h1', scopes: ['read'] }).returning();
    who.id = boss.id;
    expect((await actions.revokeApiKey(k.id)).ok).toBe(true);
    expect((await admin.apiKeyList(boss)).find((x) => x.id === k.id)).toMatchObject({ owner: expect.any(String), revokedAt: expect.any(Date) });
  });
});

describe('Messenger цэс', () => {
  it('зөвхөн админ. Холбогдоогүй бол хүсэлт явуулахгүй, тайлбарыг буцааж, бүртгэнэ', async () => {
    for (const name of ['MESSENGER_PAGE_ACCESS_TOKEN', 'MESSENGER_APP_SECRET', 'MESSENGER_VERIFY_TOKEN']) vi.stubEnv(name, '');
    const net = vi.spyOn(globalThis, 'fetch');
    who.id = mod.id;
    expect((await actions.chatMenu()).ok).toBe(false);
    expect(await audited('messenger.setup')).toBe(0);
    who.id = boss.id;
    expect(await actions.chatMenu()).toMatchObject({ ok: false, message: expect.stringContaining('Messenger холбогдоогүй') });
    expect(await audited('messenger.setup')).toBe(1);
    expect(net).not.toHaveBeenCalled();
    net.mockRestore();
  });
});
