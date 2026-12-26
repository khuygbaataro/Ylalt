import 'server-only';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  dealers, importRuns, importSources, listings, priceHistory, settings, type Dealer, type ImportKind, type ImportNote,
  type ImportRun, type ImportSource, type Listing, type NewListing, type Photo,
} from '@/db/schema';
import type { ListingInput } from '@/domain/listing-input';
import { cleanText } from '@/domain/text';
import { emitListing } from '../events';
import { refreshMarket } from '../listings/market';
import { attachPhotos, searchTextOf, toColumns, write } from '../listings/service';
import { errorText, logError } from '../log';
import { readFeed } from './feed';
import { readVictoryCar } from './victorycar';

/** Өөр сайтын машиныг манай зар болгож байнга ижил байлгана. Шинэ эх сурвалж нэмэхэд зөвхөн adapter бичнэ. */
export type ImportItem = {
  externalId: string;
  /** Тэмдэглэлд харуулах нэр. */
  name: string;
  url: string | null;
  sold: boolean;
  publishedAt: Date | null;
  soldAt: Date | null;
  input: Omit<ListingInput, 'photos' | 'phone' | 'contactName' | 'aimag' | 'district'>;
  photos: Photo[];
  /** Зургийг нь татаж амжаагүй: шинэ машиныг дараагийн удаа оруулна, байгаа зарын зургийг солихгүй. */
  waiting?: boolean;
  phone?: string;
  /** Тоо нь сэжигтэй бол хүн шалгах хүртэл нийтлэхгүй. */
  problems: string[];
};
export type ImportAdapter = (source: ImportSource) => Promise<{ items: ImportItem[]; notes?: ImportNote[] }>;

const ADAPTERS: Record<ImportKind, ImportAdapter> = { victorycar: readVictoryCar, feed: readFeed };

export async function runDueImports(): Promise<{ runs: number }> {
  const due = and(
    eq(importSources.enabled, true),
    or(isNull(importSources.lastRunAt), lt(importSources.lastRunAt, sql`now() - make_interval(mins => ${importSources.everyMinutes})`)),
  );
  let runs = 0;
  for (const { id } of await db.select({ id: importSources.id }).from(importSources).where(due)) {
    // Хэдэн сервер зэрэг ажиллаж байвал эхэлж тэмдэглэсэн нь л татна.
    const [source] = await db.update(importSources).set({ lastRunAt: new Date() }).where(and(eq(importSources.id, id), due)).returning();
    if (!source) continue;
    await runImport(source);
    runs++;
  }
  return { runs };
}

export async function runImport(source: ImportSource): Promise<ImportRun> {
  await db.update(importSources).set({ lastRunAt: new Date() }).where(eq(importSources.id, source.id));
  const [run] = await db.insert(importRuns).values({ sourceId: source.id }).returning();
  const finish = async (values: Partial<ImportRun>) => {
    const [row] = await db
      .update(importRuns).set({ ...values, ...(values.notes && { notes: tidy(values.notes) }), finishedAt: new Date() }).where(eq(importRuns.id, run.id)).returning();
    return row;
  };
  try {
    const { items, notes = [] } = await ADAPTERS[source.kind](source);
    return await finish({ status: 'ok', ...(await apply(source, items, notes)) });
  } catch (e) {
    logError('import', e);
    return finish({ status: 'failed', error: errorText(e) });
  }
}

type Counts = Pick<ImportRun, 'seen' | 'created' | 'updated' | 'sold' | 'removed' | 'skipped' | 'notes'>;

const tidy = (notes: ImportNote[]): ImportNote[] =>
  notes.map((n) => ({ externalId: cleanText(n.externalId, 100), name: cleanText(n.name, 100), note: cleanText(n.note, 500) }));

/** Тулгахад юу ч өөрчлөгдөөгүй үеийн ул мөр, дүн. */
type Calm = { site: string; ours: string; out: Counts };

/**
 * Эх сайт, манай зарууд хоёрын ул мөр. Хоёул хэвээрээ бол бүх зарыг сангаас татаж тулгахгүй: 15 минут тутам
 * уншвал сангийн сарын дамжуулах эрх үүнд явна. Огноо орсон тул өдөрт нэг удаа ямар ч байсан тулгана.
 */
async function traceOf(source: ImportSource, items: ImportItem[], notes: ImportNote[], dealer: Dealer | null): Promise<Omit<Calm, 'out'>> {
  const [{ ours }] = await db
    .select({ ours: sql<string>`coalesce(sum(extract(epoch from ${listings.updatedAt})), 0)::text` })
    .from(listings).where(eq(listings.importSourceId, source.id));
  // Зарагдсан цагийг төлөв солигдоход л хэрэглэдэг, эх сайт түүнийг байнга шинэчилж болно.
  const site = JSON.stringify([new Date().toDateString(), dealer, notes, items], (key, value) => (key === 'soldAt' ? undefined : value));
  return { site: createHash('sha256').update(site).digest('base64url'), ours };
}

async function apply(source: ImportSource, items: ImportItem[], notes: ImportNote[]): Promise<Counts> {
  // Эх сайт түр эвдэрч хоосон хариу өгвөл бүх зарыг буулгаж болохгүй.
  if (!items.length) throw new Error('Эх сайт хоосон жагсаалт буцаасан тул юу ч өөрчилсөнгүй.');
  const dealer = source.dealerId
    ? (await db.select().from(dealers).where(eq(dealers.id, source.dealerId)))[0] ?? null
    : null;
  const key = `import:${source.id}`;
  const trace = await traceOf(source, items, notes, dealer);
  const [last] = await db.select().from(settings).where(eq(settings.key, key));
  const calm = last?.value as Calm | undefined;
  if (calm?.site === trace.site && calm.ours === trace.ours) return calm.out;

  const saved = await db.select().from(listings).where(eq(listings.importSourceId, source.id));
  const known = new Map(saved.map((l) => [l.externalId, l]));
  const out: Counts = { seen: items.length, created: 0, updated: 0, sold: 0, removed: 0, skipped: 0, notes };
  let again = items.some((i) => i.waiting);

  const done = new Set<string>();
  const one = async (item: ImportItem): Promise<void> => {
    const old = known.get(item.externalId);
    known.delete(item.externalId);
    if (!old) {
      if (item.waiting) return void out.skipped++;
      await insert(source, dealer, item, !saved.length);
      return void out.created++;
    }
    const change = changes(old, item, dealer);
    if (!change) return void out.skipped++;
    const row = await write(old, change);
    if (change.photos) await attachPhotos(row);
    if (!old.publishedAt && row.publishedAt) await db.insert(priceHistory).values({ listingId: row.id, price: row.price, at: row.publishedAt });
    if (row.status === 'sold' && old.status !== 'sold') out.sold++;
    else out.updated++;
    await announce(old, row);
  };
  for (const item of items) {
    const note = (text: string) => notes.push({ externalId: item.externalId, name: item.name, note: text });
    if (done.has(item.externalId)) {
      note('Ижил дугаартай давхар мөр. Эхнийхийг нь авсан.');
      continue;
    }
    done.add(item.externalId);
    item.problems.forEach(note);
    // Нэг машин хадгалагдахгүй байгаагаас болж бусад нь зогсохгүй.
    await one(item).catch((e: unknown) => {
      logError(`import ${source.id} ${item.externalId}`, e);
      note('Хадгалж чадсангүй. Мэдээллийг нь шалгана уу.');
      out.skipped++;
      again = true;
    });
  }

  const gone = [...known.values()].filter((l) => l.status === 'active' || l.status === 'pending');
  const live = saved.filter((l) => l.status === 'active').length;
  if (gone.length > 5 && gone.length > live / 2) {
    notes.push({ externalId: '', name: source.name, note: `${gone.length} машин эх сайтаас нэг дор алга болсон тул буулгасангүй. Шалгана уу.` });
  } else if (gone.length) {
    await db.update(listings).set({ status: 'archived' }).where(inArray(listings.id, gone.map((l) => l.id)));
    for (const l of gone) if (l.status === 'active') await emitListing('listing.removed', l.id);
    out.removed = gone.length;
  }
  if (out.created || out.updated || out.sold || out.removed) await refreshMarket();
  else if (!again) {
    const value: Calm = { ...trace, out: { ...out, notes: tidy(notes) } };
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  }
  return out;
}

function columnsOf(item: ImportItem, dealer: Dealer | null): Partial<NewListing> {
  return {
    ...toColumns(item.input),
    photos: item.sold ? item.photos.slice(0, 1) : item.photos,
    contactName: dealer?.name ?? '',
    phone: item.phone ?? dealer?.phones[0] ?? null,
    aimag: dealer?.aimag ?? 'ub',
    district: dealer?.district ?? null,
    externalUrl: item.url,
  };
}

async function insert(source: ImportSource, dealer: Dealer | null, item: ImportItem, first: boolean): Promise<void> {
  const values = columnsOf(item, dealer) as NewListing;
  const status = item.sold ? 'sold' : item.problems.length ? 'pending' : 'active';
  // Анхны таталтад эх сайтын огноог хадгална. Дараа нэмэгдсэнийг манайд гарсан цагаар: эс бөгөөс "шинэ зар" мэдэгдэл алгасна.
  const publishedAt = status === 'pending' ? null : ((first || item.sold) && item.publishedAt) || new Date();
  const [row] = await db
    .insert(listings)
    .values({
      ...values, status, source: 'import', importSourceId: source.id, dealerId: source.dealerId, externalId: item.externalId,
      flags: status === 'pending' ? ['import_check'] : [], publishedAt, soldAt: item.sold ? item.soldAt ?? new Date() : null,
      searchText: searchTextOf(values),
    })
    .returning();
  await attachPhotos(row);
  if (status !== 'active') return;
  await db.insert(priceHistory).values({ listingId: row.id, price: row.price, at: publishedAt! });
  await emitListing('listing.created', row.id);
}

/** jsonb талбарын нэрсийн дарааллыг сольж хадгалдаг тул бичвэрээр нь биш, утгаар нь тулгана. */
const same = (a: unknown, b: unknown): boolean =>
  isDeepStrictEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)));

/** Зөвхөн үнэхээр өөрчлөгдсөн багана. Өөрчлөлтгүй бол null. */
function changes(old: Listing, item: ImportItem, dealer: Dealer | null): Partial<NewListing> | null {
  const next = columnsOf(item, dealer);
  const out: Partial<NewListing> = {};
  if (item.waiting || (old.status === 'sold' && item.sold)) delete next.photos;
  for (const key of Object.keys(next) as (keyof Listing & keyof NewListing)[]) {
    if (!same(old[key], next[key])) Object.assign(out, { [key]: next[key] ?? null });
  }
  if (item.sold) {
    // Зарагдсаны дараа ч зургийг нь үлдээнэ: хадгалсан хүн машинаа таних хэрэгтэй.
    if (old.status !== 'sold' && old.status !== 'rejected') Object.assign(out, { status: 'sold', soldAt: item.soldAt ?? new Date(), photos: old.photos });
  } else if ((old.status === 'sold' || old.status === 'archived') && !old.flags.includes('rejected')) {
    Object.assign(out, { status: item.problems.length ? 'pending' : 'active', soldAt: null });
  } else if (old.status === 'pending' && !item.problems.length && old.flags.every((f) => f === 'import_check')) {
    Object.assign(out, { status: 'active', flags: [] });
  } else if (old.status === 'active' && item.problems.length && !old.flags.includes('import_check')) {
    Object.assign(out, { status: 'pending', flags: ['import_check'] });
  }
  if (out.status === 'active' && !old.publishedAt) out.publishedAt = new Date();
  return Object.keys(out).length ? out : null;
}

async function announce(old: Listing, row: Listing): Promise<void> {
  if (old.status !== 'active' && row.status === 'active') await emitListing('listing.created', row.id);
  else if (old.status === 'active' && row.status === 'sold') await emitListing('listing.sold', row.id);
  else if (old.status === 'active' && row.status !== 'active') await emitListing('listing.removed', row.id);
  else if (row.status === 'active') await emitListing('listing.updated', row.id);
}
