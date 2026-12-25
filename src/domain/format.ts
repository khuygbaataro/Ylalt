import { site } from '@/config/site';

const mn = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 180000 → "180,000" */
export const formatNumber = (n: number): string => mn.format(Math.round(n));

const trim0 = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** 23800000 → "23.8 сая ₮". Хүн үнээ ингэж хэлдэг. */
export function formatPrice(value: number | null | undefined): string {
  if (!value || value <= 0) return 'Үнэ тохирно';
  if (value >= 1_000_000_000) return `${trim0(value / 1_000_000_000, 2)} тэрбум ₮`;
  if (value >= 1_000_000) return `${trim0(value / 1_000_000, value >= 100_000_000 ? 1 : 2)} сая ₮`;
  return `${formatNumber(value)} ₮`;
}

/** 18.3 сая, 19.8 сая → "18.3–19.8 сая ₮" */
export function formatPriceRange(low: number, high: number): string {
  const [a, b, unit] = [formatPrice(low), formatPrice(high), ' сая ₮'];
  return a === b ? a : `${a.endsWith(unit) && b.endsWith(unit) ? a.slice(0, -unit.length) : a}–${b}`;
}

/** 23800000 → "23,800,000 ₮" */
export const formatPriceFull = (value: number): string => `${formatNumber(value)} ₮`;

/** 180000 → "180 мянган км" */
export function formatMileage(km: number | null | undefined): string {
  if (km === null || km === undefined) return '';
  if (km < 1000) return `${formatNumber(km)} км`;
  if (km % 1000 === 0 && km < 1_000_000) return `${km / 1000} мянган км`;
  return `${formatNumber(km)} км`;
}

/** Картан дээр багтах хэлбэр: "180,000 км" */
export const formatKm = (km: number): string => `${formatNumber(km)} км`;

/** 1800 → "1.8 л" */
export function formatEngine(cc: number | null | undefined): string {
  if (!cc) return '';
  return cc < 1000 ? `${cc} cc` : `${(cc / 1000).toFixed(1)} л`;
}

/** "2012/2026": үйлдвэрлэсэн он / орж ирсэн он */
export function formatYears(year: number, importYear?: number | null): string {
  return importYear ? `${year}/${importYear}` : String(year);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "5 минутын өмнө", "Өчигдөр", "3 хоногийн өмнө", "2026.11.02" */
export function formatAgo(date: Date | string | number, now: Date | number = Date.now()): string {
  const at = new Date(date).getTime();
  const diff = new Date(now).getTime() - at;
  if (diff < MINUTE) return 'Дөнгөж сая';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} минутын өмнө`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} цагийн өмнө`;
  const days = Math.floor(diff / DAY);
  if (days === 1) return 'Өчигдөр';
  if (days < 30) return `${days} хоногийн өмнө`;
  return formatDate(date);
}

/** "2026.12.23" Улаанбаатарын цагаар */
export function formatDate(date: Date | string | number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: site.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(date));
  return parts.replaceAll('-', '.');
}

export function formatDateTime(date: Date | string | number): string {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: site.timeZone, hour: '2-digit', minute: '2-digit',
  }).format(new Date(date));
  return `${formatDate(date)} ${time}`;
}

/** "99112233" → "9911 2233" */
export function formatPhone(phone: string): string {
  const p = normalizePhone(phone);
  return p ? `${p.slice(0, 4)} ${p.slice(4)}` : phone;
}

/** Монгол дугаарыг 8 оронтой болгоно. Буруу дугаар бол null. */
export function normalizePhone(phone: unknown): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  const local = digits.startsWith('976') && digits.length === 11 ? digits.slice(3) : digits;
  return /^[5-9]\d{7}$/.test(local) ? local : null;
}
