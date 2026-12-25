/**
 * Зах зээлийн үнийн харьцуулалт.
 *
 * Шударга байх дүрэм (docs/research/02 → 5-р хэсэг):
 *  - 8-аас цөөн ижил машинтай бол тоо гаргахгүй, "хүрэлцэхгүй" гэж хэлнэ.
 *  - 20-оос цөөн, эсвэл 3-аас цөөн зарагчтай бол зөвхөн үнийн муж харуулна. "Хямд", "өндөр" гэж дүгнэхгүй.
 *  - Нэг зарагчийн машин харьцуулалтын талаас илүү болохгүй: нэг дилер "зах зээлийн үнэ" тогтоохгүй.
 *  - VIP, дилер, хувь хүн бүгд нэг дүрмээр үнэлэгдэнэ.
 */

export type PricePoint = {
  price: number;
  year: number;
  mileage: number | null;
  /** Зарагчийн түлхүүр: "d:12", "u:abc". */
  seller: string;
  /** Зарласан эсвэл зарагдсан огноо, мс. */
  at: number;
};

export type Rating = 'low' | 'fair' | 'high' | 'too_low';

export type Valuation = {
  /** Харьцуулсан машины тоо. */
  count: number;
  sellers: number;
  /** Хэдэн хоногийн мэдээлэл ашигласан. */
  days: number;
  median: number;
  /** Дундын 50% нь энэ хооронд. */
  low: number;
  high: number;
  /** Дүгнэлт гаргахад хүрэлцээгүй бол null. */
  rating: Rating | null;
  /** Зах зээлийн үнээс хэдэн хувиар зөрсөн: -12 бол 12% хямд. */
  diffPercent: number | null;
};

export const RATING_LABELS: Record<Rating, string> = {
  low: 'Зах зээлээс хямд',
  fair: 'Зах зээлийн үнэ',
  high: 'Зах зээлээс өндөр',
  too_low: 'Хэт хямд, шалтгааныг нь асуугаарай',
};

export const MIN_FOR_RANGE = 8;
export const MIN_FOR_RATING = 20;
const MIN_SELLERS = 3;
const MAX_ERROR = 0.05;

/** Нэг жил шинэ бол ≈5%, 10,000 км илүү гүйсэн бол ≈0.5%. Victory Car-ын 297 машинаар тулгасан: дундаж алдаа 3%. */
const PER_YEAR = 0.05;
const PER_10K_KM = 0.005;

const DAY = 86_400_000;
const STEPS = [
  { days: 90, years: 1 },
  { days: 180, years: 1 },
  { days: 180, years: 2 },
  { days: 365, years: 2 },
  { days: 365, years: 3 },
] as const;

export function valuate(
  target: { year: number; mileage: number | null; price: number | null },
  points: readonly PricePoint[],
  now = Date.now(),
): Valuation | null {
  const step = STEPS.find((s) => pick(target, points, s, now).length >= MIN_FOR_RANGE);
  if (!step) return null;

  const all = pick(target, points, step, now);
  const fair = balance(all);
  const wide = fair.length >= MIN_FOR_RANGE ? fair : all;
  // Дүгнэлт гаргахад илүү олон машин хэрэгтэй тул хугацааг нь сунгаж үзнэ.
  const rich = STEPS.map((s) => ({ s, list: balance(pick(target, points, s, now)) })).find(
    ({ list }) => list.length >= MIN_FOR_RATING && sellersOf(list) >= MIN_SELLERS && errorOf(list) <= MAX_ERROR,
  );
  const used = rich?.list ?? wide;
  const prices = used.map((p) => p.adjusted).sort((a, b) => a - b);
  const median = quantile(prices, 0.5);
  const diff = target.price ? target.price / median - 1 : null;

  return {
    count: used.length,
    sellers: sellersOf(used),
    days: (rich?.s ?? step).days,
    median: round(median),
    low: round(quantile(prices, 0.25)),
    high: round(quantile(prices, 0.75)),
    rating: rich && diff !== null ? rate(diff) : null,
    diffPercent: diff === null ? null : Math.round(diff * 100),
  };
}

function rate(diff: number): Rating {
  if (diff < -0.3) return 'too_low';
  if (diff < -0.1) return 'low';
  if (diff > 0.1) return 'high';
  return 'fair';
}

type Adjusted = PricePoint & { adjusted: number };

function pick(
  target: { year: number; mileage: number | null },
  points: readonly PricePoint[],
  step: { days: number; years: number },
  now: number,
): Adjusted[] {
  const near = points
    .filter((p) => p.price > 0 && Math.abs(p.year - target.year) <= step.years && now - p.at <= step.days * DAY)
    .map((p) => {
      const years = target.year - p.year;
      const km = target.mileage !== null && p.mileage !== null ? (target.mileage - p.mileage) / 10_000 : 0;
      // Хэт их зөрүүтэй гүйлт үнийг гажуудуулахаас сэргийлж хязгаарлана.
      const byKm = Math.max(-0.15, Math.min(0.15, km * PER_10K_KM));
      return { ...p, adjusted: p.price * Math.exp(years * PER_YEAR - byKm) };
    });
  if (near.length < 3) return near;
  // Нэг тэг дутуу бичсэн үнэ гэх мэт илт алдааг хасна.
  const mid = quantile(near.map((p) => p.adjusted).sort((a, b) => a - b), 0.5);
  return near.filter((p) => p.adjusted > mid * 0.5 && p.adjusted < mid * 2);
}

/** Хамгийн олон машинтай зарагчийг бусдынх нь нийлбэрээс хэтрүүлэхгүй. */
function balance(list: Adjusted[]): Adjusted[] {
  const bySeller = new Map<string, Adjusted[]>();
  for (const p of list) bySeller.set(p.seller, [...(bySeller.get(p.seller) ?? []), p]);
  const groups = [...bySeller.values()].sort((a, b) => b.length - a.length);
  const [biggest = [], ...others] = groups;
  const rest = others.flat();
  if (biggest.length <= rest.length) return list;
  const newest = [...biggest].sort((a, b) => b.at - a.at).slice(0, rest.length);
  return [...newest, ...rest];
}

const sellersOf = (list: readonly PricePoint[]) => new Set(list.map((p) => p.seller)).size;

/** Медианы ойролцоо алдаа: тархалт их, машин цөөн бол том гарна. */
function errorOf(list: Adjusted[]): number {
  const p = list.map((x) => x.adjusted).sort((a, b) => a - b);
  const iqr = quantile(p, 0.75) - quantile(p, 0.25);
  return (1.25 * (iqr / 1.35)) / Math.sqrt(p.length) / quantile(p, 0.5);
}

function quantile(sorted: readonly number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/** 23,847,211 → 23,800,000. Хэт нарийн тоо нь худал нарийвчлал. */
const round = (n: number) => (n >= 10_000_000 ? Math.round(n / 100_000) * 100_000 : Math.round(n / 10_000) * 10_000);
