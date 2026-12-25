import 'server-only';
import type { ImportNote } from '@/db/schema';
import { fieldErrors, listingInput } from '@/domain/listing-input';
import { cleanText } from '@/domain/text';
import { safeFetch } from '../safe-fetch';
import { storeRemotePhotos } from '../remote-photos';
import type { ImportAdapter, ImportItem } from './index';

/** Нэг удаад зураг татах хугацаа. Дутууг нь дараагийн ажиллалтад үргэлжлүүлнэ: бусад ажлыг хүлээлгэхгүй. */
const PHOTO_TIME = 60_000;
const optional = listingInput.omit({ photos: true, phone: true, contactName: true, aimag: true, district: true }).partial();

/**
 * Дурын дилерийн JSON feed: { "listings": [{ "id": "A1", "brand": "Toyota", "model": "Prius 41", "year": 2012,
 * "price": 23800000, "photos": ["https://…"], "status": "available" }] }. Талбарууд нь нээлттэй API-тай ижил.
 */
export const readFeed: ImportAdapter = async (source) => {
  const res = await safeFetch(source.url, { timeoutMs: 30_000, maxBytes: 20 * 1024 * 1024 });
  if (res.status !== 200) throw new Error(`Эх сурвалж ${res.status} хариу буцаалаа.`);
  const body = JSON.parse(res.body.toString('utf8')) as { listings?: unknown[] };
  if (!Array.isArray(body.listings)) throw new Error('Эх сурвалжид "listings" жагсаалт алга.');

  const items: ImportItem[] = [];
  const notes: ImportNote[] = [];
  const until = Date.now() + PHOTO_TIME;
  for (const raw of body.listings.slice(0, 5000)) {
    const row = (raw ?? {}) as Record<string, unknown>;
    const externalId = cleanText(row.id, 100);
    const name = cleanText(`${row.brand ?? ''} ${row.model ?? ''}`, 100);
    const parsed = optional.safeParse(row);
    if (!externalId || !parsed.success || !parsed.data.brand || !parsed.data.model || !parsed.data.year) {
      const why = parsed.success ? 'id, brand, model, year заавал хэрэгтэй.' : JSON.stringify(fieldErrors(parsed.error));
      notes.push({ externalId, name, note: `Алгаслаа: ${why}` });
      continue;
    }
    const sold = row.status === 'sold';
    const urls = [...new Set(Array.isArray(row.photos) ? row.photos.filter((u): u is string => typeof u === 'string') : [])].slice(0, sold ? 1 : 20);
    const photos = await storeRemotePhotos(urls, null, until);
    items.push({
      externalId, name, sold, url: typeof row.url === 'string' ? row.url : null, publishedAt: null, soldAt: null,
      input: { ...EMPTY, ...parsed.data, brand: parsed.data.brand, model: parsed.data.model, year: parsed.data.year },
      photos, waiting: photos.length < urls.length && Date.now() >= until, problems: [],
    });
  }
  return { items, notes };
};

const EMPTY = {
  importYear: null, price: 0, negotiable: false, barter: false, mileage: null, fuel: null, gearbox: null, drive: null, steering: null,
  body: null, color: null, interior: null, engineCc: null, seats: null, plate: null, plateRegion: null, leasing: [], downPercent: null,
  features: [], description: '', video: null, refCode: null,
} satisfies Partial<ImportItem['input']>;
