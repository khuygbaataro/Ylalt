import 'server-only';
import { inArray } from 'drizzle-orm';
import { db } from '@/db';
import { listings, type Listing } from '@/db/schema';
import { carKey } from '@/domain/filters';
import { missingFields } from '@/domain/listing-input';
import { replacePhones } from '@/domain/phone';
import { absoluteUrl } from '@/config/site';
import { listingPath, photoUrl, type Card } from '@/lib/listing';
import type { OwnListing, PublicListing } from './schema';

const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>().,]+/g;

/** Чөлөөт бичвэрээс утас, имэйлийг хасна. */
export const scrub = (text: string, put = ''): string => replacePhones(text.replace(EMAIL, put), () => put);
const line = (text: string) => scrub(text).replace(/\s+/g, ' ').trim();

export const photoLink = (src: string) => absoluteUrl(photoUrl(src, 1600));

/** Гадагш гарах цорын ганц хэлбэр: API, webhook, feed, MCP бүгд үүгээр дамжина. */
export function toPublic(card: Card, l: Listing): PublicListing {
  const title = line(card.title);
  const clean = title === card.title;
  return {
    id: l.id, url: absoluteUrl(clean ? card.href : listingPath(l.id, title, l.year)), status: l.status,
    title, car: clean ? carKey(l.make, l.model, l.seriesKey) : null,
    brand: line(l.makeName), model: line(l.modelName), series: l.series && line(l.series), trim: l.trim && line(l.trim),
    year: l.year, importYear: l.importYear, price: l.price, oldPrice: card.oldPrice, negotiable: l.negotiable, barter: l.barter, mileage: l.mileage,
    fuel: l.fuel, gearbox: l.gearbox, drive: l.drive, steering: l.steering, body: l.body, color: l.color, interior: l.interior,
    plate: l.plate, plateRegion: l.plateRegion, engineCc: l.engineCc, seats: l.seats, leasing: l.leasing, downPercent: l.downPercent, features: l.features,
    description: scrub(l.description ?? '', '(утас нь зарын хуудсанд)').trim(), video: l.video && scrub(l.video) === l.video ? l.video : null,
    photos: l.photos.map((p) => ({ url: photoLink(p.src), width: p.w ?? null, height: p.h ?? null })),
    aimag: l.aimag, district: l.district, place: card.place, vip: card.vip,
    market: l.market && { count: l.market.count, low: l.market.low, median: l.market.median, high: l.market.high, rating: l.market.rating, diffPercent: l.market.diffPercent },
    // Хувь хүний нэрийг зөвхөн сайт дээр харуулахыг зөвшөөрсөн: гадагш өгөхгүй.
    seller: card.seller.kind === 'dealer'
      ? { kind: 'dealer', name: line(card.seller.name), url: absoluteUrl(`/hudaldaa/${card.seller.slug}`) }
      : { kind: 'private', name: null, url: null },
    publishedAt: l.publishedAt?.toISOString() ?? null, updatedAt: l.updatedAt.toISOString(), soldAt: l.soldAt?.toISOString() ?? null,
  };
}

export const toOwn = (card: Card, l: Listing): OwnListing => ({
  ...toPublic(card, l), external_id: l.externalId, missing: l.status === 'draft' ? missingFields(l, 1) : {},
  rejectReason: l.status === 'rejected' ? l.rejectReason : null, expiresAt: l.expiresAt?.toISOString() ?? null,
});

/** Хайлтын картуудыг бүтэн мэдээлэлтэй нь, дарааллаар нь буцаана. */
export async function publicCards(cards: Card[]): Promise<PublicListing[]> {
  if (!cards.length) return [];
  const rows = new Map((await db.select().from(listings).where(inArray(listings.id, cards.map((c) => c.id)))).map((l) => [l.id, l]));
  return cards.flatMap((c) => { const l = rows.get(c.id); return l?.status === 'active' ? [toPublic(c, l)] : []; });
}
