import { z } from 'zod';
import { resolveCar } from '@/domain/cars';
import { slugify } from '@/domain/text';
import { route } from '@/server/http';
import { limit } from '@/server/limits';
import { valueCar } from '@/server/listings/market';
import { visitorOf } from '@/server/client';

const query = z.object({
  brand: z.string().min(1).max(40), model: z.string().min(1).max(60), year: z.coerce.number().int().min(1950).max(2100),
  mileage: z.coerce.number().int().min(0).max(2_000_000).optional(), price: z.coerce.number().int().min(0).optional(),
});

/** Зарагчид: ижил машинууд хэдээр зарагдаж байгааг үнээ тавихаас нь өмнө харуулна. */
export const GET = route(async (req) => {
  await limit(`value:${visitorOf(req.headers)}`, 120, 600);
  const q = query.parse(Object.fromEntries(new URL(req.url).searchParams));
  const car = resolveCar(q.brand, q.model);
  return { market: await valueCar({ ...car, seriesKey: car.series ? slugify(car.series) : null, year: q.year, mileage: q.mileage ?? null, price: q.price ?? 0 }) };
});
