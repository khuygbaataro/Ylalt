/**
 * Сайтын нэр, холбоо барих мэдээлэл — бүгд нэг дор.
 * Нэрээ солих бол энэ файлаас гадна зурсан лого (components/site/logo.tsx), дүрсийг (app/icon.svg) шинэчилж, scripts/brand.mjs ажиллуулна.
 */
export const site = {
  name: 'Ялалт',
  /** «Ялалтын зөвлөх» гэх мэт харьяалах хэлбэр: нэрийн араас залгавар зурааслаж бичихгүй. */
  nameOf: 'Ялалтын',
  /** Домэйн, файл, API-д ашиглах латин нэр. */
  slug: 'ylalt',
  tagline: 'Машин зарах, авахад нэг л газар',
  slogan: 'Машин авсан ч ялалт, зарсан ч ялалт.',
  description:
    'Монголын машины зарын сайт. Машинаа марк, он, үнээр хайж, ижил зарын үнийг харьцуулж, өөрийн зараа үнэгүй нэмээрэй.',
  /** Нийтэд харагдах хаяг. Локал дээр http://localhost:3000. */
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  /** Facebook Page-ийн нэр (m.me/<нэр>). Хоосон бол Messenger товч нуугдана. */
  messengerPage: process.env.NEXT_PUBLIC_MESSENGER_PAGE || '',
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '',
  timeZone: 'Asia/Ulaanbaatar',
  locale: 'mn-MN',
} as const;

/** Утас, имэйлгүй үед «бидэнтэй холбогдоно уу» гэж бичихгүй: хүн хаашаа ч хандаж чадахгүй. */
export const hasContact = !!(site.supportPhone || site.supportEmail);

/** Сайтаас чат руу: ботыг шууд «Зар нэмэх» эсвэл «Машин хайх»-аар эхлүүлнэ. */
export const messengerLink = (start: 'zar' | 'haih' = 'zar'): string | null =>
  site.messengerPage ? `https://m.me/${encodeURIComponent(site.messengerPage)}?ref=${start}` : null;

/** Сайтын бүтэн хаяг. Импортын зураг гадны бүтэн хаягтай ирдэг, түүнийг хэвээр нь үлдээнэ. */
export function absoluteUrl(path = '/'): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${site.url}${path.startsWith('/') ? path : `/${path}`}`;
}
