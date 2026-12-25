import { emptyFilters, type Filters } from './filters';
import { replacePhones } from './phone';
import { understandSearch, type Use, type Wanted } from './understand';

/** Зөвлөхийн яриаг ойлгох цэвэр логик: сан, сүлжээ хэрэглэхгүй. */

/** Чатад бичсэн утас, имэйл, регистрийг хадгалах, гадагш илгээхээс өмнө нууна. */
export function hidePrivate(text: string): string {
  const rest = text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[имэйл]')
    .replace(/(?<![\p{L}\d])[А-ЯЁӨҮа-яёөү]{2}\s?\d{8}(?!\d)/gu, '[регистр]');
  return replacePhones(rest, () => '[утас]');
}

/** «Хүрд хамаагүй» гэвэл өмнө хэлсэн хүрдийн сонголтыг мартана. */
const FORGET: [RegExp, (f: Filters) => void][] = [
  [/хүрд/, (f) => { f.steering = []; }],
  [/өнгө/, (f) => { f.color = []; }],
  [/үнэ|төсөв|мөнгө/, (f) => { f.priceMin = f.priceMax = null; }],
  [/марк|загвар|ямар ч машин/, (f) => { f.cars = []; }],
  [/(?<!\p{L})он(?!\p{L})|нас/u, (f) => { f.yearMin = f.yearMax = f.importMin = f.importMax = null; }],
  [/гүйлт|км/, (f) => { f.mileageMin = f.mileageMax = null; }],
  [/дугаар/, (f) => { f.plate = []; f.plateRegion = []; }],
  [/бартер/, (f) => { f.barter = false; }],
  [/байршил|дүүрэг|хаана/, (f) => { f.place = []; }],
  [/төрөл|жийп|суудлын/, (f) => { f.body = []; }],
  [/хөтлөгч|4wd/, (f) => { f.drive = []; }],
];
const PAIRS = [['priceMin', 'priceMax'], ['yearMin', 'yearMax'], ['importMin', 'importMax'], ['mileageMin', 'mileageMax'], ['engineMin', 'engineMax']] as const;
const LISTS = ['body', 'fuel', 'gearbox', 'drive', 'steering', 'color', 'leasing', 'place'] as const;

/** Хүний бүх мессежийг дарааллаар нь нэгтгэнэ: сүүлд хэлсэн нь өмнөхөө солино. */
export function gather(messages: readonly string[]): Wanted {
  let all: Wanted = understandSearch('');
  for (const raw of messages) {
    const text = raw.toLowerCase();
    if (/шинээр эхл|дахин эхл|өөр машин хай/.test(text)) all = understandSearch('');
    const w = understandSearch(raw);
    const f = { ...all.filters };
    if (/хамаагүй|hamaagui|ялгаагүй|алийг нь ч/.test(text)) {
      for (const [word, forget] of FORGET) if (word.test(text)) forget(f);
    } else {
      for (const [min, max] of PAIRS) if (w.filters[min] !== null || w.filters[max] !== null) [f[min], f[max]] = [w.filters[min], w.filters[max]];
      for (const k of LISTS) if (w.filters[k].length) (f as Record<string, unknown>)[k] = w.filters[k];
      // «Хотын дугаартай» гэснийхээ дараа «дугаар аваагүй нь» гэвэл хоёрыг зэрэг шүүхгүй.
      if (w.filters.plate.length || w.filters.plateRegion.length) [f.plate, f.plateRegion] = [w.filters.plate, w.filters.plateRegion];
      if (w.filters.cars.length) f.cars = /(?<!\p{L})(?:бас|мөн|эсвэл)(?!\p{L})/u.test(text) ? [...new Set([...f.cars, ...w.filters.cars])] : w.filters.cars;
      f.features = [...new Set([...f.features, ...w.filters.features])];
      f.seatsMin = w.filters.seatsMin ?? f.seatsMin;
      f.seller = w.filters.seller ?? f.seller;
      f.goodDeal ||= w.filters.goodDeal;
      f.barter ||= w.filters.barter;
      f.sort = /хямд/.test(text) ? 'price_asc' : /гүйлт бага|бага гүй|гүйлт багатай/.test(text) ? 'mileage_asc' : /шинэвтэр|он дээгүүр/.test(text) ? 'year_desc' : w.filters.sort !== 'recommended' ? w.filters.sort : f.sort;
    }
    if (w.monthlyMax) f.priceMin = f.priceMax = null;
    all = {
      ...all, filters: f, uses: [...new Set([...all.uses, ...w.uses])], cars: w.cars.length ? w.cars : all.cars,
      monthlyMax: w.monthlyMax ?? (w.filters.priceMax || w.filters.priceMin ? null : all.monthlyMax), downPercent: w.downPercent ?? all.downPercent,
      downMax: w.downMax ?? all.downMax, months: w.months ?? all.months, budget: w.budget ?? all.budget, rest: [], understood: all.understood || w.understood,
    };
  }
  return all;
}

/** Хайлт биш, ерөнхий асуулт. */
export type Topic = 'check' | 'plate' | 'tax' | 'loan' | 'sell' | 'vip' | 'scam' | 'thanks' | 'hello';
const TOPICS: [Topic, RegExp][] = [
  ['scam', /луйвар|залил|хуурамч|luivar|урьдчилгаа (?:өг|шилж)/],
  ['sell', /(?:зар|машин|mashin|zar)\S*\s+(?:яаж|хэрхэн|yaj)?\s*(?:оруул|нэм|зарах|oruul|nem|zarah)|машинаа зар|mashinaa zar/],
  ['vip', /(?<!\p{L})(?:vip|вип)/u],
  ['tax', /татвар|гааль|гаалийн|онцгой албан|tatvar|gaali/],
  ['check', /шалга|анхаар|shalga|anhaar/],
  ['plate', /дугаар\S*\s+(?:авч|авах|ав|олго|өг|болох)|(?:10|арван) жил|dugaar (?:av|ug)/],
  ['loan', /(?:лизинг|зээл|lizing|leasing|zeel)\S*.*(?:яаж|хэрхэн|нөхцөл|бүрд|шаард|хүү|yaj)/],
  ['thanks', /баярлалаа|гоё байна|bayarlalaa|thanks|rahmat/],
  ['hello', /^(?:сайн\s?(?:уу|байна уу)|сайн байцгаана уу|sain\s?(?:uu|baina uu)|hi|hello|hey|байна уу|bnu)[\s!?.,]*$/],
];
export const topicOf = (text: string): Topic | null => TOPICS.find(([, re]) => re.test(text.toLowerCase().trim()))?.[0] ?? null;

/** «Prius 41, Aqua хоёрын аль нь дээр вэ», «ялгаа нь юу вэ». «Аль нь ч болно» бол харьцуулах биш, хайх гэсэн үг. */
const COMPARING = /(?:^|[\s,])(?:аль|алийг|ali|aliig)(?=[\s?,.]|$)(?!\s+(?:(?:нь|n|ni)\s+)?(?:ч|ch)(?:\s|$))|ялгаа|харьцуул|дээр вэ|yalgaa|haritsuul|deer ve/;
export const isComparing = (text: string): boolean => COMPARING.test(text.toLowerCase());

export const hasBudget = (w: Wanted) => !!(w.filters.priceMax || w.filters.priceMin || w.monthlyMax);
export const hasNeed = (w: Wanted) => !!(w.uses.length || w.filters.body.length || w.filters.seatsMin || w.filters.drive.length || w.filters.features.length);
export const nothing = (w: Wanted) => !w.uses.length && !w.monthlyMax && JSON.stringify({ ...w.filters, q: '' }) === JSON.stringify(emptyFilters());

/** Зориулалтад тохирохыг зарын талбараас л гаргана: «эдвэрдэггүй» гэх мэт зар дээр байхгүйг хэлэхгүй. */
export const USE_NEEDS: Record<Use, { fuel?: string[]; body?: string[]; drive?: string[]; features?: string[]; maxCc?: number; seats?: number }> = {
  economy: { fuel: ['hybrid', 'electric', 'plugin'], maxCc: 1800 },
  country: { body: ['suv', 'pickup'], drive: ['awd'] },
  family: { body: ['minivan', 'suv', 'wagon'], seats: 7 },
  first: { maxCc: 1800 },
  taxi: { fuel: ['hybrid', 'electric', 'plugin'], body: ['sedan', 'wagon', 'hatchback'], maxCc: 1800 },
  cargo: { body: ['pickup', 'truck', 'van'] },
  city: { body: ['hatchback', 'sedan', 'wagon'], maxCc: 1800 },
  comfort: { features: ['leather', 'power_seats', 'cooled_seats', 'sunroof'] },
  winter: { drive: ['awd'], features: ['heated_seats', 'heated_wheel', 'webasto', 'remote_start', 'winter_package'] },
  reliable: {},
};
