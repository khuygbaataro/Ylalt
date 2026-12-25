import 'server-only';
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { db, type Tx } from '@/db';
import {
  consents, listings, messengerThreads, priceHistory, uploads, user, type Listing, type ListingSource, type NewListing, type User,
} from '@/db/schema';
import { resolveCar } from '@/domain/cars';
import { MIN_PHOTOS, missingFields, type ListingInput, type ListingPatch } from '@/domain/listing-input';
import { COLORS, DRIVES, FUELS, labelOf } from '@/domain/options';
import { placeLabel, UB } from '@/domain/places';
import { looseText, slugify } from '@/domain/text';
import { isId } from '@/lib/listing';
import { AppError, forbidden, notFound } from '../errors';
import { audit, emitListing, notify } from '../events';
import { dropUploads } from '../photos';
import { getSetting } from '../settings';
import { hrefOf, listingTitle } from './card';
import { checkListing, findDuplicate } from './checks';
import { refreshMarket } from './market';

/** Зар үүсгэх, засах, нийтлэх бүх дүрэм энд. Сайт, Messenger, API, импорт бүгд эндээс дуудна. */

export type Actor = Pick<User, 'id' | 'role' | 'dealerId'>;
export const CONSENT_VERSION = '2026-12';

const staff = (a: Actor) => a.role === 'admin' || a.role === 'moderator';
export const canEdit = (l: Pick<Listing, 'userId' | 'dealerId'>, a: Actor | null | undefined): boolean =>
  !!a && (staff(a) || l.userId === a.id || (l.dealerId !== null && l.dealerId === a.dealerId));

export async function getListing(id: number): Promise<Listing | null> {
  if (!isId(id)) return null;
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  return row ?? null;
}

export async function ownListing(actor: Actor, id: number): Promise<Listing> {
  const l = await getListing(id);
  if (!l) throw notFound();
  if (!canEdit(l, actor)) throw forbidden();
  return l;
}

/** Импортын зарыг эх сайт нь удирдана: энд өөрчилсөн нь 15 минутын дараа буцаад солигдоно. */
function notImported(l: Listing, actor: Actor): void {
  if (l.source === 'import' && !staff(actor)) throw new AppError('Энэ зар өөр сайтаас автоматаар орж ирдэг. Эх сайт дээрээ засна уу.', 409);
}

/** Хайлтад таарах бүх үг: "tsagaan prius hoino zootoi" гэх мэт үлдэгдэл үгээр олно. */
export function searchTextOf(l: Pick<NewListing,
  'makeName' | 'modelName' | 'series' | 'trim' | 'year' | 'color' | 'fuel' | 'drive' | 'aimag' | 'district' | 'refCode' | 'description'
>): string {
  return looseText([
    l.makeName, l.modelName, l.series, l.trim, l.year, labelOf(COLORS, l.color), labelOf(FUELS, l.fuel),
    labelOf(DRIVES, l.drive), placeLabel(l.aimag ?? UB, l.district ?? null), l.refCode, l.description,
  ].filter(Boolean).join(' ')).slice(0, 6000);
}

/** Маягтын утгыг хүснэгтийн баганууд болгоно. */
export function toColumns(input: ListingPatch, before?: Listing): Partial<NewListing> {
  const { brand, model, ...rest } = input;
  const out: Partial<NewListing> = { ...rest };
  if (brand !== undefined || model !== undefined) {
    const car = resolveCar(brand ?? before?.makeName ?? '', model ?? [before?.modelName, before?.series].filter(Boolean).join(' '));
    Object.assign(out, {
      make: car.make, makeName: car.makeName, model: car.model, modelName: car.modelName,
      series: car.series, seriesKey: car.series ? slugify(car.series) : null, trim: car.trim,
    });
  }
  if (out.aimag && out.aimag !== UB) out.district = null;
  if (out.leasing && !out.leasing.length) out.downPercent = null;
  const plate = out.plate === undefined ? before?.plate : out.plate;
  if (plate !== 'with_plate' && (out.plate !== undefined || out.plateRegion)) out.plateRegion = null;
  return out;
}

export async function createListing(
  owner: { userId: string | null; dealerId?: number | null },
  input: Pick<ListingInput, 'brand' | 'model' | 'year'> & ListingPatch,
  source: ListingSource = 'web',
  /** Зөвхөн API: илгээгчийн өөрийн дугаар. Ижил дугаараар дахин ирвэл байгаа зарыг буцаана. */
  externalId: string | null = null,
): Promise<Listing> {
  const same = async () => (await db.select().from(listings)
    .where(and(eq(listings.userId, owner.userId!), eq(listings.source, 'api'), eq(listings.externalId, externalId!))))[0];
  const byApi = source === 'api' && !!externalId && !!owner.userId;
  const old = byApi && (await same());
  if (old) return old;
  const values = toColumns(input) as NewListing;
  await ownPhotos([owner.userId], values.photos ?? [], []);
  const [row] = await db
    .insert(listings)
    .values({ ...values, ...owner, source, externalId: byApi ? externalId : null, status: 'draft', searchText: searchTextOf(values) })
    .onConflictDoNothing()
    .returning();
  if (!row) return same();
  await attachPhotos(row);
  return row;
}

/** Зарын эзэн, засаж байгаа хүн хоёрын байршуулсан зургийг л ашиглана: өөр хүний зураг, гадны хаяг оруулахаас сэргийлнэ. */
async function ownPhotos(owners: (string | null)[], photos: { src: string }[], already: { src: string }[]): Promise<void> {
  const known = new Set(already.map((p) => p.src));
  const fresh = photos.map((p) => p.src).filter((src) => !known.has(src));
  if (!fresh.length) return;
  const ids = owners.filter((id): id is string => !!id);
  const rows = await db
    .select({ key: uploads.key })
    .from(uploads)
    .where(and(inArray(uploads.key, fresh), ids.length ? inArray(uploads.userId, ids) : isNull(uploads.userId)));
  if (rows.length !== new Set(fresh).size) throw new AppError('Зургийг дахин оруулна уу.', 400, { photos: 'Зураг олдсонгүй' });
}

/** Зарт орсон зургийг тэмдэглэнэ: цэвэрлэгээ устгахгүй, хуулсан зургийг эндээс таньдаг. */
export async function attachPhotos(l: Pick<Listing, 'id' | 'photos'>): Promise<void> {
  const keys = l.photos.map((p) => p.src);
  await db.update(uploads).set({ listingId: null }).where(eq(uploads.listingId, l.id));
  if (keys.length) await db.update(uploads).set({ listingId: l.id }).where(inArray(uploads.key, keys));
}

/** Хувь хүн зураг, үнэ, машинаа их өөрчилбөл дахин шалгана: сайн зараар нийтлээд дараа нь солихоос сэргийлнэ. */
const RECHECK = ['price', 'photos', 'brand', 'model', 'year', 'description', 'phone', 'contactName'] as const;

export async function updateListing(actor: Actor, id: number, patch: ListingPatch): Promise<Listing> {
  const before = await ownListing(actor, id);
  notImported(before, actor);
  if (before.status === 'sold' && !staff(actor)) throw new AppError('Зарагдсан машины зарыг засахгүй. Эхлээд дахин нийтэлнэ үү.', 409);
  const values = toColumns(patch, before);
  if (patch.photos) await ownPhotos([before.userId, actor.id], patch.photos, before.photos);
  // Хугацаа дууссан зарын хуудас хаагддаггүй тул түүнийг ч адил шалгана.
  const live = ['active', 'pending', 'expired'].includes(before.status);
  if (live) {
    const missing = missingFields({ ...before, ...values } as Listing, 1);
    if (Object.keys(missing).length) throw new AppError('Дутуу мэдээлэл байна.', 422, missing);
  }
  let row = await write(before, values);
  if (patch.photos) await attachPhotos(row);
  if (live && !staff(actor) && RECHECK.some((k) => patch[k] !== undefined)) row = await recheck(before, row);
  if (before.status === 'active') await emitListing(row.status === 'active' ? 'listing.updated' : 'listing.removed', id);
  if (row.status === 'active' && carOrPriceChanged(before, row)) await refreshMarket(row);
  return row;
}

const carOrPriceChanged = (a: Listing, b: Listing) =>
  a.price !== b.price || a.year !== b.year || a.mileage !== b.mileage || a.model !== b.model || a.seriesKey !== b.seriesKey;

/** Үнэ, хайлтын бичвэр, үнийн түүхийг хамт шинэчилж бичнэ. */
export async function write(before: Listing, values: Partial<NewListing>): Promise<Listing> {
  const next = { ...before, ...values };
  return db.transaction(async (tx) => {
    const set: Partial<NewListing> = { ...values, searchText: searchTextOf(next) };
    if (values.price !== undefined && values.price !== before.price && before.publishedAt) {
      // Өмнөх 30 хоногийн хамгийн бага үнэтэй л харьцуулна: үнээ өсгөөд буулгаж "хямдрал" зохиох боломжгүй.
      const [lowest] = await tx
        .select({ price: sql<string | null>`min(${priceHistory.price})` })
        .from(priceHistory)
        .where(and(eq(priceHistory.listingId, before.id), gte(priceHistory.at, new Date(Date.now() - 30 * 86_400_000))));
      const reference = Math.min(before.price || Infinity, Number(lowest?.price ?? Infinity));
      set.oldPrice = next.price && Number.isFinite(reference) && next.price < reference ? reference : null;
      await tx.insert(priceHistory).values({ listingId: before.id, price: next.price });
    }
    const [row] = await tx.update(listings).set(set).where(eq(listings.id, before.id)).returning();
    return row;
  });
}

const srcs = (l: Listing) => l.photos.map((p) => p.src).join();
/** Хүн нэг удаа зөвшөөрсөн эргэлзээг яг тэр хэсгийг нь дахин өөрчилбөл л дахин хянана. */
const TOUCHED: Record<string, (a: Listing, b: Listing) => boolean> = {
  suspicious_text: (a, b) => a.description !== b.description || a.trim !== b.trim || a.contactName !== b.contactName,
  copied_photo: (a, b) => srcs(a) !== srcs(b),
  shared_phone: (a, b) => a.phone !== b.phone,
  cheap: (a, b) => b.price < a.price || a.model !== b.model || a.year !== b.year,
};

/** Шинэ эргэлзээ гарвал хүн хянана. Шалгагдаж буй зарынхаа шалтгааныг бүгдийг нь засвал хүлээлгэлгүй гаргана. */
async function recheck(before: Listing, l: Listing): Promise<Listing> {
  const { flags } = await checkListing(l);
  const waiting = l.status === 'pending';
  if (!waiting && flags.every((f) => l.flags.includes(f) && !TOUCHED[f]?.(before, l))) return l;
  const over = !!l.expiresAt && l.expiresAt < new Date();
  const status = flags.length ? 'pending' : over ? 'expired' : 'active';
  const [row] = await db.update(listings)
    .set({ flags, status, ...(status === 'active' && { publishedAt: l.publishedAt ?? new Date() }) }).where(eq(listings.id, l.id)).returning();
  if (waiting && status === 'active') await wentLive(row, !l.publishedAt);
  return row;
}

export async function hasConsent(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: consents.id })
    .from(consents)
    .where(and(eq(consents.userId, userId), eq(consents.kind, 'publish_contact'), eq(consents.version, CONSENT_VERSION)))
    .limit(1);
  return !!row;
}

const DAY = 86_400_000;
/** Зар харагдах хугацаа. Төлсөн VIP хоногоосоо өмнө дуусахгүй. */
const term = (days: number) => sql`greatest(now() + make_interval(days => ${days}::int), ${listings.vipUntil})`;

/** Нийтэлнэ. Шалгалтад тэнцвэл шууд, үгүй бол модератор хянах хүртэл "pending". */
export async function publishListing(actor: Actor, id: number, options: { consent?: boolean } = {}): Promise<Listing> {
  const l = await ownListing(actor, id);
  if (l.status === 'active' || l.status === 'pending') return l;
  notImported(l, actor);
  const missing = missingFields(l, l.source === 'api' ? 1 : MIN_PHOTOS);
  if (Object.keys(missing).length) throw new AppError('Дутуу мэдээлэл байна.', 422, missing);

  if (l.userId && !(await hasConsent(l.userId))) {
    if (!options.consent) {
      throw new AppError('Утас, нэр, байршлаа зар дээр харуулахыг зөвшөөрнө үү.', 422, { consent: 'Зөвшөөрлөө тэмдэглэнэ үү' });
    }
    await db.insert(consents).values({ userId: l.userId, listingId: l.id, kind: 'publish_contact', version: CONSENT_VERSION });
  }

  const duplicate = await findDuplicate(l);
  if (duplicate) throw new AppError(`Энэ машиныг аль хэдийн зарласан байна (зар №${duplicate}). Тэр зараа засаарай.`, 409);

  const rules = await getSetting('listing');
  if (!l.dealerId && !staff(actor)) {
    const [today] = await db
      .select({ n: count() })
      .from(listings)
      .where(and(eq(listings.userId, actor.id), ne(listings.id, l.id), or(
        gte(listings.publishedAt, new Date(Date.now() - DAY)),
        // Шалгуулж байгаа, хараахан гараагүй зар: илгээсэн өдөр нь дуусах өдрөөсөө rules.days хоногийн өмнө.
        and(isNull(listings.publishedAt), gte(listings.expiresAt, new Date(Date.now() + (rules.days - 1) * DAY))),
      )));
    if (today.n >= rules.freePerDay) throw new AppError(`Нэг өдөрт ${rules.freePerDay} хүртэл зар оруулна. Маргааш үргэлжлүүлээрэй.`, 429);
  }

  const { flags, market } = await checkListing(l);
  const pending = flags.length > 0 && !staff(actor);
  const [row] = await db
    .update(listings)
    .set({
      status: pending ? 'pending' : 'active', flags, market, rating: market?.rating ?? null,
      diffPercent: market?.diffPercent ?? null, rejectReason: pending ? l.rejectReason : null,
      // Анх нийтэд гарсан цаг. Шалгаж байхад тавихгүй: эс бөгөөс зөвшөөрөхөд "шинэ зар" мэдэгдэл алгасна.
      publishedAt: l.publishedAt ?? (pending ? null : new Date()), expiresAt: term(rules.days), soldAt: null,
    })
    .where(eq(listings.id, l.id))
    .returning();
  if (!pending) await wentLive(row, !l.publishedAt);
  return row;
}

/** Анх удаа гарахад үнийн түүх эхэлнэ. */
async function wentLive(l: Listing, first: boolean): Promise<void> {
  if (first) await db.insert(priceHistory).values({ listingId: l.id, price: l.price });
  await emitListing('listing.created', l.id);
  await refreshMarket(l);
}

/** Эзэн нь хийж болох үйлдлүүд. */
export async function setListingState(actor: Actor, id: number, action: 'sold' | 'archive' | 'renew'): Promise<Listing> {
  const l = await ownListing(actor, id);
  notImported(l, actor);
  if (action === 'sold') {
    if (l.status === 'sold') return l;
    // Зарагдсан зар нийтэд харагддаг: шалгаж буй, татгалзсан зар үүгээр тойрч гарахгүй.
    if (l.status !== 'active' && l.status !== 'expired') throw new AppError('Нийтлэгдсэн зарыг л зарагдсан гэж тэмдэглэнэ.', 409);
  }
  const wasLive = l.status === 'active';
  if (action === 'renew') {
    if (l.status !== 'active') return publishListing(actor, id);
    const { days } = await getSetting('listing');
    const [row] = await db.update(listings).set({ expiresAt: term(days) }).where(eq(listings.id, id)).returning();
    return row;
  }
  // VIP хугацааг хөндөхгүй: андуурч дарсан хүн дахин нийтлэхэд үлдсэн хоног нь хэвээр.
  const [row] = await db
    .update(listings)
    .set(action === 'sold' ? { status: 'sold', soldAt: new Date() } : { status: 'archived' })
    .where(and(eq(listings.id, id), eq(listings.status, l.status)))
    .returning();
  if (!row) throw new AppError('Зарын төлөв өөрчлөгдсөн байна. Хуудсаа дахин ачаална уу.', 409);
  if (wasLive) await emitListing(action === 'sold' ? 'listing.sold' : 'listing.removed', id);
  return row;
}

/**
 * VIP хугацааг нэмнэ. Захиалгын transaction дотроос дуудна. Зар идэвхгүй бол null: мөнгийг нь яахыг дуудагч шийднэ.
 * Зарын хугацаа нь VIP-ээс өмнө дуусах байвал хамт сунгана. Хугацаагүй (импортын) зар хэвээр.
 */
export async function extendVip(tx: Tx, id: number, days: number): Promise<Listing | null> {
  const until = sql`greatest(coalesce(${listings.vipUntil}, now()), now()) + make_interval(days => ${days}::int)`;
  const [row] = await tx.update(listings)
    .set({ vipUntil: until, expiresAt: sql`case when ${listings.expiresAt} is null then null else greatest(${listings.expiresAt}, ${until}) end` })
    .where(and(eq(listings.id, id), eq(listings.status, 'active'))).returning();
  return row ?? null;
}

/** Мөнгийг нь буцаасан хоногийг хасна. Буулгасан зар дээр ч хасна: дараа сэргээхэд үнэгүй VIP болохгүй. */
export async function cutVip(tx: Tx, id: number, days: number): Promise<void> {
  await tx.update(listings).set({ vipUntil: sql`${listings.vipUntil} - make_interval(days => ${days}::int)` }).where(eq(listings.id, id));
}

/** Messenger-ээр бэлдсэн эзэнгүй ноорогийг нэвтэрсэн хүнд нь өгнө. Нэг ноорог нэг л хүнд очно. */
export async function claimDraft(u: Pick<User, 'id' | 'name'>, id: number): Promise<Listing> {
  return db.transaction(async (tx) => {
    const [l] = await tx.update(listings)
      .set({ userId: u.id, contactName: sql`coalesce(nullif(${listings.contactName}, ''), ${u.name})` })
      .where(and(eq(listings.id, id), isNull(listings.userId), eq(listings.source, 'messenger'), eq(listings.status, 'draft'))).returning();
    if (!l) {
      const [now] = await tx.select().from(listings).where(eq(listings.id, id));
      if (now?.userId === u.id) return now;
      throw now ? new AppError('Энэ зарыг өөр бүртгэлээр авсан байна.', 409) : notFound();
    }
    if (l.photos.length) await tx.update(uploads).set({ userId: u.id }).where(and(inArray(uploads.key, l.photos.map((p) => p.src)), isNull(uploads.userId)));
    await tx.update(messengerThreads).set({ userId: u.id }).where(eq(messengerThreads.listingId, id));
    return l;
  });
}

/** Хоёр долоо хоног эзэн нь ирээгүй чатын ноорогийг утастай нь устгана. */
export async function dropUnclaimed(): Promise<number> {
  const gone = await db.delete(listings)
    .where(and(eq(listings.source, 'messenger'), eq(listings.status, 'draft'), isNull(listings.userId), lt(listings.createdAt, new Date(Date.now() - 14 * DAY)))).returning({ id: listings.id });
  return gone.length;
}

/** Чатын мэдээллээ устгуулсан хүний, хэний ч болоогүй ноорог. */
export async function dropDraft(id: number): Promise<void> {
  await db.delete(listings).where(and(eq(listings.id, id), isNull(listings.userId), eq(listings.status, 'draft')));
}

/** Нийтлээгүй ноорогийг бүрмөсөн устгана. Нийтэлсэн зарыг архивлана (үнийн түүх, гомдлын бүртгэл үлдэнэ). */
export async function deleteDraft(actor: Actor, id: number): Promise<void> {
  const l = await ownListing(actor, id);
  if (l.status !== 'draft') throw new AppError('Нийтэлсэн зарыг устгахгүй, буулгана.', 409);
  await db.delete(listings).where(eq(listings.id, id));
}

export async function moderate(
  actor: Actor, id: number, decision: { approve: true } | { approve: false; reason: string },
): Promise<Listing> {
  if (!staff(actor)) throw forbidden();
  const l = await getListing(id);
  if (!l) throw notFound();
  const flags = l.flags.filter((f) => f !== 'rejected');
  const { days } = await getSetting('listing');
  const [row] = await db
    .update(listings)
    .set(decision.approve
      ? {
        status: 'active', flags, rejectReason: null, publishedAt: l.publishedAt ?? new Date(),
        // Шалгуулж хүлээсэн хугацаа зарын хоногоос хасагдахгүй. Импортын зар эх сайтаа дагадаг.
        ...(l.source !== 'import' && l.status !== 'active' && { expiresAt: term(days) }),
      }
      : { status: 'rejected', flags: [...flags, 'rejected'], rejectReason: decision.reason })
    .where(eq(listings.id, id))
    .returning();
  await audit(actor.id, decision.approve ? 'listing.approve' : 'listing.reject', `listing:${id}`, {
    flags: l.flags, ...(decision.approve ? {} : { reason: decision.reason }),
  });
  await notify(l.userId, decision.approve
    ? { title: `${listingTitle(l)} зар нийтлэгдлээ`, href: hrefOf(l) }
    : { title: `${listingTitle(l)} зарыг зөвшөөрсөнгүй`, body: decision.reason, href: `/zar-oruulah?id=${id}` });
  if (decision.approve && l.status !== 'active') await wentLive(row, !l.publishedAt);
  if (!decision.approve && l.status === 'active') await emitListing('listing.removed', id);
  return row;
}

/** Хугацаа дууссан зарыг буулгана. */
export async function expireListings(now = new Date()): Promise<{ expired: number }> {
  const rows = await db
    .update(listings)
    .set({ status: 'expired' })
    .where(and(eq(listings.status, 'active'), lt(listings.expiresAt, now)))
    .returning();
  for (const l of rows) {
    await emitListing('listing.removed', l.id);
    await notify(l.userId, {
      title: `${listingTitle(l)} зарын хугацаа дууслаа`, body: 'Зарагдаагүй бол нэг товшоод сунгаарай.', href: '/minii',
    });
  }
  return { expired: rows.length };
}

export type MyFilter = 'live' | 'draft' | 'done';
const STATES: Record<MyFilter, Listing['status'][]> = {
  live: ['active', 'pending', 'rejected'], draft: ['draft'], done: ['sold', 'expired', 'archived'],
};

/** Миний зарууд: өөрийн болон ажилладаг дилерийнх. */
export function myListings(u: Actor, which: MyFilter, limit = 100): Promise<Listing[]> {
  return db
    .select()
    .from(listings)
    .where(and(
      u.dealerId ? or(eq(listings.userId, u.id), eq(listings.dealerId, u.dealerId)) : eq(listings.userId, u.id),
      inArray(listings.status, STATES[which]),
    ))
    .orderBy(sql`(${listings.status} = 'active' and ${listings.vipUntil} > now()) is true desc`, desc(listings.updatedAt))
    .limit(limit);
}

/** Нэг зарын үнийн түүх: эхнээс нь. */
export const pricesOf = (id: number) =>
  db.select({ price: priceHistory.price, at: priceHistory.at }).from(priceHistory)
    .where(eq(priceHistory.listingId, id)).orderBy(asc(priceHistory.at)).limit(50);

/** Хүн бүртгэлээ устгахад: заруудыг буулгаж, нэр, утас, зураг, чатыг нь арилгана. Үнэ, он нь үнийн статистикт нэргүйгээр үлдэнэ. */
export async function forgetOwner(u: Pick<User, 'id'>): Promise<void> {
  const mine = eq(listings.userId, u.id);
  const live = await db.select({ id: listings.id }).from(listings).where(and(mine, eq(listings.status, 'active')));
  await db.delete(listings).where(and(mine, isNull(listings.publishedAt)));
  await db.update(listings).set({
    status: sql`case when ${listings.status} = 'sold' then 'sold' else 'archived' end`,
    contactName: '', phone: null, description: '', photos: [], video: null, vipUntil: null, searchText: '',
  }).where(mine);
  await db.delete(messengerThreads).where(eq(messengerThreads.userId, u.id));
  await dropUploads(eq(uploads.userId, u.id));
  for (const l of live) await emitListing('listing.removed', l.id);
}

export async function rememberPhone(userId: string, phone: string): Promise<void> {
  await db
    .update(user)
    .set({ phone, phoneVerifiedAt: sql`case when ${user.phone} = ${phone} then ${user.phoneVerifiedAt} else null end` })
    .where(eq(user.id, userId));
}
