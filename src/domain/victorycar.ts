import { resolveCar, typicalOf } from './cars';
import type { ListingInput } from './listing-input';
import type { Color, Drive, Feature, Fuel } from './options';
import { UB } from './places';
import { looseText } from './text';
import { understandAd } from './understand';

/**
 * Victory Car (car-number1) сайтын машиныг манай зарын хэлбэрт оруулна.
 * Тэнд хүн гараар бичдэг тул "2011.11" (2011 оны 11 сар), "203.1" (2013), "1.8L🌱" гэх мэт бичлэг ирдэг.
 */
export type VictoryVehicle = {
  _id: string;
  brand: string;
  model: string;
  year: number | string;
  month?: number | null;
  price: number;
  mileage?: number | null;
  engine?: string;
  exteriorColor?: string;
  interiorColor?: string;
  description?: string;
  images?: string[];
  video?: string;
  status: 'available' | 'sold';
  featured?: boolean;
  downPercent?: number | null;
  transmission?: string;
  steering?: string;
  drive?: string;
  fuel?: string;
  createdAt: string;
  updatedAt: string;
};

/** Сэжигтэй тоо. Ийм машиныг импортлох ч хүн шалгах хүртэл нийтлэхгүй. */
export type VictoryCar = { input: Omit<ListingInput, 'photos' | 'phone' | 'contactName' | 'aimag' | 'district'>; problems: string[] };

export function fromVictory(v: VictoryVehicle): VictoryCar | null {
  const problems: string[] = [];
  const year = readYear(v.year);
  const ref = /#\s*([\w-]+)/.exec(v.model)?.[1] ?? null;
  const model = v.model.replace(/#\s*[\w-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const brand = String(v.brand ?? '').trim();
  if (!year || !brand || !model) return null;

  const car = resolveCar(brand, model);
  const typical = typicalOf(car.make, car.model, car.series);
  const text = [v.interiorColor, v.description, v.engine].filter(Boolean).join('. ');
  const ad = understandAd(text);
  const fuel = readFuel(v.fuel, v.engine) ?? typical?.fuel ?? null;

  if (!v.price || v.price < 5_000_000) problems.push(`Үнэ ${v.price || 0} ₮ байна. Тэг дутуу байж магадгүй.`);
  if (v.mileage && v.mileage < 1000 && year < new Date().getFullYear() - 1) {
    problems.push(`Гүйлт ${v.mileage} км байна. Мянгаар бичсэн байж магадгүй.`);
  }

  return {
    problems,
    input: {
      brand, model, year, importYear: null,
      price: Math.max(0, Math.round(v.price || 0)),
      negotiable: false,
      barter: false,
      mileage: v.mileage && v.mileage > 0 ? Math.round(v.mileage) : null,
      fuel,
      gearbox: /механик/i.test(v.transmission ?? '') ? 'manual' : v.transmission ? 'automatic' : null,
      drive: readDrive(`${v.drive ?? ''} ${v.engine ?? ''} ${v.model}`) ?? typical?.drive ?? null,
      steering: /зүүн/i.test(v.steering ?? '') ? 'left' : /баруун/i.test(v.steering ?? '') ? 'right' : null,
      body: typical?.body ?? null,
      color: readColor(v.exteriorColor),
      interior: readColor(v.interiorColor?.split(/[.,]/)[0]?.replace(/арьсан.*|салон.*|суудал.*/i, '')),
      engineCc: readEngine(v.engine) ?? typical?.cc ?? null,
      seats: null,
      plate: null,
      plateRegion: null,
      leasing: v.status === 'available' ? ['own'] : [],
      downPercent: v.status === 'available' ? (v.downPercent ?? null) : null,
      features: readFeatures(text, ad.features),
      description: describe(v),
      video: /^https:\/\//.test(v.video ?? '') ? v.video! : null,
      refCode: ref,
    },
  };
}

function describe(v: VictoryVehicle): string {
  const interior = (v.interiorColor ?? '').trim();
  const detail = (v.description ?? '').trim();
  // "Саарал" мэт ганц өнгө бол салоны өнгө талбарт орсон. Урт бичвэр бол тоноглолын тайлбар.
  const extra = /[,.]|\s\S+\s/.test(interior) && !detail.includes(interior) ? `Салон: ${interior}` : '';
  return [detail, extra].filter(Boolean).join('\n');
}

/** 2011.11 → 2011, 203.1 → 2013 */
export function readYear(value: number | string): number | null {
  const m = /^(\d{3,4})/.exec(String(value));
  if (!m) return null;
  const year = m[1].length === 3 && m[1].startsWith('20') ? 2010 + Number(m[1][2]) : Number(m[1]);
  return year >= 1950 && year <= new Date().getFullYear() + 1 ? year : null;
}

/** "1.8L Hybrid", "1800", "3500L", "1.8 L🌱" → 1800, 1800, 3500, 1800 */
export function readEngine(text?: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)/.exec(text ?? '');
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  const cc = n < 20 ? Math.round(n * 1000) : Math.round(n);
  if (cc < 300 || cc > 10_000) return null;
  return Math.round(cc / 100) * 100;
}

function readFuel(fuel?: string, engine?: string): Fuel | null {
  const f = (fuel ?? '').toLowerCase();
  // Prius, Aqua мэт машиныг "Цахилгаан" гэж андуурч бичсэн нь бий: моторын багтаамжтай бол хайбрид.
  if (f.includes('цахилгаан')) return readEngine(engine) ? 'hybrid' : 'electric';
  if (f.includes('хайбрид') || /hybrid|🌱/i.test(engine ?? '')) return 'hybrid';
  if (f.includes('дизель')) return 'diesel';
  if (f.includes('газ')) return 'gas';
  return f.includes('бензин') ? 'petrol' : null;
}

function readDrive(text: string): Drive | null {
  if (/4\s*wd|awd|4x4|4\s*вд|бүх дугуй/i.test(text)) return 'awd';
  if (/урд|fwd/i.test(text)) return 'fwd';
  if (/хойн|хойт|rwd/i.test(text)) return 'rwd';
  return null;
}

/** Эхэнд байгаа нь түрүүлж тулна: "Хар саарал" бол хар биш, саарал. */
const COLOR_RULES: [RegExp, Color][] = [
  [/сувдан/, 'pearl'],
  [/аспал/, 'dark_grey'], [/хар саарал/, 'dark_grey'], [/титан|titan/, 'dark_grey'],
  [/м[өо]н?г[өо]л[өо]г|silver/, 'silver'],
  [/улаан.*х[үу]рэн|б[уү]ргэнди/, 'burgundy'],
  [/ягаан|нил/, 'purple'],
  [/цайвар ц?.*(хөх|цэнхэр)|цэнхэр/, 'light_blue'],
  [/хөх/, 'blue'],
  [/ногоон/, 'green'],
  [/цагаан.*шаргал|шаргал|бежев/, 'beige'],
  [/алтан/, 'gold'], [/шар/, 'yellow'], [/улбар/, 'orange'],
  [/улаан/, 'red'], [/х[үу]рэн|бор|боо/, 'brown'],
  [/цагаан/, 'white'], [/хар|^хөр$|black/, 'black'], [/са?арал/, 'grey'],
];

export function readColor(text?: string | null): Color | null {
  const t = (text ?? '').toLowerCase().trim();
  if (!t) return null;
  return COLOR_RULES.find(([re]) => re.test(t))?.[1] ?? 'other';
}

function readFeatures(text: string, found: readonly Feature[]): Feature[] {
  const out = new Set(found);
  const t = looseText(text);
  if (/360/.test(text)) out.add('camera_360');
  if (/хаалга автома/i.test(text)) out.add('power_doors');
  if (t.includes(looseText('өвлийн дугуй'))) out.add('winter_tires');
  return [...out];
}

/** Сайтынх нь усан тэмдэг, тайралтыг URL-аас хасаж эх зургийг авна. */
export function originalImageUrl(url: string): string {
  const cut = url.indexOf('/upload/');
  if (cut === -1) return url;
  const parts = url.slice(cut + '/upload/'.length).split('/');
  const version = parts.findIndex((p) => /^v\d+$/.test(p));
  return version <= 0 ? url : `${url.slice(0, cut)}/upload/${parts.slice(version).join('/')}`;
}

export const VICTORY_PLACE = { aimag: UB, district: 'bgd' } as const;
