import 'server-only';
import { and, desc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import { absoluteUrl, site } from '@/config/site';
import { db } from '@/db';
import { dealers, listings } from '@/db/schema';
import type { Body, Drive, Fuel, Gearbox } from '@/domain/options';
import { COLORS, labelOf } from '@/domain/options';
import { emptyFilters } from '@/domain/filters';
import { AIMAGS, CENTERS } from '@/domain/places';
import { shareImage } from '@/lib/listing';
import { notFound } from '../errors';
import { toCard } from '../listings/card';
import { getDealer } from '../listings/detail';
import { listingWhere } from '../listings/search';
import { toPublic } from './public';

/**
 * Facebook-ийн машины каталог. Commerce Manager энэ хаягийг өөрөө тогтмол татна.
 * Багана: developers.facebook.com/documentation/ads-commerce/marketing-api/auto-ads/reference (2026-12-24-нд тулгасан).
 */

const MAX_ROWS = 5000;
const IMAGES = 5;
const FUEL: Record<Fuel, string> = { petrol: 'GASOLINE', hybrid: 'HYBRID', plugin: 'HYBRID', electric: 'ELECTRIC', diesel: 'DIESEL', gas: 'OTHER' };
const GEAR: Record<Gearbox, string> = { automatic: 'AUTOMATIC', manual: 'MANUAL' };
const DRIVE: Record<Drive, string> = { fwd: 'FWD', rwd: 'RWD', awd: 'AWD' };
const BODY: Record<Body, string> = {
  suv: 'SUV', sedan: 'SEDAN', hatchback: 'HATCHBACK', wagon: 'WAGON', minivan: 'MINIVAN', pickup: 'TRUCK', van: 'VAN', coupe: 'COUPE', truck: 'TRUCK',
};

/** Хүснэгтийн програм "=…"-г томьёо гэж ажиллуулдаг тул саатуулна. */
export function csvCell(value: string | number | null | undefined): string {
  const s = String(value ?? '');
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export async function facebookCsv(dealerSlug: string | null): Promise<string> {
  if (dealerSlug && !(await getDealer(dealerSlug))) throw notFound('Авто худалдаа');
  // Үнэ, гүйлт, зураг, байршилгүй машиныг Facebook хүлээж авдаггүй.
  const rows = await db.select({ l: listings, dealer: dealers }).from(listings).leftJoin(dealers, eq(dealers.id, listings.dealerId))
    .where(and(listingWhere({ ...emptyFilters(), dealer: dealerSlug }), gt(listings.price, 0), isNotNull(listings.mileage), inArray(listings.aimag, Object.keys(CENTERS)), sql`jsonb_array_length(${listings.photos}) > 0`))
    .orderBy(desc(listings.publishedAt), desc(listings.id)).limit(MAX_ROWS);
  const table = rows.map(({ l, dealer }) => {
    const region = AIMAGS.find((a) => a.value === l.aimag)!.label;
    const [latitude, longitude] = CENTERS[l.aimag!];
    const p = toPublic(toCard(l, dealer), l);
    const images = l.photos.slice(0, IMAGES).map((x) => absoluteUrl(shareImage(x.src)));
    return {
      vehicle_id: p.id, title: `${p.title} ${p.year}`.slice(0, 500), description: (p.description || `${p.title} ${p.year}`).slice(0, 5000), url: p.url,
      ...Object.fromEntries(Array.from({ length: IMAGES }, (_, i) => [`image[${i}].url`, images[i] ?? ''])),
      make: p.brand, model: [p.model, p.series].filter(Boolean).join(' '), year: p.year, trim: p.trim?.slice(0, 50),
      'mileage.value': p.mileage, 'mileage.unit': 'KM', price: `${p.price} MNT`, state_of_vehicle: 'USED',
      transmission: l.gearbox && GEAR[l.gearbox as Gearbox], fuel_type: l.fuel && FUEL[l.fuel as Fuel],
      drivetrain: l.drive && DRIVE[l.drive as Drive], body_style: BODY[l.body as Body] ?? 'OTHER', exterior_color: labelOf(COLORS, l.color) || 'Бусад',
      'address.city': region, 'address.region': region, 'address.country': 'MN', latitude, longitude,
      dealer_name: (p.seller.name ?? site.name).slice(0, 100),
    };
  });
  const head = Object.keys(table[0] ?? { vehicle_id: 0, title: 0, description: 0, url: 0, 'image[0].url': 0, make: 0, model: 0, year: 0, price: 0 });
  return [head, ...table.map((r) => Object.values(r))].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
