import 'server-only';
import { and, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { dealers, type Listing, listings } from '@/db/schema';
import { type Filters, filtersToParams, parseFilters, searchHref } from '@/domain/filters';
import type { AdvisorCars, AdvisorMessage } from '@/lib/advisor';
import { isId, type Card } from '@/lib/listing';
import { cardColumns, cardDealer, toCard } from '../listings/card';
import { cardsByIds, countListings, listingWhere, orderOf } from '../listings/search';

/** Сангийн хэлбэр: картыг биш, дугаарыг нь хадгална. Нээх бүрд үнэ, төлөв шинээрээ гарна. */
export type StoredCars = { title: string; items: { id: number; note: string }[]; query: string };
export type Stored = { role: 'user' | 'assistant'; text: string; cars?: StoredCars[]; replies?: string[]; ask?: 'budget' | 'use' };
/** Картаас гадна зөвлөгөөнд хэрэгтэй багана. Нэг асуултад 300 хүртэл зар уншдаг тул бусдыг нь сангаас авахгүй. */
const columns = {
  ...cardColumns, make: listings.make, model: listings.model, body: listings.body, seats: listings.seats,
  features: listings.features, plateRegion: listings.plateRegion, barter: listings.barter,
};
export type Found = { l: Pick<Listing, Exclude<keyof typeof columns, 'photoCount'>>; card: Card };

async function load(where: SQL | undefined, order: SQL[], limit: number): Promise<Found[]> {
  const rows = await db.select({ l: columns, d: cardDealer }).from(listings).leftJoin(dealers, eq(dealers.id, listings.dealerId))
    .where(where).orderBy(...order).limit(limit);
  return rows.map(({ l, d }) => ({ l, card: toCard(l, d) }));
}

/** Шүүлтүүрт таарсан зарууд. VIP эсэх энд ямар ч нөлөөгүй. Олон бол эхний 300-г авна, total нь үргэлж бүтэн тоо. */
export async function candidates(f: Filters, limit = 300): Promise<{ found: Found[]; total: number }> {
  const [found, total] = await Promise.all([
    load(listingWhere(f), f.sort === 'recommended' ? [desc(listings.publishedAt)] : orderOf(f.sort), limit), countListings(f),
  ]);
  return { found, total };
}

/** Идэвхтэй зарууд дугаараар нь, өгсөн дарааллаар. */
export async function foundByIds(ids: readonly number[]): Promise<Found[]> {
  const known = ids.filter(isId);
  if (!known.length) return [];
  const rows = await load(and(inArray(listings.id, known), eq(listings.status, 'active')), [desc(listings.id)], 100);
  return rows.sort((a, b) => ids.indexOf(a.l.id) - ids.indexOf(b.l.id));
}

export const queryOf = (f: Filters) => filtersToParams({ ...f, q: '', page: 1 }).toString();

export async function hydrateCars(b: StoredCars): Promise<AdvisorCars | null> {
  const f = parseFilters(new URLSearchParams(b.query));
  const [cards, total] = await Promise.all([cardsByIds(b.items.map((i) => i.id)), countListings(f)]);
  const items = b.items.flatMap((i) => { const card = cards.find((c) => c.id === i.id); return card ? [{ card, note: i.note }] : []; });
  return items.length ? { title: b.title, items, total, href: searchHref(f) } : null;
}

export const hydrate = async (m: Stored): Promise<AdvisorMessage> => ({
  role: m.role, text: m.text, replies: m.replies ?? [],
  cars: (await Promise.all((m.cars ?? []).map(hydrateCars))).filter((c): c is AdvisorCars => !!c),
});
