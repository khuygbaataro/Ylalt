import 'server-only';
import { and, eq, gte, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { listings, type Listing } from '@/db/schema';
import { valuate, type PricePoint, type Valuation } from '@/domain/valuation';

type CarId = Pick<Listing, 'make' | 'model' | 'seriesKey'>;
type Point = PricePoint & { id: number };

const sameCar = (c: CarId): SQL | undefined =>
  and(
    eq(listings.make, c.make),
    eq(listings.model, c.model),
    c.seriesKey ? eq(listings.seriesKey, c.seriesKey) : isNull(listings.seriesKey),
  );

const YEAR_AGO = () => new Date(Date.now() - 365 * 86_400_000);

/** Ижил машины сүүлийн нэг жилийн үнүүд: зарагдаж байгаа ба зарагдсан. */
export async function pricePoints(car: CarId): Promise<Point[]> {
  const when = sql<Date>`coalesce(${listings.soldAt}, ${listings.publishedAt}, ${listings.createdAt})`;
  const rows = await db
    .select({
      id: listings.id, price: listings.price, year: listings.year, mileage: listings.mileage,
      userId: listings.userId, dealerId: listings.dealerId, phone: listings.phone, at: when.mapWith(listings.createdAt),
    })
    .from(listings)
    .where(and(sameCar(car), inArray(listings.status, ['active', 'sold']), gte(listings.price, 1_000_000), gte(when, YEAR_AGO())));
  return rows.map((r) => ({
    id: r.id, price: r.price, year: r.year, mileage: r.mileage, at: r.at.getTime(),
    seller: r.dealerId ? `d:${r.dealerId}` : r.userId ? `u:${r.userId}` : `p:${r.phone ?? r.id}`,
  }));
}

export type CarToValue = CarId & { id?: number; year: number; mileage: number | null; price: number };

/** Нэг машины зах зээлийн үнэ. Өөрийнх нь зарыг харьцуулалтад оруулахгүй. */
export async function valueCar(car: CarToValue): Promise<Valuation | null> {
  const points = (await pricePoints(car)).filter((p) => p.id !== car.id);
  return valuate({ year: car.year, mileage: car.mileage, price: car.price || null }, points);
}

/** Идэвхтэй бүх зарын үнийн харьцуулалтыг шинэчилнэ. Өөрчлөгдсөн мөрийг л бичнэ. */
export async function refreshMarket(only?: CarId): Promise<number> {
  const active = await db
    .select({
      id: listings.id, make: listings.make, model: listings.model, seriesKey: listings.seriesKey, year: listings.year,
      mileage: listings.mileage, price: listings.price, market: listings.market, rating: listings.rating,
    })
    .from(listings)
    .where(and(eq(listings.status, 'active'), only ? sameCar(only) : undefined));

  const groups = Map.groupBy(active, (l) => `${l.make}|${l.model}|${l.seriesKey ?? ''}`);
  let changed = 0;
  for (const cars of groups.values()) {
    const points = await pricePoints(cars[0]);
    for (const l of cars) {
      const market = valuate(
        { year: l.year, mileage: l.mileage, price: l.price || null }, points.filter((p) => p.id !== l.id),
      );
      if (JSON.stringify(market) === JSON.stringify(sortKeys(l.market, market)) && (market?.rating ?? null) === l.rating) continue;
      await db
        .update(listings)
        .set({ market, rating: market?.rating ?? null, diffPercent: market?.diffPercent ?? null, updatedAt: sql`${listings.updatedAt}` })
        .where(eq(listings.id, l.id));
      changed++;
    }
  }
  return changed;
}

/** jsonb түлхүүрийн дарааллыг өөрчилдөг тул харьцуулахын өмнө ижил болгоно. */
function sortKeys(saved: Valuation | null, like: Valuation | null): Valuation | null {
  if (!saved || !like) return saved;
  return Object.fromEntries(Object.keys(like).map((k) => [k, saved[k as keyof Valuation]])) as Valuation;
}

export type GuideRow = { year: number; count: number; low: number; median: number; high: number };
export type Guide = { rows: GuideRow[]; count: number; sellers: number; from: Date | null; to: Date | null };

/** Үнийн лавлах: тухайн загварын жил тус бүрийн дундаж. Нэг жилд 3-аас цөөн бол харуулахгүй. */
export async function priceGuide(car: CarId): Promise<Guide> {
  const points = (await pricePoints(car)).filter((p) => p.price >= 1_000_000);
  const middle = median(points.map((p) => p.price));
  const good = points.filter((p) => p.price > middle * 0.4 && p.price < middle * 2.5);
  const rows = [...Map.groupBy(good, (p) => p.year)]
    .filter(([, list]) => list.length >= 3)
    .map(([year, list]) => {
      const prices = list.map((p) => p.price).sort((a, b) => a - b);
      return { year, count: list.length, low: at(prices, 0.25), median: at(prices, 0.5), high: at(prices, 0.75) };
    })
    .sort((a, b) => b.year - a.year);
  const times = good.map((p) => p.at);
  return {
    rows,
    count: good.length,
    sellers: new Set(good.map((p) => p.seller)).size,
    from: times.length ? new Date(Math.min(...times)) : null,
    to: times.length ? new Date(Math.max(...times)) : null,
  };
}

const at = (sorted: number[], q: number) => Math.round(sorted[Math.round((sorted.length - 1) * q)] / 100_000) * 100_000;
const median = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);

export type GuideCar = { make: string; makeName: string; model: string; modelName: string; series: string | null; seriesKey: string | null; count: number };

/** Үнийн мэдээлэл хангалттай загварууд, олонтой нь эхэнд. */
export async function guideCars(min = 8): Promise<GuideCar[]> {
  const n = sql<number>`count(*)::int`;
  return db
    .select({
      make: listings.make, makeName: sql<string>`max(${listings.makeName})`, model: listings.model,
      modelName: sql<string>`max(${listings.modelName})`, series: sql<string | null>`max(${listings.series})`,
      seriesKey: listings.seriesKey, count: n,
    })
    .from(listings)
    .where(and(
      inArray(listings.status, ['active', 'sold']), gte(listings.price, 1_000_000),
      or(isNotNull(listings.soldAt), isNotNull(listings.publishedAt)),
    ))
    .groupBy(listings.make, listings.model, listings.seriesKey)
    .having(sql`count(*) >= ${min}`)
    .orderBy(sql`count(*) desc`);
}

let top: { guide: Guide & { car: GuideCar }; until: number } | undefined;

/** Хамгийн олон зартай загварын үнэ, нүүр хуудсанд. Олон зуун үнээс боддог тул хариуг нь 10 минут санана. */
export async function topGuide(): Promise<(Guide & { car: GuideCar }) | null> {
  if (top && Date.now() < top.until) return top.guide;
  const [car] = await guideCars(20);
  if (!car) return null;
  top = { guide: { car, ...(await priceGuide(car)) }, until: Date.now() + 10 * 60_000 };
  return top.guide;
}
