import 'server-only';
import { and, asc, count, desc, eq, gt, inArray, lt, ne, sql, type SQL } from 'drizzle-orm';
import { cache } from 'react';
import { db } from '@/db';
import { dealers, listings, type Dealer, type Listing } from '@/db/schema';
import { isId, type Card } from '@/lib/listing';
import { toCard } from './card';
import { findCards } from './search';

export type Detail = { listing: Listing; dealer: Dealer | null; card: Card };

/** Нэг хүсэлтэд metadata, хуудас хоёр хамт ашиглана. Утас, хаяг дотор нь бий: дэлгэц рүү бүтнээр нь дамжуулахгүй. */
export const getDetail = cache(async (id: number): Promise<Detail | null> => {
  if (!isId(id)) return null;
  const [row] = await db
    .select({ listing: listings, dealer: dealers })
    .from(listings)
    .leftJoin(dealers, eq(dealers.id, listings.dealerId))
    .where(eq(listings.id, id));
  return row ? { ...row, card: toCard(row.listing, row.dealer) } : null;
});

/** Ижил загвар эхэлж, дараа нь ойролцоо үнэтэй ижил төрлийн машин. */
export async function similarCars(l: Listing, limit = 8): Promise<Card[]> {
  const live = and(eq(listings.status, 'active'), ne(listings.id, l.id));
  const near: SQL[] = [sql`abs(${listings.price} - ${l.price})`, desc(listings.id)];
  const same = await findCards(and(live, eq(listings.make, l.make), eq(listings.model, l.model)), near, limit);
  if (same.length >= limit || !l.body || !l.price) return same;
  const others = await findCards(
    and(live, ne(listings.model, l.model), eq(listings.body, l.body), gt(listings.price, Math.round(l.price * 0.7)), lt(listings.price, Math.round(l.price * 1.35))),
    near, limit - same.length,
  );
  return [...same, ...others];
}

/** Авто худалдаанууд, зарагдаж байгаа машины тоотой нь. */
export async function dealerList(): Promise<(Dealer & { count: number })[]> {
  const n = count(listings.id);
  const rows = await db.select({ dealer: dealers, count: n }).from(dealers)
    .leftJoin(listings, and(eq(listings.dealerId, dealers.id), eq(listings.status, 'active')))
    .groupBy(dealers.id).orderBy(desc(n), asc(dealers.name)).limit(100);
  return rows.map((r) => ({ ...r.dealer, count: r.count }));
}

export const getDealer = cache(async (slug: string): Promise<Dealer | null> => {
  // Хаягийн мөрөөс дурын тэмдэгт ирж болно, Postgres зарим нь дээр алдаа өгдөг.
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [row] = await db.select().from(dealers).where(inArray(dealers.slug, [slug]));
  return row ?? null;
});
