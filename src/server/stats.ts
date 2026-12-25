import 'server-only';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '@/db';
import { listings, listingStats, TRAFFIC_SOURCES, type TrafficSource } from '@/db/schema';
import { site } from '@/config/site';
import { hit } from './limits';

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|curl|wget|python|axios/i;
export const isBot = (userAgent: string | null): boolean => !userAgent || BOT.test(userAgent);

export const today = (at = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: site.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export const toSource = (value: unknown): TrafficSource =>
  (TRAFFIC_SOURCES as readonly unknown[]).includes(value) ? (value as TrafficSource) : 'other';

/** Нэг хүнийг өдөрт нэг л удаа тоолно. Идэвхгүй зарыг тоолохгүй. */
export async function track(kind: 'views' | 'contacts', listingId: number, visitor: string, source: TrafficSource): Promise<boolean> {
  if (!(await hit(`${kind}:${listingId}:${visitor}`, 1, 86_400)).ok) return false;
  const [row] = await db
    .update(listings)
    .set({ [kind]: sql`${listings[kind]} + 1`, updatedAt: sql`${listings.updatedAt}` })
    .where(and(eq(listings.id, listingId), eq(listings.status, 'active')))
    .returning({ id: listings.id });
  if (!row) return false;
  await db
    .insert(listingStats)
    .values({ listingId, day: today(), source, [kind]: 1 })
    .onConflictDoUpdate({
      target: [listingStats.listingId, listingStats.day, listingStats.source],
      set: { [kind]: sql`${listingStats[kind]} + 1` },
    });
  return true;
}

export type DayStat = { day: string; views: number; contacts: number };

/** Сүүлийн N хоногийн үзэлт, холбогдолт. Зар үзээгүй өдрийг 0-ээр нөхнө. */
export async function statsOf(listingId: number, days = 14): Promise<{ byDay: DayStat[]; bySource: { source: TrafficSource; views: number; contacts: number }[] }> {
  const from = today(new Date(Date.now() - (days - 1) * 86_400_000));
  const rows = await db
    .select()
    .from(listingStats)
    .where(and(eq(listingStats.listingId, listingId), gte(listingStats.day, from)))
    .orderBy(desc(listingStats.day));
  const byDay = Array.from({ length: days }, (_, i) => {
    const day = today(new Date(Date.now() - (days - 1 - i) * 86_400_000));
    const list = rows.filter((r) => r.day === day);
    return { day, views: list.reduce((s, r) => s + r.views, 0), contacts: list.reduce((s, r) => s + r.contacts, 0) };
  });
  const bySource = TRAFFIC_SOURCES.map((source) => {
    const list = rows.filter((r) => r.source === source);
    return { source, views: list.reduce((s, r) => s + r.views, 0), contacts: list.reduce((s, r) => s + r.contacts, 0) };
  }).filter((s) => s.views || s.contacts).sort((a, b) => b.views - a.views);
  return { byDay, bySource };
}
