import { findMake, findModel, typicalOf } from './cars';
import { formatPrice } from './format';
import {
  BODY_GROUPS, COLORS, DRIVES, FEATURES, FUELS, GEARBOXES, LEASINGS, PLATE_REGIONS, PLATE_STATUSES, SORTS, STEERINGS,
  type BodyGroup, type Color, type Drive, type Feature, type Fuel, type Gearbox, type PlateRegion,
  type PlateStatus, type Sort, type Steering,
} from './options';
import { AIMAGS, DISTRICTS, UB } from './places';
import { cleanLine } from './text';

/**
 * Хайлтын шүүлтүүр. Сайтын URL, нээлттэй API, AI зөвлөх, хадгалсан хайлт
 * бүгд энэ нэг хэлбэрийг ашиглана.
 */
export type Filters = {
  q: string;
  /** "toyota", "toyota.prius", "toyota.prius.41" — аль нэг нь таарвал болно. */
  cars: string[];
  body: BodyGroup[];
  fuel: Fuel[];
  gearbox: Gearbox[];
  drive: Drive[];
  steering: Steering[];
  color: Color[];
  plate: PlateStatus[];
  plateRegion: PlateRegion[];
  leasing: LeasingFilter[];
  features: Feature[];
  /** "ub", "hud" (дүүрэг), "darkhan" (аймаг). */
  place: string[];
  priceMin: number | null;
  priceMax: number | null;
  yearMin: number | null;
  yearMax: number | null;
  importMin: number | null;
  importMax: number | null;
  mileageMin: number | null;
  mileageMax: number | null;
  engineMin: number | null;
  engineMax: number | null;
  seatsMin: number | null;
  seller: 'dealer' | 'private' | null;
  dealer: string | null;
  /** Зөвхөн зах зээлээс хямд машин. */
  goodDeal: boolean;
  barter: boolean;
  sort: Sort;
  page: number;
};

export type LeasingFilter = (typeof LEASINGS)[number]['value'] | 'any' | 'none';
export const LEASING_FILTERS = [
  { value: 'any', label: 'Лизингтэй' },
  ...LEASINGS,
  { value: 'none', label: 'Лизинггүй' },
] as const;

export const EMPTY_FILTERS: Filters = {
  q: '', cars: [], body: [], fuel: [], gearbox: [], drive: [], steering: [], color: [], plate: [], plateRegion: [], leasing: [],
  features: [], place: [], priceMin: null, priceMax: null, yearMin: null, yearMax: null, importMin: null,
  importMax: null, mileageMin: null, mileageMax: null, engineMin: null, engineMax: null, seatsMin: null,
  seller: null, dealer: null, goodDeal: false, barter: false, sort: 'recommended', page: 1,
};

export const emptyFilters = (): Filters => structuredClone(EMPTY_FILTERS);

const LISTS = {
  body: { key: 'body', options: BODY_GROUPS },
  fuel: { key: 'fuel', options: FUELS },
  gearbox: { key: 'gearbox', options: GEARBOXES },
  drive: { key: 'drive', options: DRIVES },
  steering: { key: 'steering', options: STEERINGS },
  color: { key: 'color', options: COLORS },
  plate: { key: 'plate', options: PLATE_STATUSES },
  plateRegion: { key: 'plate_region', options: PLATE_REGIONS },
  leasing: { key: 'leasing', options: LEASING_FILTERS },
  features: { key: 'features', options: FEATURES },
  place: { key: 'place', options: [...AIMAGS, ...DISTRICTS] },
} as const;
type ListField = keyof typeof LISTS;
const LIST_FIELDS = Object.keys(LISTS) as ListField[];

const NUMBERS = {
  priceMin: { key: 'price_min', max: 100_000_000_000 },
  priceMax: { key: 'price_max', max: 100_000_000_000 },
  yearMin: { key: 'year_min', max: 2100 },
  yearMax: { key: 'year_max', max: 2100 },
  importMin: { key: 'import_min', max: 2100 },
  importMax: { key: 'import_max', max: 2100 },
  mileageMin: { key: 'km_min', max: 5_000_000 },
  mileageMax: { key: 'km_max', max: 5_000_000 },
  engineMin: { key: 'cc_min', max: 20_000 },
  engineMax: { key: 'cc_max', max: 20_000 },
  seatsMin: { key: 'seats_min', max: 60 },
} as const;
type NumberField = keyof typeof NUMBERS;
const NUMBER_FIELDS = Object.keys(NUMBERS) as NumberField[];

const RANGES: [NumberField, NumberField][] = [
  ['priceMin', 'priceMax'],
  ['yearMin', 'yearMax'],
  ['importMin', 'importMax'],
  ['mileageMin', 'mileageMax'],
  ['engineMin', 'engineMax'],
];

type ParamsInput = URLSearchParams | Record<string, string | string[] | undefined>;

function reader(input: ParamsInput): (key: string) => string {
  if (input instanceof URLSearchParams) return (key) => input.getAll(key).join(',');
  return (key) => {
    const v = input[key];
    return Array.isArray(v) ? v.join(',') : (v ?? '');
  };
}

/** URL-аас шүүлтүүр уншина. Буруу утгыг чимээгүй хаяна: хуучин холбоос ч ажиллана. */
export function parseFilters(input: ParamsInput): Filters {
  const read = reader(input);
  const f = emptyFilters();
  f.q = cleanLine(read('q'), 120);
  f.cars = uniq(read('car').split(',').map(normalizeCarKey).filter((x) => x !== null)).slice(0, 20);

  for (const field of LIST_FIELDS) {
    const { key, options } = LISTS[field];
    const allowed = new Set<string>(options.map((o) => o.value));
    const values = uniq(read(key).split(',').map((v) => v.trim()).filter((v) => allowed.has(v)));
    (f[field] as string[]) = values;
  }
  for (const field of NUMBER_FIELDS) {
    const { key, max } = NUMBERS[field];
    const raw = read(key).trim();
    if (!/^\d+$/.test(raw)) continue;
    const n = Number(raw);
    if (n > 0 && n <= max) f[field] = n;
  }
  // "30-аас 20 хүртэл" гэж урвуу бөглөсөн бол сольж ойлгоно.
  for (const [lo, hi] of RANGES) {
    if (f[lo] !== null && f[hi] !== null && f[lo]! > f[hi]!) [f[lo], f[hi]] = [f[hi], f[lo]];
  }
  const seller = read('seller');
  if (seller === 'dealer' || seller === 'private') f.seller = seller;
  const dealer = read('dealer');
  if (/^[a-z0-9-]{1,80}$/.test(dealer)) f.dealer = dealer;
  f.goodDeal = read('deal') === '1';
  f.barter = read('barter') === '1';
  const sort = SORTS.find((s) => s.value === read('sort'));
  if (sort) f.sort = sort.value;
  const page = Number(read('page'));
  if (Number.isInteger(page) && page > 1 && page <= 1000) f.page = page;
  return f;
}

/** Шүүлтүүрийг богино, тогтвортой URL болгоно. Хоосон утга орохгүй. */
export function filtersToParams(filters: Partial<Filters>): URLSearchParams {
  const p = new URLSearchParams();
  if (filters.q) p.set('q', filters.q);
  if (filters.cars?.length) p.set('car', filters.cars.join(','));
  for (const field of LIST_FIELDS) {
    const values = filters[field];
    if (values?.length) p.set(LISTS[field].key, values.join(','));
  }
  for (const field of NUMBER_FIELDS) {
    const v = filters[field];
    if (v) p.set(NUMBERS[field].key, String(v));
  }
  if (filters.seller) p.set('seller', filters.seller);
  if (filters.dealer) p.set('dealer', filters.dealer);
  if (filters.goodDeal) p.set('deal', '1');
  if (filters.barter) p.set('barter', '1');
  if (filters.sort && filters.sort !== 'recommended') p.set('sort', filters.sort);
  if (filters.page && filters.page > 1) p.set('page', String(filters.page));
  return p;
}

/** /mashin?car=toyota.prius&price_max=30000000 */
export function searchHref(filters: Partial<Filters>): string {
  const qs = filtersToParams(filters).toString().replaceAll('%2C', ',');
  return qs ? `/mashin?${qs}` : '/mashin';
}

function normalizeCarKey(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  return /^[a-z0-9-]{1,60}(?:\.[a-z0-9-]{1,80}){0,2}$/.test(key) ? key : null;
}

export type CarKey = { make: string; model: string | null; series: string | null };

export function splitCarKey(key: string): CarKey {
  const [make, model = null, series = null] = key.split('.');
  return { make, model, series };
}

export const carKey = (make: string, model?: string | null, series?: string | null): string =>
  [make, model, model && series ? series.toLowerCase().replace(/[^a-z0-9]+/g, '-') : null].filter(Boolean).join('.');

/** "toyota.prius.41" → "Prius 41" (маркийг нь хамт харуулах бол withMake). */
export function carKeyLabel(key: string, withMake = false): string {
  const { make, model, series } = splitCarKey(key);
  const m = findMake(make);
  const makeName = m?.name ?? titleCase(make);
  if (!model) return makeName;
  const found = findModel(make, model);
  const name = found?.name ?? titleCase(model);
  const seriesName = series
    ? (found?.series.find((s) => s.slug === series)?.value ?? series.toUpperCase())
    : null;
  return [withMake ? makeName : null, name, seriesName].filter(Boolean).join(' ');
}

const titleCase = (slug: string) =>
  slug.split('-').map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');

export type Chip = {
  /** React түлхүүр. */
  id: string;
  label: string;
  /** Энэ сонголтыг хассан шүүлтүүр. */
  without: Filters;
};

/** Идэвхтэй сонголтуудыг уншихад ойлгомжтой болгож жагсаана. */
export function activeChips(f: Filters): Chip[] {
  const chips: Chip[] = [];
  const add = (id: string, label: string, patch: Partial<Filters>) =>
    chips.push({ id, label, without: { ...f, ...patch, page: 1 } });

  if (f.q) add('q', `"${f.q}"`, { q: '' });
  for (const key of f.cars) add(`car.${key}`, carKeyLabel(key, true), { cars: f.cars.filter((k) => k !== key) });

  for (const field of LIST_FIELDS) {
    for (const value of f[field]) {
      const option = LISTS[field].options.find((o) => o.value === value);
      if (!option) continue;
      const rest = (f[field] as string[]).filter((v) => v !== value);
      add(`${field}.${value}`, chipLabel(field, option), { [field]: rest });
    }
  }
  for (const [id, label, lo, hi] of rangeLabels(f)) add(id, label, { [lo]: null, [hi]: null });
  if (f.seatsMin) add('seats', `${f.seatsMin}+ суудалтай`, { seatsMin: null });
  if (f.seller) add('seller', f.seller === 'dealer' ? 'Авто худалдаа' : 'Хувь хүн', { seller: null });
  if (f.goodDeal) add('deal', 'Зах зээлээс хямд', { goodDeal: false });
  if (f.barter) add('barter', 'Бартер авна', { barter: false });
  return chips;
}

type RangeWords = { one: string; from: string; to: string; both: string };
type RangeRow = [id: string, label: string, lo: NumberField, hi: NumberField];

/** "25–30 сая ₮", "30 сая ₮ хүртэл", "2012 оноос хойш" */
function rangeLabels(f: Filters): RangeRow[] {
  const rows: RangeRow[] = [];
  const add = (
    id: string, lo: NumberField, hi: NumberField, fmt: (n: number) => string, w: RangeWords,
  ) => {
    const [a, b] = [f[lo], f[hi]];
    if (a === null && b === null) return;
    const label =
      a !== null && b !== null
        ? a === b ? `${fmt(a)}${w.one}` : `${fmt(a)}${fmt(a).includes(' ') ? ' – ' : '–'}${fmt(b)}${w.both}`
        : a !== null ? `${fmt(a)}${w.from}` : `${fmt(b!)}${w.to}`;
    rows.push([id, label, lo, hi]);
  };
  const { priceMin, priceMax } = f;
  if (priceMin !== null && priceMax !== null && priceMin !== priceMax && priceMin >= 1e6 && priceMax < 1e9) {
    const short = (n: number) => formatPrice(n).replace(' сая ₮', '');
    rows.push(['price', `${short(priceMin)}–${formatPrice(priceMax)}`, 'priceMin', 'priceMax']);
  } else {
    add('price', 'priceMin', 'priceMax', (n) => formatPrice(n), {
      one: '', from: '-өөс дээш', to: ' хүртэл', both: '',
    });
  }
  add('year', 'yearMin', 'yearMax', String, {
    one: ' он', from: ' оноос хойш', to: ' он хүртэл', both: ' он',
  });
  add('import', 'importMin', 'importMax', String, {
    one: ' онд орж ирсэн', from: ' оноос хойш орж ирсэн', to: ' оноос өмнө орж ирсэн', both: ' онд орж ирсэн',
  });
  add('mileage', 'mileageMin', 'mileageMax', (n) => String(Math.round(n / 1000)), {
    one: ' мянган км', from: ' мянган км-ээс дээш', to: ' мянган км хүртэл', both: ' мянган км',
  });
  add('engine', 'engineMin', 'engineMax', (n) => (n / 1000).toFixed(1), {
    one: ' л', from: ' л-ээс дээш', to: ' л хүртэл', both: ' л',
  });
  return rows;
}

function chipLabel(field: ListField, option: { value: string; label: string; short?: string }): string {
  if (field === 'steering') return `${option.label} хүрд`;
  if (field === 'drive') return option.short ?? option.label;
  if (field === 'place' && option.value === UB) return 'Улаанбаатар';
  return option.label;
}

export const countActive = (f: Filters): number => activeChips(f).length;

export const hasFilters = (f: Filters): boolean => countActive(f) > 0;

function uniq<T>(list: T[]): T[] {
  return [...new Set(list)];
}

/** Хэлсэн загвар нь алга үед ижил төрлийн машин: Harrier-ийн оронд жийп. Төрөл нь мэдэгдэхгүй бол null. */
export function sameKind(f: Filters): { name: string; kind: string; filters: Filters } | null {
  if (!f.cars.length || f.body.length) return null;
  const kinds = f.cars.map((key) => {
    const { make, model, series } = splitCarKey(key);
    const body = model && typicalOf(make, model, series).body;
    return BODY_GROUPS.find((g) => (g.bodies as readonly string[]).includes(body || ''));
  });
  if (kinds.some((k) => !k)) return null;
  const groups = [...new Set(kinds.map((k) => k!))];
  return {
    name: f.cars.map((key) => carKeyLabel(key, true)).join(', '),
    kind: groups.map((g) => g.label).join(', '),
    filters: { ...f, cars: [], body: groups.map((g) => g.value), page: 1 },
  };
}
