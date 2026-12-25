import type { Rating, Valuation } from '@/domain/valuation';

/** Сервер, дэлгэц хоёрын хооронд дамжих хэлбэр. Энд сан, нууц юм байхгүй. */
export type Card = {
  id: number;
  href: string;
  /** "Toyota Prius 41" */
  title: string;
  trim: string | null;
  /** "2012/2026" */
  years: string;
  price: number;
  oldPrice: number | null;
  mileage: number | null;
  engine: string;
  fuel: string;
  gearbox: string;
  drive: string;
  steering: string;
  plate: string;
  place: string;
  publishedAt: string | null;
  status: string;
  vip: boolean;
  photos: string[];
  photoCount: number;
  rating: Rating | null;
  market: Valuation | null;
  /** Зарагчийн өөрийн лизингээр сард төлөх дүн. */
  monthly: { amount: number; downPercent: number; months: number } | null;
  seller: { kind: 'dealer' | 'private'; name: string; slug: string | null };
};

/** "1.8 л хайбрид", багтаамж нь тодорхойгүй бол "Хайбрид" */
export const engineText = (c: Pick<Card, 'engine' | 'fuel'>): string => (c.engine ? `${c.engine} ${c.fuel.toLowerCase()}`.trim() : c.fuel);

export const listingPath = (id: number, title: string, year: number): string =>
  `/zar/${id}-${`${title} ${year}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

/** Сангийн дугаар байж болох тоо эсэх. Integer баганад багтахгүй тоогоор хайвал Postgres алдаа өгдөг. */
export const isId = (n: number): boolean => Number.isInteger(n) && n > 0 && n < 2 ** 31;

/** "10023-toyota-prius-41-2012" → 10023 */
export function idFromSlug(slug: string): number | null {
  const m = /^(\d{1,12})(?:-|$)/.exec(slug);
  return m && isId(Number(m[1])) ? Number(m[1]) : null;
}

export const PHOTO_WIDTHS = [480, 960, 1600] as const;

/** Зургийн хаяг. Cloudinary дээрхийг тэнд нь, өөрсдийнхийг /media-гаас хэмжээгээр нь авна. */
export function photoUrl(src: string, width: number): string {
  const w = PHOTO_WIDTHS.find((x) => x >= width) ?? PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1];
  if (!/^https?:\/\//.test(src)) return `/media/${src}-${w}.webp`;
  const cut = src.indexOf('/upload/');
  if (!src.includes('://res.cloudinary.com/') || cut === -1) return src;
  const parts = src.slice(cut + '/upload/'.length).split('/');
  const version = parts.findIndex((p) => /^v\d+$/.test(p));
  parts.splice(Math.max(0, version), 0, `c_limit,w_${w},q_auto,f_auto`);
  return `${src.slice(0, cut)}/upload/${parts.join('/')}`;
}

export const photoSrcSet = (src: string): string => PHOTO_WIDTHS.map((w) => `${photoUrl(src, w)} ${w}w`).join(', ');

/** Facebook, Messenger webp-г үргэлж харуулдаггүй тул хуваалцах зураг jpg байна. */
export const shareImage = (src: string): string =>
  /^https?:\/\//.test(src) ? photoUrl(src, 1600).replace('q_auto,f_auto', 'q_auto,f_jpg') : `/media/${src}-1600.jpg`;
