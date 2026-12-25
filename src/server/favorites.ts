import 'server-only';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/db';
import { favorites, listings } from '@/db/schema';

const MAX = 200;

export async function setFavorite(userId: string, listingId: number, on: boolean): Promise<void> {
  if (on) return void (await addFavorites(userId, [listingId]));
  const gone = await db.delete(favorites).where(and(eq(favorites.userId, userId), eq(favorites.listingId, listingId))).returning({ id: favorites.listingId });
  if (gone.length) await bump([listingId], -1);
}

/** Нэвтрэхээс өмнө энэ төхөөрөмж дээр хадгалснуудыг бүртгэлтэй нь нэгтгээд бүгдийг буцаана. */
export async function addFavorites(userId: string, ids: readonly number[]): Promise<number[]> {
  const list = [...new Set(ids)].slice(0, MAX);
  if (list.length) {
    const rows = await db.select({ listingId: listings.id, price: listings.price }).from(listings)
      .where(and(inArray(listings.id, list), eq(listings.status, 'active')));
    if (rows.length) {
      const added = await db.insert(favorites).values(rows.map((r) => ({ ...r, userId }))).onConflictDoNothing().returning({ id: favorites.listingId });
      if (added.length) await bump(added.map((r) => r.id), 1);
    }
  }
  const all = await db.select({ id: favorites.listingId }).from(favorites).where(eq(favorites.userId, userId)).orderBy(desc(favorites.createdAt)).limit(MAX);
  return all.map((r) => r.id);
}

const bump = (ids: number[], by: number) =>
  db.update(listings).set({ favorites: sql`greatest(0, ${listings.favorites} + ${by})`, updatedAt: sql`${listings.updatedAt}` }).where(inArray(listings.id, ids));
