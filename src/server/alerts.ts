import 'server-only';
import { and, asc, count, eq, gt, lt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { favorites, listings, savedSearches } from '@/db/schema';
import { parseFilters } from '@/domain/filters';
import { formatPrice } from '@/domain/format';
import { notify } from './events';
import { hrefOf, listingTitle } from './listings/card';
import { listingWhere } from './listings/search';

/** Хадгалсан хайлтад шинэ зар орж ирсэн, хадгалсан машины үнэ буурсныг мэдэгдэнэ. */
export async function sendAlerts(): Promise<{ searches: number; drops: number }> {
  const now = new Date();
  let searches = 0;
  const saved = await db
    .select().from(savedSearches).where(eq(savedSearches.notify, true)).orderBy(asc(savedSearches.checkedAt)).limit(500);
  for (const s of saved) {
    const [row] = await db
      .select({ n: count() })
      .from(listings)
      .where(and(listingWhere(parseFilters(new URLSearchParams(s.query))), gt(listings.publishedAt, s.checkedAt)));
    await db.update(savedSearches).set({ checkedAt: now }).where(eq(savedSearches.id, s.id));
    if (!row.n) continue;
    searches++;
    await notify(s.userId, {
      title: `${row.n} шинэ зар: ${s.name}`, body: 'Хадгалсан хайлтад тань таарсан.', href: `/mashin?${s.query}&sort=new`,
    });
  }

  const drops = await db
    .select({ userId: favorites.userId, was: favorites.price, listing: listings })
    .from(favorites)
    .innerJoin(listings, eq(listings.id, favorites.listingId))
    .where(and(eq(listings.status, 'active'), gt(listings.price, 0), gt(favorites.price, 0), lt(listings.price, favorites.price)))
    .limit(500);
  for (const d of drops) {
    await notify(d.userId, {
      title: `${listingTitle(d.listing)} үнэ буурлаа`, body: `${formatPrice(d.was)} байсан, одоо ${formatPrice(d.listing.price)}.`, href: hrefOf(d.listing),
    });
  }
  // Үнэ өссөн ч хадгалсан үнийг шинэчилнэ: дараагийн бууралтыг зөв хэмжинэ.
  await db.execute(sql`update ${favorites} f set price = l.price from ${listings} l where l.id = f.listing_id and l.price > 0 and l.price <> f.price`);
  return { searches, drops: drops.length };
}
