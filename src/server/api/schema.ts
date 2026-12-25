import { z } from 'zod';
import { LISTING_STATUSES, WEBHOOK_EVENTS } from '@/db/schema';
import { filtersToParams, LEASING_FILTERS, parseFilters, type Filters } from '@/domain/filters';
import { listingInput, listingPatch, MAX_PHOTOS } from '@/domain/listing-input';
import {
  BODIES, BODY_GROUPS, COLORS, DRIVES, FEATURES, FUELS, GEARBOXES, LEASINGS, PLATE_REGIONS, PLATE_STATUSES, SORTS, STEERINGS, valuesOf,
} from '@/domain/options';
import { AIMAGS, DISTRICTS } from '@/domain/places';
import { AppError } from '../errors';

/** API-ийн бүх талбар нэг дор. Шалгалт, OpenAPI, /hugjuulegch хуудас гурвуулаа эндээс уншина. */

type Choices = readonly { value: string; label: string }[];
export type Help = { help: string; options?: Choices };

export const WEBHOOK_LABELS: Record<(typeof WEBHOOK_EVENTS)[number], string> = {
  'listing.created': 'Шинэ зар нийтлэгдсэн',
  'listing.updated': 'Үнэ, мэдээлэл өөрчлөгдсөн',
  'listing.sold': 'Машин зарагдсан',
  'listing.removed': 'Зар буусан',
};
const EVENTS = WEBHOOK_EVENTS.map((value) => ({ value, label: WEBHOOK_LABELS[value] }));

const photoList = z.array(z.string().trim().min(1).max(2000)).max(MAX_PHOTOS, { error: `${MAX_PHOTOS}-оос илүү зураг оруулах боломжгүй` });
const { brand, model, year, price } = listingInput.shape;

export const patchBody = z.strictObject({ ...listingPatch.shape, photos: photoList.optional() });
export const createBody = z.strictObject({
  ...patchBody.shape, brand, model, year, price,
  external_id: z.string().trim().min(1).max(100).regex(/^\P{Cc}+$/u, 'Далд тэмдэгт орсон байна').optional(),
});
export type CreateBody = z.output<typeof createBody>;

export const publishBody = z.strictObject({ consent: z.boolean().optional() });
export const photoBody = z.strictObject({ url: z.string().max(2000) });
export const webhookBody = z.strictObject({ url: z.string().trim().max(500), events: z.array(z.enum(WEBHOOK_EVENTS)).min(1) });

export const priceQuery = z.strictObject({
  brand: z.string().trim().min(1).max(40), model: z.string().trim().min(1).max(60),
  year: z.coerce.number().int().min(1950).max(2100), km: z.coerce.number().int().min(0).max(2_000_000).optional(),
});

/** Илгээх талбарын тайлбар. Шинэ талбар нэмээд энд бичихгүй бол төрлийн шалгалт унана. */
export const INPUT_HELP: Record<keyof CreateBody | 'consent' | 'url' | 'events' | 'km', Help> = {
  brand: { help: 'Марк. Кирилл, латин аль нь ч болно: Toyota, Тоёота' },
  model: { help: 'Загвар, цувралтай нь: Prius 41' },
  year: { help: 'Үйлдвэрлэсэн он' },
  importYear: { help: 'Монголд орж ирсэн он' },
  price: { help: 'Үнэ, төгрөгөөр. 0 бол «Үнэ тохирно»' },
  negotiable: { help: 'Үнэ нь тохирох уу' },
  barter: { help: 'Бартер авах уу' },
  mileage: { help: 'Гүйлт, км. Нийтлэхэд заавал' },
  fuel: { help: 'Хөдөлгүүр. Нийтлэхэд заавал', options: FUELS },
  gearbox: { help: 'Хурдны хайрцаг. Нийтлэхэд заавал', options: GEARBOXES },
  drive: { help: 'Зүтгүүр', options: DRIVES },
  steering: { help: 'Жолооны байрлал', options: STEERINGS },
  body: { help: 'Их бие', options: BODIES },
  color: { help: 'Өнгө', options: COLORS },
  interior: { help: 'Салоны өнгө', options: COLORS },
  engineCc: { help: 'Моторын багтаамж, см³: 1800' },
  seats: { help: 'Суудлын тоо' },
  plate: { help: 'Улсын дугаар', options: PLATE_STATUSES },
  plateRegion: { help: 'Аль газрын дугаар. plate нь with_plate үед л хадгална', options: PLATE_REGIONS },
  leasing: { help: 'Лизингийн төрлүүд', options: LEASINGS },
  downPercent: { help: 'Лизингийн урьдчилгаа, хувиар' },
  features: { help: 'Тоноглол', options: FEATURES },
  description: { help: 'Тайлбар, 5000 тэмдэгт хүртэл' },
  video: { help: 'Бичлэгийн https холбоос' },
  photos: { help: 'Зургийн https холбоосууд, эсвэл POST /photos-оос авсан src. Эхнийх нь нүүр зураг. Нийтлэхэд 1-ээс доошгүй' },
  aimag: { help: 'Аймаг, нийслэл. Өгөхгүй бол ub', options: AIMAGS },
  district: { help: 'Дүүрэг. aimag нь ub бол нийтлэхэд заавал', options: DISTRICTS },
  contactName: { help: 'Зар дээр харагдах нэр. Өгөхгүй бол таны бүртгэлийн нэр' },
  phone: { help: 'Зар дээр харагдах утас. Өгөхгүй бол таны бүртгэлийн утас. API-ийн хариунд буцаж ирэхгүй' },
  refCode: { help: 'Танай дотоод дугаар' },
  external_id: { help: 'Танай систем дэх зарын дугаар. Ижил дугаараар дахин илгээвэл шинэ зар үүсэхгүй, байгаа зар буцна' },
  consent: { help: 'Утас, нэр, байршлаа зар дээр харуулахыг зөвшөөрсөн бол true. Анхны зар дээр нэг удаа хэрэгтэй' },
  url: { help: 'https хаяг' },
  events: { help: 'Ямар үед мэдэгдэх вэ', options: EVENTS },
  km: { help: 'Гүйлт, км' },
};

type Param = Help & { type?: 'integer' };

/** Сайтын хайлтын холбоостой нэг нэртэй: /mashin?… доторхыг хуулаад шууд ашиглана. */
export const LIST_PARAMS: Record<string, Param> = {
  q: { help: 'Зарын бичвэрээс хайх үг' },
  car: { help: 'toyota, toyota.prius эсвэл toyota.prius.41. Түлхүүрийг /cars-аас авна' },
  body: { help: 'Төрөл', options: BODY_GROUPS },
  fuel: { help: 'Хөдөлгүүр', options: FUELS },
  gearbox: { help: 'Хурдны хайрцаг', options: GEARBOXES },
  drive: { help: 'Зүтгүүр', options: DRIVES },
  steering: { help: 'Жолооны байрлал', options: STEERINGS },
  color: { help: 'Өнгө', options: COLORS },
  plate: { help: 'Улсын дугаар', options: PLATE_STATUSES },
  plate_region: { help: 'Аль газрын дугаар', options: PLATE_REGIONS },
  leasing: { help: 'Лизинг', options: LEASING_FILTERS },
  features: { help: 'Тоноглол. Бүгд нь байх ёстой', options: FEATURES },
  place: { help: 'Дүүрэг, аймаг', options: [...AIMAGS, ...DISTRICTS] },
  price_min: { help: 'Үнийн доод хязгаар, төгрөг', type: 'integer' },
  price_max: { help: 'Үнийн дээд хязгаар, төгрөг', type: 'integer' },
  year_min: { help: 'Үйлдвэрлэсэн он, үүнээс хойш', type: 'integer' },
  year_max: { help: 'Үйлдвэрлэсэн он, үүнийг хүртэл', type: 'integer' },
  import_min: { help: 'Орж ирсэн он, үүнээс хойш', type: 'integer' },
  import_max: { help: 'Орж ирсэн он, үүнийг хүртэл', type: 'integer' },
  km_min: { help: 'Гүйлтийн доод хязгаар, км', type: 'integer' },
  km_max: { help: 'Гүйлтийн дээд хязгаар, км', type: 'integer' },
  cc_min: { help: 'Моторын доод багтаамж, см³', type: 'integer' },
  cc_max: { help: 'Моторын дээд багтаамж, см³', type: 'integer' },
  seats_min: { help: 'Суудлын тоо, үүнээс дээш', type: 'integer' },
  seller: { help: 'Хэн зарж байгаа', options: [{ value: 'dealer', label: 'Авто худалдаа' }, { value: 'private', label: 'Хувь хүн' }] },
  dealer: { help: 'Авто худалдааны нэр: /hudaldaa/… холбоосын сүүлийн хэсэг' },
  deal: { help: 'Зөвхөн зах зээлээс хямд', options: [{ value: '1', label: 'Тийм' }] },
  barter: { help: 'Зөвхөн бартер авах зар', options: [{ value: '1', label: 'Тийм' }] },
  sort: { help: 'Эрэмбэ', options: SORTS },
  page: { help: 'Хуудас, 1-ээс 1000', type: 'integer' },
};
/** Олон утгыг таслалаар авдаг параметрүүд. */
export const MULTI = new Set(['car', 'body', 'fuel', 'gearbox', 'drive', 'steering', 'color', 'plate', 'plate_region', 'leasing', 'features', 'place']);
export const PER_PAGE = { help: 'Нэг хуудсанд хэдэн зар, 1-ээс 50', max: 50, default: 24 };

const SAME_AS_EMPTY: Record<string, string> = { page: '1', sort: 'recommended', deal: '0', barter: '0' };
const split = (s: string) => s.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);

/** Сайт буруу утгыг чимээгүй хаядаг. API-д хаявал "бүх машин" буцаад төөрөгдүүлнэ, тиймээс алдаа болгоно. */
export function listQuery(params: URLSearchParams): Filters {
  const fields: Record<string, string> = {};
  for (const key of new Set(params.keys())) {
    const spec = Object.hasOwn(LIST_PARAMS, key) ? LIST_PARAMS[key] : null;
    const sent = params.getAll(key).join(',').trim();
    if (!spec) fields[key] = 'Ийм шүүлтүүр алга.';
    else if (sent && sent !== SAME_AS_EMPTY[key] && key !== 'q') {
      const kept = filtersToParams(parseFilters({ [key]: sent })).get(key) ?? '';
      const ok = MULTI.has(key) ? split(sent).every((v) => split(kept).includes(v)) : spec.type ? kept !== '' && Number(kept) === Number(sent) : kept === sent;
      if (!ok) fields[key] = spec.options ? `Зөвшөөрөх утга: ${spec.options.map((o) => o.value).join(', ')}.` : 'Утга нь буруу байна.';
    }
  }
  const [bad] = Object.entries(fields);
  if (bad) throw new AppError(`${bad[0]}: ${bad[1]}`, 422, fields);
  return parseFilters(params);
}

export function perPage(raw: string | null): number {
  if (!raw) return PER_PAGE.default;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > PER_PAGE.max) throw new AppError(`per_page: 1-ээс ${PER_PAGE.max} хүртэл байна`, 422, { per_page: `1-ээс ${PER_PAGE.max} хүртэл байна` });
  return n;
}

const d = <T extends z.ZodType>(schema: T, help: string): T => schema.describe(help);
const choice = <const T extends Choices>(options: T, help: string) =>
  z.enum(valuesOf(options) as [string, ...string[]]).nullable().describe(`${help}. ${options.map((o) => `${o.value}: ${o.label}`).join(', ')}`);

const marketOut = z.object({
  count: d(z.int(), 'Харьцуулсан машины тоо'),
  low: d(z.int(), 'Дундын 50 хувийн доод үнэ'), median: d(z.int(), 'Голч үнэ'), high: d(z.int(), 'Дундын 50 хувийн дээд үнэ'),
  rating: d(z.enum(['low', 'fair', 'high', 'too_low']).nullable(), 'low: зах зээлээс хямд, fair: зах зээлийн үнэ, high: өндөр, too_low: хэт хямд, null: дүгнэх мэдээлэл хүрэлцээгүй'),
  diffPercent: d(z.int().nullable(), 'Голч үнээс хэдэн хувиар зөрсөн'),
});

/** Нийтэд гарах зар. Утас, имэйл, зарагчийн нэр, эзний дугаар энд ХЭЗЭЭ Ч орохгүй. */
export const publicListing = z.object({
  id: d(z.int(), 'Зарын дугаар'),
  url: d(z.string(), 'Зарын хуудас. Утас нь тэнд бий'),
  status: d(z.enum(LISTING_STATUSES), 'active: зарагдаж байгаа, sold: зарагдсан. Бусад төлөв зөвхөн эзэнд нь харагдана'),
  title: d(z.string(), 'Марк, загвар, цуврал'),
  car: d(z.string().nullable(), 'car шүүлтүүрт өгөх түлхүүр'),
  brand: z.string().describe('Марк'), model: z.string().describe('Загвар'),
  series: z.string().nullable().describe('Цуврал'), trim: z.string().nullable().describe('Хувилбар'),
  year: d(z.int(), 'Үйлдвэрлэсэн он'), importYear: d(z.int().nullable(), 'Орж ирсэн он'),
  price: d(z.int(), 'Үнэ, төгрөг. 0 бол «Үнэ тохирно»'), oldPrice: d(z.int().nullable(), 'Хямдрахаас өмнөх үнэ'),
  negotiable: d(z.boolean(), 'Үнэ нь тохирох уу'), barter: d(z.boolean(), 'Бартер авах уу'), mileage: d(z.int().nullable(), 'Гүйлт, км'),
  fuel: choice(FUELS, 'Хөдөлгүүр'), gearbox: choice(GEARBOXES, 'Хурдны хайрцаг'), drive: choice(DRIVES, 'Зүтгүүр'),
  steering: choice(STEERINGS, 'Жолооны байрлал'), body: choice(BODIES, 'Их бие'), color: choice(COLORS, 'Өнгө'),
  interior: choice(COLORS, 'Салоны өнгө'), plate: choice(PLATE_STATUSES, 'Улсын дугаар'),
  plateRegion: choice(PLATE_REGIONS, 'Аль газрын дугаар'),
  engineCc: d(z.int().nullable(), 'Моторын багтаамж, см³'), seats: d(z.int().nullable(), 'Суудлын тоо'),
  leasing: d(z.array(z.string()), 'Лизингийн төрлүүд'), downPercent: d(z.int().nullable(), 'Урьдчилгаа, хувь'),
  features: d(z.array(z.string()), 'Тоноглол'),
  description: d(z.string(), 'Тайлбар. Доторх утас, имэйлийг хассан'), video: d(z.string().nullable(), 'Бичлэгийн холбоос'),
  photos: d(z.array(z.object({ url: z.string(), width: z.int().nullable(), height: z.int().nullable() })), 'Зургууд, эхнийх нь нүүр'),
  aimag: d(z.string(), 'Аймаг, нийслэл'), district: d(z.string().nullable(), 'Дүүрэг'), place: d(z.string(), 'Байршлын нэр'),
  vip: d(z.boolean(), 'Төлбөртэй онцолсон зар. Харуулахдаа «VIP» гэж тэмдэглэнэ үү'),
  market: d(marketOut.nullable(), 'Ижил машинуудын зар дээрх үнэ'),
  seller: d(z.object({ kind: z.enum(['dealer', 'private']), name: z.string().nullable(), url: z.string().nullable() }), 'Авто худалдаа бол нэр, хуудас. Хувь хүн бол нэр нь хоосон'),
  publishedAt: d(z.string().nullable(), 'Нийтэлсэн цаг'), updatedAt: d(z.string(), 'Сүүлд өөрчилсөн цаг'), soldAt: d(z.string().nullable(), 'Зарагдсан цаг'),
});
export type PublicListing = z.output<typeof publicListing>;

/** Зарын эзний түлхүүрээр уншихад нэмж ирэх талбарууд. */
export const ownListingOut = publicListing.extend({
  external_id: d(z.string().nullable(), 'Танай систем дэх дугаар'),
  missing: d(z.record(z.string(), z.string()), 'Нийтлэхэд юу дутуу байгаа. Хоосон бол бэлэн'),
  rejectReason: d(z.string().nullable(), 'Татгалзсан шалтгаан'), expiresAt: d(z.string().nullable(), 'Зарын хугацаа дуусах цаг'),
});
export type OwnListing = z.output<typeof ownListingOut>;

export const listOut = z.object({
  data: d(z.array(publicListing), 'Зарууд'),
  page: z.int().describe('Хуудас'), per_page: z.int().describe('Нэг хуудсан дахь тоо'),
  total: z.int().describe('Нийт зар'), pages: z.int().describe('Нийт хуудас'),
});

export const carsOut = z.object({
  data: z.array(z.object({
    key: z.string().describe('car шүүлтүүрт өгөх түлхүүр'), name: z.string(), country: z.string().nullable(),
    models: z.array(z.object({
      key: z.string(), name: z.string(), body: z.string().nullable(),
      series: z.array(z.object({ key: z.string(), name: z.string() })),
    })),
  })).describe('Маркууд, загвар, цувралтай нь'),
});

export const priceOut = z.object({
  title: d(z.string(), 'Бидний таньсан машин'), car: d(z.string(), 'car шүүлтүүрт өгөх түлхүүр'), year: z.int().describe('Он'), km: z.int().nullable().describe('Гүйлт'),
  market: d(marketOut.pick({ count: true, low: true, median: true, high: true }).nullable(), 'Харьцуулах зар цөөн бол null'),
  note: d(z.string(), 'Тооны тайлбар'),
});

export const photoOut = z.object({ src: d(z.string(), 'Зарын photos талбарт өгөх утга'), url: d(z.string(), 'Зургийн холбоос'), width: z.int().describe('Өргөн'), height: z.int().describe('Өндөр') });

export const webhookOut = z.object({
  id: z.int().describe('Дугаар'), url: z.string().describe('Мэдэгдэл хүргэх хаяг'), events: z.array(z.string()).describe('Үйл явдлууд'),
  active: d(z.boolean(), '50 удаа дараалан хүргэж чадаагүй бол false болно'), createdAt: z.string().describe('Нэмсэн цаг'),
});
export const webhookNewOut = webhookOut.extend({ secret: d(z.string(), 'Гарын үсэг шалгах нууц. Зөвхөн энэ удаа харагдана') });

export const errorOut = z.object({
  error: z.object({
    code: d(z.string(), 'Програмаар шалгах тогтмол утга'), message: d(z.string(), 'Монгол тайлбар'),
    fields: d(z.record(z.string(), z.string()), 'Аль талбар яагаад буруу вэ'),
  }),
});
