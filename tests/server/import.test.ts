import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { closeDb, db, useMemoryDb } from '@/db';
import { dealers, importSources, listings, priceHistory, type ImportSource } from '@/db/schema';
import type { VictoryVehicle } from '@/domain/victorycar';
import { emptyFilters } from '@/domain/filters';
import { runImport } from '@/server/import';
import { valueCar } from '@/server/listings/market';
import { searchListings } from '@/server/listings/search';
import { moderate, publishListing, setListingState, updateListing } from '@/server/listings/service';
import { seed } from '@/server/seed';
import fixture from '../fixtures/victorycar.json';
import { makeUser } from './helpers';

let vehicles = fixture as unknown as VictoryVehicle[];
let source: ImportSource;

beforeAll(async () => {
  await useMemoryDb();
  await seed();
  [source] = await db.select().from(importSources);
  vi.stubGlobal('fetch', async (url: string) => {
    const page = Number(new URL(url).searchParams.get('page'));
    return Response.json({ success: true, data: { items: vehicles.slice((page - 1) * 50, page * 50), pagination: { pages: Math.ceil(vehicles.length / 50) } } });
  });
});
afterEach(() => { vehicles = fixture as unknown as VictoryVehicle[]; });
afterAll(async () => { vi.unstubAllGlobals(); await closeDb(); });

const statuses = async () => {
  const rows = await db.select({ status: listings.status }).from(listings);
  return rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
};
const find = async (id: string) => (await db.select().from(listings).where(eq(listings.externalId, id)))[0];

it('381 машиныг алдаагүй оруулж, дахин ажиллахад юу ч өөрчлөхгүй', async () => {
  const first = await runImport(source);
  expect(first).toMatchObject({ status: 'ok', error: null, seen: 381, created: 381, updated: 0 });
  expect(await statuses()).toEqual({ active: 34, sold: 347 });
  const again = await runImport(source);
  expect(again).toMatchObject({ status: 'ok', created: 0, updated: 0, sold: 0, removed: 0, skipped: 381 });
});

/** Өөрчлөгдсөн цагийг нь хөндөхгүйгээр эвдэнэ: зөвхөн бүх мөрийг дахин тулгасан импорт үүнийг олж засна. */
const spoil = (id: string) => db.update(listings).set({ price: 1_000_000, updatedAt: sql`${listings.updatedAt}` }).where(eq(listings.externalId, id));

it('хоёр тал хэвээрээ бол заруудыг сангаас татаж тулгахгүй. Өөрчлөгдмөгц, мөн өдөрт нэг удаа тулгана', async () => {
  const a = vehicles.findLast((v) => v.status === 'available')!;
  const before = await runImport(source);
  await spoil(a._id);
  expect(await runImport(source)).toMatchObject({ status: 'ok', seen: 381, updated: 0, skipped: 381, notes: before.notes });
  expect((await find(a._id)).price).toBe(1_000_000);

  // Манай талд зар өөрчлөгдвөл дараагийн удаа шууд засна.
  await db.update(listings).set({ description: 'Өөр бичвэр' }).where(eq(listings.externalId, a._id));
  expect(await runImport(source)).toMatchObject({ updated: 1 });
  expect((await find(a._id)).price).toBe(a.price);

  await runImport(source);
  await spoil(a._id);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 });
  expect(await runImport(source)).toMatchObject({ updated: 1 });
  vi.useRealTimers();
  expect((await find(a._id)).price).toBe(a.price);
});

it('карт, үнийн харьцуулалт зөв гарна', async () => {
  const r = await searchListings({ ...emptyFilters(), cars: ['toyota.prius.41'], sort: 'price_asc' });
  expect(r.total).toBeGreaterThan(15);
  expect(r.cards[0].seller).toMatchObject({ kind: 'dealer', slug: 'victory-car' });
  expect(r.cards[0].monthly!.amount).toBeGreaterThan(300_000);
  expect(r.cards[0].photos[0]).toMatch(/^https:\/\/res\.cloudinary\.com\/dp48vqug2\/image\/upload\/v\d+\//);
  // Жагсаалтад нүүр зургийг нь л дамжуулна, тоо нь бүтнээрээ.
  const [whole] = await db.select().from(listings).where(eq(listings.id, r.cards[0].id));
  expect(r.cards[0]).toMatchObject({ photos: [whole.photos[0].src], photoCount: whole.photos.length });
  expect(whole.photos.length).toBeGreaterThan(1);
  const v = await valueCar({ make: 'toyota', model: 'prius', seriesKey: '41', year: 2012, mileage: 180_000, price: 23_800_000 });
  expect(v!.median).toBeGreaterThan(21_000_000);
  expect(v!.median).toBeLessThan(26_000_000);
  // Ганц зарагчийн үнээр "хямд", "өндөр" гэж дүгнэхгүй.
  expect(v!.rating).toBeNull();
});

it('зарагдсан, үнэ өөрчлөгдсөн, буцаж ирсэн машиныг дагана', async () => {
  const [a, b, c] = vehicles.filter((v) => v.status === 'available');
  vehicles = vehicles.filter((v) => v !== c).map((v) =>
    v === a ? { ...v, status: 'sold' as const } : v === b ? { ...v, price: v.price - 1_000_000 } : v);
  const run = await runImport(source);
  expect(run).toMatchObject({ sold: 1, updated: 1, removed: 1 });
  expect(await find(a._id)).toMatchObject({ status: 'sold' });
  expect((await find(a._id)).photos.length).toBeGreaterThan(1);
  expect(await find(b._id)).toMatchObject({ status: 'active', oldPrice: b.price });
  expect(await find(c._id)).toMatchObject({ status: 'archived' });

  vehicles = fixture as unknown as VictoryVehicle[];
  await runImport(source);
  expect(await statuses()).toEqual({ active: 34, sold: 347 });
});

it('эх сайт эвдэрвэл зарыг буулгахгүй', async () => {
  vehicles = [];
  expect(await runImport(source)).toMatchObject({ status: 'failed' });
  vehicles = (fixture as unknown as VictoryVehicle[]).filter((v) => v.status === 'sold');
  const run = await runImport(source);
  expect(run.removed).toBe(0);
  expect(run.notes.at(-1)!.note).toContain('буулгасангүй');
  expect((await statuses()).active).toBe(34);
});

it('сэжигтэй үнэтэй машиныг засах хүртэл харуулахгүй', async () => {
  const [a] = vehicles.filter((v) => v.status === 'available');
  const swap = (values: Partial<VictoryVehicle>) => (fixture as unknown as VictoryVehicle[]).map((v) => (v === a ? { ...v, ...values } : v));
  vehicles = swap({ price: 2_380_000 });
  await runImport(source);
  expect(await statuses()).toMatchObject({ active: 33, pending: 1 });
  vehicles = swap({});
  await runImport(source);
  expect(await statuses()).toMatchObject({ active: 34 });
});

it('админ татгалзсан машиныг эх сайт буцааж гаргахгүй', async () => {
  const admin = await makeUser({ role: 'admin' });
  const [a] = vehicles.filter((v) => v.status === 'available');
  const all = fixture as unknown as VictoryVehicle[];
  const status = async () => (await find(a._id)).status;
  const { id } = await find(a._id);
  await moderate(admin, id, { approve: false, reason: 'Зураг өөр машинд хамаарч байна.' });

  vehicles = all.map((v) => (v === a ? { ...v, price: v.price - 500_000 } : v));
  await runImport(source);
  expect(await status()).toBe('rejected');
  // Эх сайтаас алга болоод эргэж ирсэн ч, зарагдсан гэж тэмдэглэгдсэн ч нээгдэхгүй.
  vehicles = all.filter((v) => v !== a);
  await runImport(source);
  vehicles = all;
  await runImport(source);
  expect(await status()).toBe('rejected');
  vehicles = all.map((v) => (v === a ? { ...v, status: 'sold' as const } : v));
  await runImport(source);
  expect(await status()).toBe('rejected');

  vehicles = all;
  await runImport(source);
  await moderate(admin, id, { approve: true });
  expect(await statuses()).toEqual({ active: 34, sold: 347 });
});

it('дилер эх сайтаас орж ирсэн зараа энд өөрчлөхгүй: эх сайт нь буцаагаад бичнэ', async () => {
  const [dealer] = await db.select().from(dealers);
  const staff = await makeUser({ role: 'admin' });
  const owner = await makeUser({ dealerId: dealer.id });
  const [a] = vehicles.filter((v) => v.status === 'available');
  const { id } = await find(a._id);
  await expect(setListingState(owner, id, 'sold')).rejects.toMatchObject({ status: 409, message: expect.stringContaining('Эх сайт') });
  await expect(updateListing(owner, id, { price: 1_000_000 })).rejects.toMatchObject({ status: 409 });
  expect(await setListingState(staff, id, 'archive')).toMatchObject({ status: 'archived' });
  await expect(publishListing(owner, id, { consent: true })).rejects.toMatchObject({ status: 409 });
  await runImport(source);
  expect(await find(a._id)).toMatchObject({ status: 'active' });
});

it('дараа нь нэмэгдсэн машин өнөөдрийн шинэ зар болно, үнийн түүхтэй эхэлнэ', async () => {
  const [a] = vehicles.filter((v) => v.status === 'available');
  const fresh = { ...a, _id: 'f'.repeat(24), createdAt: '2025-01-01T00:00:00.000Z' };
  vehicles = [...vehicles, fresh];
  expect(await runImport(source)).toMatchObject({ created: 1 });
  const l = await find(fresh._id);
  expect(l.publishedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000);
  expect(await db.select().from(priceHistory).where(eq(priceHistory.listingId, l.id))).toMatchObject([{ price: a.price }]);
});

it('хадгалагдахгүй ганц мөр бусад машиныг зогсоохгүй', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const all = fixture as unknown as VictoryVehicle[];
  const [a, b] = all.filter((v) => v.status === 'available');
  const next = { ...a, _id: 'd'.repeat(24) };
  // Postgres 0 байттай бичвэр авдаггүй: ганц мөр хадгалагдахгүй байхад бусад нь орсон байх ёстой.
  const broken = { ...b, _id: `e\u0000${'e'.repeat(22)}` };
  vehicles = [broken, next, ...all];
  const run = await runImport(source);
  expect(run).toMatchObject({ status: 'ok', created: 1 });
  expect(await find(next._id)).toMatchObject({ status: 'active' });
  expect(run.notes.map((n) => n.note).join(' ')).toMatch(/Хадгалж чадсангүй/);
  // Хадгалагдаагүй машин байхад «өөрчлөлтгүй» гэж тооцохгүй, дараагийн удаа бүгдийг дахин оролдоно.
  await runImport(source);
  await spoil(next._id);
  expect(await runImport(source)).toMatchObject({ updated: 1 });
  vi.restoreAllMocks();
});
