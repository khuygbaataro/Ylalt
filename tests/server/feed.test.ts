import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'ylalt-'));
vi.stubEnv('DATA_DIR', path.relative(process.cwd(), dir));

/** Эх сайт. Жинхэнэ сүлжээ рүү гарахгүй. */
const site = { rows: [] as unknown[], down: new Set<string>(), asked: [] as string[] };
vi.mock('@/server/safe-fetch', () => ({
  safeFetch: async (url: string) => {
    site.asked.push(url);
    if (url.endsWith('.json')) return { status: 200, headers: {}, body: Buffer.from(JSON.stringify({ listings: site.rows })) };
    if (site.down.has(url)) throw new Error('timeout');
    return { status: 200, headers: {}, body: await picture(Number(/(\d+)\.jpg$/.exec(url)![1])) };
  },
}));

const { closeDb, db, useMemoryDb } = await import('@/db');
const { dealers, importSources, listings, uploads } = await import('@/db/schema');
const { runImport } = await import('@/server/import');
const { cleanUploads } = await import('@/server/photos');
const { picture } = await import('./helpers');

type Source = typeof importSources.$inferSelect;
let source: Source;
const photo = (n: number) => `https://feed.test/${n}.jpg`;
const row = (id: string, values: Record<string, unknown> = {}) =>
  ({ id, brand: 'Toyota', model: 'Prius 41', year: 2013, price: 21_000_000, mileage: 140_000, photos: [photo(1), photo(2), photo(3)], ...values });
const find = async (id: string) => (await db.select().from(listings).where(eq(listings.externalId, id)))[0];

beforeAll(async () => {
  await useMemoryDb();
  const [dealer] = await db.insert(dealers).values({ slug: 'feed', name: 'Feed авто', phones: ['88112233'] }).returning();
  [source] = await db.insert(importSources).values({ slug: 'feed', name: 'Feed авто', kind: 'feed', url: 'https://feed.test/cars.json', dealerId: dealer.id }).returning();
});
beforeEach(() => { site.asked = []; });
afterAll(async () => { await closeDb(); rmSync(dir, { recursive: true, force: true }); });

it('зургийг нэг л удаа татаж хадгална, цэвэрлэгээнд устахгүй', async () => {
  site.rows = [row('A1'), row('A2', { model: 'Aqua', photos: [photo(4), photo(5), photo(6)] })];
  expect(await runImport(source)).toMatchObject({ status: 'ok', created: 2 });
  const a = await find('A1');
  expect(a).toMatchObject({ status: 'active', phone: '88112233', source: 'import' });
  expect(a.photos).toHaveLength(3);
  expect((await db.select().from(uploads).where(eq(uploads.listingId, a.id)))).toHaveLength(3);

  await db.update(uploads).set({ createdAt: new Date(Date.now() - 5 * 86_400_000) });
  expect(await cleanUploads()).toBe(0);
  site.asked = [];
  expect(await runImport(source)).toMatchObject({ created: 0, updated: 0, skipped: 2 });
  expect(site.asked).toEqual([source.url]);
});

it('нэг зураг нээгдэхгүй бол бусдаар нь оруулж, 15 минут тутам дахин оролдохгүй', async () => {
  site.down.add(photo(8));
  site.rows = [row('A1'), row('A2', { model: 'Aqua', photos: [photo(4), photo(5), photo(6)] }), row('A3', { year: 2015, photos: [photo(7), photo(8), photo(9), photo(10)] })];
  expect(await runImport(source)).toMatchObject({ created: 1 });
  expect((await find('A3')).photos).toHaveLength(3);
  site.asked = [];
  await runImport(source);
  expect(site.asked).toEqual([source.url]);
});

it('утгагүй мөрийг тайлбартай алгасч, үлдсэнийг оруулна', async () => {
  site.rows = [...site.rows, { id: 'B1', brand: 'Toyota' }, 'хог', row('B2', { year: 2016, status: 'sold' }), row('A1', { price: 1_000_000 })];
  const run = await runImport(source);
  expect(run).toMatchObject({ status: 'ok', created: 1, updated: 0 });
  // Нэг дугаар хоёр удаа байвал эхнийх нь: хоёр үнийн хооронд савлахгүй.
  expect(run.notes.map((n) => n.note).join(' ')).toMatch(/Ижил дугаартай давхар мөр/);
  expect((await find('A1')).price).toBe(21_000_000);
  expect(run.notes.filter((n) => n.note.startsWith('Алгаслаа'))).toHaveLength(2);
  expect(await find('B2')).toMatchObject({ status: 'sold' });
  expect((await find('B2')).photos).toHaveLength(1);
});
