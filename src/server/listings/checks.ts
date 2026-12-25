import 'server-only';
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { listings, uploads, type Listing } from '@/db/schema';
import type { Flag } from '@/domain/listing-input';
import { looseText } from '@/domain/text';
import type { Valuation } from '@/domain/valuation';
import { site } from '@/config/site';
import { valueCar } from './market';

/** Урьдчилж мөнгө авах луйвар, мөрийтэй тоглоом, зээлийн зар. Кирилл, латин аль алинд нь таарна. */
const BAD_PHRASES = [
  'урьдчилж мөнгө', 'урьдчилж төлбөр', 'мөнгөө шилжүүл', 'мөнгө шилжүүл', 'данс руу хий', 'барьцаа шилжүүл',
  'казино', 'бооцоо', '1xbet', 'мөрийтэй', 'зээл олгоно', 'крипто', 'биткойн',
].map((p) => looseText(p));
const LINK = /https?:\/\/|www\.|\bt\.me\b|\b[a-z0-9-]{2,}\.(?:com|net|org|ru|cn|shop|xyz|top|info|link|site|online|club|biz)\b/i;

export function hasSuspiciousText(text: string): boolean {
  const own = text.replaceAll(site.url, '').replaceAll(new URL(site.url).host, '');
  const loose = ` ${looseText(text)} `;
  return LINK.test(own) || BAD_PHRASES.some((p) => loose.includes(` ${p}`));
}

/** Нийтлэхийн өмнөх автомат шалгалт. Хоосон бол шууд нийтэлнэ, үгүй бол хүн хянана. */
export async function checkListing(l: Listing): Promise<{ flags: Flag[]; market: Valuation | null }> {
  const flags: Flag[] = [];
  const market = l.price ? await valueCar(l) : null;
  if (market?.diffPercent !== null && market && market.diffPercent! <= -30) flags.push('cheap');
  if (hasSuspiciousText(`${l.description}\n${l.trim ?? ''}\n${l.contactName}`)) flags.push('suspicious_text');
  if (await hasCopiedPhoto(l)) flags.push('copied_photo');
  if (l.phone && (await phoneOfOthers(l))) flags.push('shared_phone');
  // Татгалзсан зарыг хүн зөвшөөртөл өөрөө нийтлэгдэхгүй. Тэмдэг нь буулгаад сэргээхэд ч үлдэнэ.
  if (l.flags.includes('rejected')) flags.push('rejected');
  return { flags, market };
}

const ownedByOther = (l: Listing) =>
  l.userId ? or(isNull(listings.userId), ne(listings.userId, l.userId)) : undefined;

/** Зургийн хурууны хээ 64 битээс 5-аас цөөн зөрвөл ижил зураг гэж үзнэ (дахин шахсан, жижигрүүлсэн ч танина). */
async function hasCopiedPhoto(l: Listing): Promise<boolean> {
  const keys = l.photos.map((p) => p.src);
  if (!keys.length) return false;
  const mine = await db.select({ hash: uploads.hash }).from(uploads).where(inArray(uploads.key, keys));
  const hashes = mine.map((m) => m.hash).filter((h): h is string => !!h && /^[0-9a-f]{16}$/.test(h));
  if (!hashes.length) return false;
  const same = or(...hashes.map(
    (h) => sql`bit_count(('x' || ${uploads.hash})::bit(64) # ('x' || ${h})::bit(64)) < 5`,
  ));
  const [hit] = await db
    .select({ id: listings.id })
    .from(uploads)
    .innerJoin(listings, eq(listings.id, uploads.listingId))
    .where(and(sql`${uploads.hash} is not null`, ne(listings.id, l.id), inArray(listings.status, ['active', 'pending', 'sold']), ownedByOther(l), same))
    .limit(1);
  return !!hit;
}

async function phoneOfOthers(l: Listing): Promise<boolean> {
  if (l.dealerId) return false;
  const [hit] = await db
    .select({ id: listings.id })
    .from(listings)
    .where(and(eq(listings.phone, l.phone!), ne(listings.id, l.id), eq(listings.status, 'active'), ownedByOther(l)))
    .limit(1);
  return !!hit;
}

/** Нэг хүн нэг машинаа хоёр удаа зарласан эсэх. Дилерт адилхан машин олон байдаг тул шалгахгүй. */
export async function findDuplicate(l: Listing): Promise<number | null> {
  if (l.dealerId || !l.userId) return null;
  const [hit] = await db
    .select({ id: listings.id })
    .from(listings)
    .where(and(
      ne(listings.id, l.id),
      or(eq(listings.userId, l.userId), l.phone ? eq(listings.phone, l.phone) : undefined),
      inArray(listings.status, ['active', 'pending']),
      eq(listings.make, l.make), eq(listings.model, l.model), eq(listings.year, l.year),
      sql`${listings.seriesKey} is not distinct from ${l.seriesKey}`,
      sql`${listings.color} is not distinct from ${l.color}`,
      sql`abs(coalesce(${listings.mileage}, 0) - ${l.mileage ?? 0}) <= 3000`,
    ))
    .limit(1);
  return hit?.id ?? null;
}
