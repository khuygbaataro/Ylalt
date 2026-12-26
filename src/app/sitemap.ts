import { desc, eq } from 'drizzle-orm';
import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/config/site';
import { db } from '@/db';
import { listings } from '@/db/schema';
import { hrefOf } from '@/server/listings/card';
import { dealerList } from '@/server/listings/detail';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { id, make, makeName, model, modelName, series, seriesKey, year, updatedAt } = listings;
  const cars = await db.select({ id, make, makeName, model, modelName, series, seriesKey, year, updatedAt })
    .from(listings).where(eq(listings.status, 'active')).orderBy(desc(listings.id)).limit(40_000);
  const models = new Set(cars.flatMap((c) => [`/mashin/${c.make}`, `/mashin/${c.make}/${c.model}`, ...(c.seriesKey ? [`/mashin/${c.make}/${c.model}/${c.seriesKey}`] : [])]));
  return [
    ...['/', '/mashin', '/zuvluh', '/unelgee', '/hudaldaa', '/tuslamj', '/hugjuulegch'].map((p) => ({ url: absoluteUrl(p) })),
    ...[...models].map((p) => ({ url: absoluteUrl(p) })),
    ...(await dealerList()).map((d) => ({ url: absoluteUrl(`/hudaldaa/${d.slug}`) })),
    ...cars.map((c) => ({ url: absoluteUrl(hrefOf(c)), lastModified: c.updatedAt })),
  ];
}
