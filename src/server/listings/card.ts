import 'server-only';
import type { Dealer, Listing } from '@/db/schema';
import { carTitle } from '@/domain/cars';
import { formatDate, formatEngine, formatYears } from '@/domain/format';
import { monthlyPayment, rateFor } from '@/domain/loan';
import { DRIVES, FUELS, GEARBOXES, labelOf, PLATE_STATUSES, shortOf, STEERINGS } from '@/domain/options';
import { placeLabel } from '@/domain/places';
import { listingPath, type Card } from '@/lib/listing';

type DealerInfo = Pick<Dealer, 'name' | 'slug' | 'loan'> | null;

/** Төлсөн VIP хоног үлдсэн эсэх. Буулгасан, зарагдсан зарынх ч цааш тоологдоно. */
export const hasVipDays = (l: Pick<Listing, 'vipUntil'>, now = Date.now()): boolean => !!l.vipUntil && l.vipUntil.getTime() > now;

/** Одоо VIP гэж харагдаж байгаа эсэх. */
export const isVip = (l: Pick<Listing, 'vipUntil' | 'status'>, now = Date.now()): boolean => l.status === 'active' && hasVipDays(l, now);

/** Сайтад харагдахгүй байгаа зарын VIP хоног юу болохыг эзэнд нь хэлэх өгүүлбэр. */
export function vipNote(l: Pick<Listing, 'vipUntil' | 'status'>): string {
  if (!l.vipUntil) return '';
  if (!hasVipDays(l)) return `VIP хугацаа ${formatDate(l.vipUntil)} дууссан.`;
  return `${l.status === 'pending' ? 'Зөвшөөрөгдвөл' : 'Дахин нийтэлбэл'} ${formatDate(l.vipUntil)} хүртэл VIP байна.`;
}

export const listingTitle = (l: Pick<Listing, 'makeName' | 'modelName' | 'series'>): string => carTitle(l);

export const hrefOf = (l: Pick<Listing, 'id' | 'makeName' | 'modelName' | 'series' | 'year'>): string =>
  listingPath(l.id, listingTitle(l), l.year);

/** Дилерийн өөрийн лизингийн нөхцөлөөр сард төлөх дүн. */
export function loanOf(l: Pick<Listing, 'price' | 'leasing' | 'downPercent'>, dealer: DealerInfo): Card['monthly'] {
  const loan = dealer?.loan;
  if (!loan || !l.price || !l.leasing.includes('own')) return null;
  const downPercent = Math.max(loan.minDown, l.downPercent ?? 0);
  const rate = rateFor(loan.bands, downPercent);
  const months = Math.max(...loan.months);
  if (rate === null) return null;
  return { amount: monthlyPayment(l.price * (1 - downPercent / 100), rate, months), downPercent, months };
}

export function toCard(l: Listing, dealer: DealerInfo): Card {
  return {
    id: l.id,
    href: hrefOf(l),
    title: listingTitle(l),
    trim: l.trim,
    years: formatYears(l.year, l.importYear),
    price: l.price,
    oldPrice: l.oldPrice && l.oldPrice > l.price ? l.oldPrice : null,
    mileage: l.mileage,
    engine: formatEngine(l.engineCc),
    fuel: labelOf(FUELS, l.fuel),
    gearbox: labelOf(GEARBOXES, l.gearbox),
    drive: shortOf(DRIVES, l.drive),
    steering: labelOf(STEERINGS, l.steering),
    plate: labelOf(PLATE_STATUSES, l.plate),
    place: placeLabel(l.aimag, l.district),
    publishedAt: l.publishedAt?.toISOString() ?? null,
    status: l.status,
    vip: isVip(l),
    photos: l.photos.slice(0, 6).map((p) => p.src),
    photoCount: l.photos.length,
    rating: l.rating,
    market: l.market,
    monthly: loanOf(l, dealer),
    seller: dealer
      ? { kind: 'dealer', name: dealer.name, slug: dealer.slug }
      : { kind: 'private', name: l.contactName || 'Хувь хүн', slug: null },
  };
}
