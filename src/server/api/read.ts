import 'server-only';
import { carTitle, MAKES, resolveCar } from '@/domain/cars';
import { carKey, type Filters } from '@/domain/filters';
import { slugify } from '@/domain/text';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import { db } from '@/db';
import { dealers, listings } from '@/db/schema';
import { AppError, notFound } from '../errors';
import { toCard } from '../listings/card';
import { valueCar } from '../listings/market';
import { countListings, listingPage } from '../listings/search';
import { canEdit, type Actor } from '../listings/service';
import { publicCards, toOwn, toPublic } from './public';
import type { carsOut, listOut, OwnListing, priceOut, priceQuery, PublicListing } from './schema';

/** Унших үйлдлүүд. REST, MCP хоёр яг адилхан хариу өгнө. */

export async function findPublic(f: Filters, size: number): Promise<z.output<typeof listOut>> {
  const [total, cards] = await Promise.all([countListings(f), listingPage(f, size)]);
  return { data: await publicCards(cards), page: f.page, per_page: size, total, pages: Math.max(1, Math.ceil(total / size)) };
}

const VISIBLE = ['active', 'sold'];

/** Нийтэд харагдах зар. Эзэн нь ноорог, хугацаа дууссан зараа ч харна. */
export async function onePublic(id: number, actor: Actor | null = null): Promise<PublicListing | OwnListing> {
  // getDetail нь React-ийн cache ашигладаг тул эндээс шууд уншина: засварын дараах хариу хуучин байж болохгүй.
  const [row] = await db.select({ l: listings, dealer: dealers }).from(listings).leftJoin(dealers, eq(dealers.id, listings.dealerId)).where(eq(listings.id, id));
  if (!row) throw notFound();
  const card = toCard(row.l, row.dealer);
  if (canEdit(row.l, actor)) return toOwn(card, row.l);
  if (!VISIBLE.includes(row.l.status)) throw notFound();
  return toPublic(card, row.l);
}

export const carDictionary = (): z.output<typeof carsOut> => ({
  data: MAKES.map((m) => ({
    key: m.slug, name: m.name, country: m.country ?? null,
    models: m.models.map((x) => ({
      key: `${m.slug}.${x.slug}`, name: x.name, body: x.body ?? null,
      series: x.series.map((s) => ({ key: `${m.slug}.${x.slug}.${s.slug}`, name: s.value })),
    })),
  })),
});

const PRICE_NOTE = 'Сүүлийн нэг жилийн зар дээр бичсэн үнэ. Бодит тохирсон үнэ үүнээс өөр байж болно.';

export async function priceOf(q: z.output<typeof priceQuery>): Promise<z.output<typeof priceOut>> {
  const car = resolveCar(q.brand, q.model);
  if (!car.known) throw new AppError('Энэ загварыг танихгүй байна. Загварын нэрийг /cars-аас үзнэ үү.', 422, { model: 'Танихгүй загвар' });
  const seriesKey = car.series ? slugify(car.series) : null;
  const v = await valueCar({ ...car, seriesKey, year: q.year, mileage: q.km ?? null, price: 0 });
  return {
    title: carTitle(car), car: carKey(car.make, car.model, seriesKey), year: q.year, km: q.km ?? null,
    market: v && { count: v.count, low: v.low, median: v.median, high: v.high },
    note: v ? PRICE_NOTE : 'Ижил машины зар цөөн тул үнэ хэлэх боломжгүй.',
  };
}
