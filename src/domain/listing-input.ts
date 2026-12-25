import { z } from 'zod';
import { normalizePhone } from './format';
import {
  BODIES, COLORS, DRIVES, FEATURES, FUELS, GEARBOXES, LEASINGS, PLATE_REGIONS, PLATE_STATUSES, STEERINGS, valuesOf,
} from './options';
import { isAimag, isDistrict, UB } from './places';
import { cleanLine, cleanText } from './text';
import './zod-mn';

/**
 * Зарын талбарууд. Сайтын маягт, Messenger бот, нээлттэй API бүгд яг үүгээр шалгуулна:
 * нэг газар засвал бүгдэд нь адил үйлчилнэ.
 */

export const MIN_PHOTOS = 3;
export const MAX_PHOTOS = 20;
export const MIN_PRICE = 500_000;
export const MAX_PRICE = 5_000_000_000;
export const maxYear = (now = new Date()) => now.getFullYear() + 1;

const whole = (min: number, max: number, error: string) =>
  z.number({ error }).int({ error }).min(min, { error }).max(max, { error });
const line = (max: number, error: string) =>
  z.string({ error }).transform((s) => cleanLine(s, 10_000)).pipe(z.string().max(max, { error }));

export const photoInput = z.object({
  src: z.string().min(1).max(500),
  w: z.int32().positive().optional(),
  h: z.int32().positive().optional(),
});

export const listingInput = z.object({
  /** "Toyota", "Тоёота", "toyota" — аль нь ч болно */
  brand: line(40, 'Маркаа сонгоно уу').pipe(z.string().min(1, { error: 'Маркаа сонгоно уу' })),
  /** "Prius 41", "Приус 41" */
  model: line(60, 'Загвараа сонгоно уу').pipe(z.string().min(1, { error: 'Загвараа сонгоно уу' })),
  year: whole(1950, maxYear(), 'Үйлдвэрлэсэн оныг зөв оруулна уу'),
  importYear: whole(1990, maxYear(), 'Орж ирсэн оныг зөв оруулна уу').nullable(),
  /** 0 бол "Үнэ тохирно" */
  price: z
    .number({ error: 'Үнээ оруулна уу' })
    .int()
    .max(MAX_PRICE, { error: 'Үнэ хэт өндөр байна' })
    .refine((p) => p === 0 || p >= MIN_PRICE, { error: 'Үнэ хэт бага байна. Төгрөгөөр бүтнээр нь бичнэ үү' }),
  negotiable: z.boolean(),
  barter: z.boolean(),
  mileage: whole(0, 2_000_000, 'Гүйлтээ км-ээр оруулна уу').nullable(),
  fuel: z.enum(valuesOf(FUELS)).nullable(),
  gearbox: z.enum(valuesOf(GEARBOXES)).nullable(),
  drive: z.enum(valuesOf(DRIVES)).nullable(),
  steering: z.enum(valuesOf(STEERINGS)).nullable(),
  body: z.enum(valuesOf(BODIES)).nullable(),
  color: z.enum(valuesOf(COLORS)).nullable(),
  interior: z.enum(valuesOf(COLORS)).nullable(),
  engineCc: whole(300, 10_000, 'Моторын багтаамжийг см³-ээр оруулна уу').nullable(),
  seats: whole(1, 60, 'Суудлын тоог зөв оруулна уу').nullable(),
  plate: z.enum(valuesOf(PLATE_STATUSES)).nullable(),
  plateRegion: z.enum(valuesOf(PLATE_REGIONS)).nullable(),
  leasing: z.array(z.enum(valuesOf(LEASINGS))).max(3),
  downPercent: whole(0, 90, 'Урьдчилгаа 0–90 хувь байна').nullable(),
  features: z.array(z.enum(valuesOf(FEATURES))).max(40),
  description: z.string().transform((s) => cleanText(s, 20_000)).pipe(z.string().max(5000, { error: 'Тайлбар хэт урт байна' })),
  video: z.url({ protocol: /^https$/, normalize: true, error: 'Бичлэгийн холбоос буруу байна' }).max(300).nullable(),
  photos: z.array(photoInput).max(MAX_PHOTOS, { error: `${MAX_PHOTOS}-оос илүү зураг оруулах боломжгүй` }),
  aimag: z.string().refine(isAimag, { error: 'Байршлаа сонгоно уу' }),
  district: z.string().refine(isDistrict, { error: 'Дүүргээ сонгоно уу' }).nullable(),
  contactName: line(60, 'Нэр хэт урт байна'),
  phone: z.string().transform((v, ctx) => {
    const phone = normalizePhone(v);
    if (!phone) ctx.addIssue({ code: 'custom', message: 'Утасны дугаар 8 оронтой байна' });
    return phone ?? '';
  }),
  refCode: line(30, 'Дотоод дугаар хэт урт байна').nullable(),
});

export type ListingInput = z.output<typeof listingInput>;
/** Засах үед: зөвхөн ирсэн талбарыг өөрчилнө. */
export const listingPatch = listingInput.partial();
export type ListingPatch = z.output<typeof listingPatch>;

/** zod-ын алдааг { талбар: "тайлбар" } болгоно. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? 'form')] ??= issue.message;
  return out;
}

type Ready = {
  photos: readonly unknown[];
  phone: string | null;
  aimag: string | null;
  district: string | null;
  mileage: number | null;
  fuel: string | null;
  gearbox: string | null;
};

/** Нийтлэхэд юу дутуу байна вэ. Хоосон бол бэлэн. */
export function missingFields(l: Ready, minPhotos = MIN_PHOTOS): Record<string, string> {
  const out: Record<string, string> = {};
  if (l.photos.length < minPhotos) out.photos = `Дор хаяж ${minPhotos} зураг оруулна уу`;
  if (l.mileage === null) out.mileage = 'Гүйлтээ оруулна уу';
  if (!l.fuel) out.fuel = 'Хөдөлгүүрийн төрлөө сонгоно уу';
  if (!l.gearbox) out.gearbox = 'Хурдны хайрцгаа сонгоно уу';
  if (!l.aimag) out.aimag = 'Байршлаа сонгоно уу';
  if (l.aimag === UB && !l.district) out.district = 'Дүүргээ сонгоно уу';
  if (!l.phone) out.phone = 'Утасны дугаараа оруулна уу';
  return out;
}

/** Автомат шалгалтын шалтгаанууд. Модератор үүнийг харж шийднэ. */
export const FLAG_LABELS = {
  cheap: 'Зах зээлээс 30%-иас илүү хямд',
  copied_photo: 'Өөр хүний зартай ижил зурагтай',
  suspicious_text: 'Сэжигтэй үг, гадны холбоостой',
  shared_phone: 'Өөр хэрэглэгчийн утасны дугаартай',
  rejected: 'Өмнө нь татгалзсан, засаад дахин ирүүлсэн',
  import_check: 'Импортоор орж ирсэн тоо нь сэжигтэй',
} as const;
export type Flag = keyof typeof FLAG_LABELS;
