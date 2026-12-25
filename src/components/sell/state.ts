import type { AdFacts } from '@/domain/ad-text';
import { findMake, findModel, typicalOf } from '@/domain/cars';
import { formatNumber } from '@/domain/format';
import { dropPhones } from '@/domain/phone';
import { UB } from '@/domain/places';
import { readEngine, readKm, readPrice } from '@/domain/read-number';
import { understandAd } from '@/domain/understand';
import type { Shot } from './photos';

/** Маягтын байдал. Бүгд бичвэр: хүн дутуу бичсэн ч алдагдахгүй. */
export type SellState = {
  photos: Shot[]; make: string; makeText: string; model: string; modelText: string; series: string; trim: string;
  year: string; importYear: string; mileage: string; price: string; onRequest: boolean; negotiable: boolean; barter: boolean;
  fuel: string; gearbox: string; drive: string; steering: string; body: string; color: string; interior: string; engine: string;
  seats: string; plate: string; plateRegion: string; leasing: string[]; downPercent: string; features: string[]; description: string;
  aimag: string; district: string; contactName: string; phone: string;
};
export const OTHER = 'other';
export const blank: SellState = {
  photos: [], make: '', makeText: '', model: '', modelText: '', series: '', trim: '', year: '', importYear: '', mileage: '', price: '',
  onRequest: false, negotiable: false, barter: false, fuel: '', gearbox: '', drive: '', steering: '', body: '', color: '', interior: '', engine: '', seats: '',
  plate: '', plateRegion: '', leasing: [], downPercent: '', features: [], description: '', aimag: UB, district: '', contactName: '', phone: '',
};

export const brandOf = (s: SellState) => (s.make === OTHER ? undefined : findMake(s.make)?.name) ?? s.makeText.trim();
export function modelOf(s: SellState): string {
  const m = s.make === OTHER || s.model === OTHER ? undefined : findModel(s.make, s.model);
  const series = m?.series.find((x) => x.slug === s.series)?.value;
  return m ? [m.name, series, s.trim.trim()].filter(Boolean).join(' ') : s.modelText.trim();
}
const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : null);

export function toInput(s: SellState) {
  return {
    brand: brandOf(s), model: modelOf(s), year: int(s.year) ?? 0, importYear: int(s.importYear), price: s.onRequest ? 0 : readPrice(s.price) ?? undefined,
    negotiable: s.negotiable, barter: s.barter, mileage: readKm(s.mileage), fuel: s.fuel || null, gearbox: s.gearbox || null, drive: s.drive || null,
    steering: s.steering || null, body: s.body || null, color: s.color || null, interior: s.interior || null,
    engineCc: s.fuel === 'electric' ? null : readEngine(s.engine), seats: int(s.seats), plate: s.plate || null, plateRegion: (s.plate === 'with_plate' && s.plateRegion) || null, leasing: s.leasing,
    downPercent: s.leasing.length ? int(s.downPercent) : null, features: s.features, description: s.description, photos: s.photos,
    aimag: s.aimag, district: s.aimag === UB ? s.district || null : null, contactName: s.contactName, ...(s.phone.trim() && { phone: s.phone }),
  };
}

export const factsOf = (s: SellState): AdFacts => ({ ...toInput(s), price: s.onRequest ? null : readPrice(s.price) });

/** Загвараа сонгоход ихэвчлэн ийм байдаг утгуудыг урьдчилж сонгоно. Хүн өөрөө сонгосныг дарж бичихгүй. */
export function withTypical(s: SellState): SellState {
  const t = typicalOf(s.make, s.model, s.series ? findModel(s.make, s.model)?.series.find((x) => x.slug === s.series)?.value : null);
  return {
    ...s, fuel: t.fuel ?? s.fuel, engine: t.cc ? String(t.cc / 1000) : s.engine, drive: t.drive ?? s.drive, body: t.body ?? s.body,
    gearbox: s.gearbox || 'automatic',
  };
}

/** Өөр газар бичсэн зарын бичвэрээс маягтыг бөглөнө. Олдоогүйг хоосон үлдээнэ. */
export function fillFrom(text: string, s: SellState): SellState {
  const ad = understandAd(text);
  const car = ad.car;
  const m = car?.model ? findModel(car.make, car.model) : undefined;
  let next: SellState = { ...s };
  if (car) next = withTypical({ ...next, make: car.make, model: car.model ?? '', series: m?.series.find((x) => x.value === car.series)?.slug ?? '' });
  const put = (k: keyof SellState, v: unknown) => { if (v !== null && v !== undefined && v !== '') (next as Record<string, unknown>)[k] = v; };
  put('year', ad.year && String(ad.year)); put('importYear', ad.importYear && String(ad.importYear));
  put('price', ad.price && formatNumber(ad.price)); put('mileage', ad.mileage !== null ? formatNumber(ad.mileage) : null);
  put('engine', ad.engineCc && String(ad.engineCc / 1000));
  for (const k of ['fuel', 'gearbox', 'drive', 'steering', 'color', 'body', 'plate', 'plateRegion', 'aimag', 'district', 'phone'] as const) put(k, ad[k]);
  if (ad.negotiable) next.negotiable = true;
  if (ad.barter) next.barter = true;
  if (ad.leasing.length) next.leasing = [...ad.leasing];
  if (ad.downPercent) next.downPercent = String(ad.downPercent);
  if (ad.features.length) next.features = [...new Set([...s.features, ...ad.features])];
  // Утсыг тусад нь хадгална: тайлбарт үлдвэл робот шууд цуглуулна.
  next.description = dropPhones(text);
  return next;
}
