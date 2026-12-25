import { MAKE_ROWS, type Typical } from './car-data';
import type { Body } from './options';
import { looseParts, looseText, slugify } from './text';

export type Series = { value: string; slug: string; aliases: string[] };

export type Model = {
  make: string;
  slug: string;
  name: string;
  body: Body;
  aliases: string[];
  series: Series[];
  typical: Record<string, Typical>;
};

export type Make = {
  slug: string;
  name: string;
  country: string;
  aliases: string[];
  models: Model[];
};

export const MAKES: Make[] = MAKE_ROWS.map((row) => {
  const makeSlug = slugify(row.name);
  return {
    slug: makeSlug,
    name: row.name,
    country: row.country,
    aliases: [row.name, ...split(row.aliases, ',')],
    models: row.models.map(([name, body, aliases = '', series = '', typical = {}]) => ({
      make: makeSlug,
      slug: slugify(name),
      name,
      body,
      aliases: [name, ...split(aliases, ',')],
      series: split(series, ' ').map((s) => {
        const [value, ...rest] = s.split('|');
        return { value, slug: slugify(value), aliases: [value, ...rest] };
      }),
      typical: isTypical(typical) ? { '*': typical } : typical,
    })),
  };
});

function split(text: string, sep: string): string[] {
  return text.split(sep).map((s) => s.trim()).filter(Boolean);
}

function isTypical(t: Typical | Record<string, Typical>): t is Typical {
  return !Object.values(t).some((v) => typeof v === 'object');
}

const makeBySlug = new Map(MAKES.map((m) => [m.slug, m]));
const modelBySlug = new Map(MAKES.flatMap((m) => m.models.map((x) => [`${m.slug}.${x.slug}`, x])));

export const findMake = (slug: string | null | undefined): Make | undefined =>
  slug ? makeBySlug.get(slug) : undefined;

export const findModel = (
  make: string | null | undefined,
  model: string | null | undefined,
): Model | undefined => (make && model ? modelBySlug.get(`${make}.${model}`) : undefined);

/** Загварын ердийн мотор, хөтлөгч, түлш. Маягт урьдчилж бөглөхөд. */
export function typicalOf(make: string, model: string, series?: string | null): Typical & { body?: Body } {
  const m = findModel(make, model);
  if (!m) return {};
  return {
    ...(m.typical[series ?? ''] ?? m.typical['*'] ?? {}),
    body: BODY_BY_SERIES[`${make}.${model}.${series}`] ?? m.body,
  };
}

/** Нэг загварын зарим цуврал нь өөр их биетэй: Prius α (40, 41) бол вагон. */
const BODY_BY_SERIES: Record<string, Body> = {
  'toyota.prius.40': 'wagon',
  'toyota.prius.41': 'wagon',
};

// ---------------------------------------------------------------------------
// Бичвэрээс машин таних
// ---------------------------------------------------------------------------

type Pattern = {
  re: RegExp;
  make: Make;
  model?: Model;
  alias: string;
  key: string;
  /** Дангаараа хангалтгүй нэр: маркаа эсвэл цувралаа хамт хэлсэн байх ёстой. */
  weak: boolean;
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Үсэг, тооны хооронд зай байсан ч, байгаагүй ч таарна: "rav 4" = "rav4". */
function aliasRegex(key: string): RegExp {
  const body = key
    .split(/\s+|(?<=\d)(?=[a-z])|(?<=[a-z])(?=\d)/)
    .map(escape)
    .join('\\s?');
  const before = /^\d/.test(key) ? '(?<![\\d])' : '(?<![a-z])';
  const after = /\d$/.test(key) ? '(?!\\d)' : '(?![a-z])';
  return new RegExp(before + body + after, 'g');
}

/** Энгийн үгтэй андуурагдах нэрс. Маркаа хэлсэн үед л танина. */
const AMBIGUOUS = new Set(
  [
    'cruiser', 'surf', 'march', 'move', 'note', 'kicks', 'pilot', 'stream', 'fit', 'han', 'tank',
    'танк', 'ora', 'ора', 'song', 'spark', 'focus', 'edge', 'escape', 'range', 'ranger', 'hunter', 'galaxy',
    'atlas', 'sport', 'crown cross', 'rover', 'mini', 'мини', 'патриот', 'сай', 'саи', 'sai',
    'раш', 'rush', 'виш', 'рог', 'сима', 'куб', 'ноа', 'марч', 'эксига', 'ария', 'рэй', 'ray', 'сил', 'seal',
    'леопард', 'гига', 'форвард', 'раннер', 'runner', 'athlete', 'атлет', 'круз', 'дельфин', 'li', 'бид',
    'ваз', 'рам', 'ram', '86', '911', '1500', '2500', '66', '001', '009', 'unit', 'models', 'пилот', 'бонго',
    // «газ» гэвэл бараг үргэлж түлш (LPG). «ГАЗ 66» нь загвараараа танигдана.
    'gaz', 'газ',
    // «орос» гэсэн үг галигаараа «urus»-тай ижил.
    'urus', 'урус',
  ].map(looseText),
);

/** Гурван үсэгтэй ч өөр утгагүй, машины нэр гэдэг нь тодорхой нэрс. */
const DISTINCT = new Set(
  [
    'ist', 'chr', 'c hr', 'crv', 'cr v', 'hrv', 'hr v', 'zrv', 'gtr', 'rvr', 'asx', 'xv', 'fj', 'gle', 'gls',
    'glc', 'glk', 'gla', 'glb', 'cla', 'cls', 'клс', 'clk', 'eqb', 'eqc', 'eqe', 'eqs', 'srx', 'trx', 'mpv', 'crz', 'gyl', 'ayz',
    'gt r', 'zr v', 'mu x', 'mux', 'wrx', 'врх', 'рвр', 'срв', 'lbx',
  ].map(looseText),
);

const PATTERNS: Pattern[] = MAKES.flatMap((make) => [
  ...make.aliases.map((a) => pattern(make, undefined, a)),
  ...make.models.flatMap((model) => model.aliases.map((a) => pattern(make, model, a))),
])
  .filter((p) => p.key.length > 1 && p.make.slug !== 'other')
  // Урт нэр эхэнд ("Land Cruiser Prado" → "Land Cruiser"), тэнцвэл загвар нь маркаасаа түрүүлнэ.
  .sort((a, b) => b.key.length - a.key.length || Number(!!b.model) - Number(!!a.model));

function pattern(make: Make, model: Model | undefined, alias: string): Pattern {
  const key = looseText(alias);
  const short = !!model && key.replace(/[^a-z]/g, '').length <= 3 && !/\d/.test(key);
  const weak = AMBIGUOUS.has(key) || (short && !DISTINCT.has(key)) || /^\d+$/.test(key);
  return { re: aliasRegex(key), make, model, alias, key, weak };
}

export type CarMatch = {
  make: string;
  makeName: string;
  model: string | null;
  modelName: string | null;
  series: string | null;
};

type Hit = { start: number; end: number; pattern: Pattern };

function findHits(text: string, knownMake?: string): Hit[] {
  const hits: Hit[] = [];
  const taken: boolean[] = [];
  const free = (a: number, b: number) => {
    for (let i = a; i < b; i++) if (taken[i]) return false;
    return true;
  };
  const strongMakes = new Set<string>(knownMake ? [knownMake] : []);
  for (const p of PATTERNS) {
    if (p.model || p.weak) continue;
    for (const m of text.matchAll(p.re)) if (m[0]) strongMakes.add(p.make.slug);
  }
  for (const p of PATTERNS) {
    for (const m of text.matchAll(p.re)) {
      const start = m.index;
      const end = start + m[0].length;
      if (!m[0] || !free(start, end)) continue;
      // Олон маркт давхцдаг нэрийг (Ranger, Bongo) маркаар нь ялгана.
      if (p.model && strongMakes.size > 0 && !strongMakes.has(p.make.slug)) {
        const other = PATTERNS.some(
          (o) => o !== p && o.key === p.key && o.model && strongMakes.has(o.make.slug),
        );
        if (other) continue;
      }
      if (p.weak && !strongMakes.has(p.make.slug)) {
        const seriesNext = p.model && readSeries(text.slice(end), p.model, true);
        // "сай" дангаараа SAI машин. "30 сай" бол 30 сая төгрөг.
        const isSai = p.model?.slug === 'sai' && !/\d\s?$/.test(text.slice(0, start));
        if (!seriesNext && !isSai) continue;
      }
      hits.push({ start, end, pattern: p });
      for (let i = start; i < end; i++) taken[i] = true;
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

const UNIT_AFTER =
  /^\s?(?:saya|sai|sya|terbum|m(?:in|yan|ing)|km?\b|un\b|un[uidt]|huv|sar|jil|hun\b|huni|suudal|tsts|hurtel|dush|desh|urchim)/;

const YEAR_END = (new Date().getFullYear() % 100) + 1;
function isYearPair(made: string, after: string): boolean {
  const came = after.match(/^\s?(\d{2})(?!\d)/)?.[1];
  return !!came && /^\d+$/.test(made) && Number(made) <= Number(came) && Number(came) <= YEAR_END;
}

type SeriesHit = { value: string; from: number; to: number };

/** Загварын дараах цувралыг уншина. "20 сая" дахь 20-ийг цуврал гэж андуурахгүй. */
function readSeriesAt(rest: string, model: Model, adjacent = true): SeriesHit | null {
  let best: SeriesHit | null = null;
  for (const s of model.series) {
    for (const alias of s.aliases) {
      const key = looseText(alias);
      if (!key) continue;
      const re = new RegExp(`${adjacent ? '^\\s?' : '(?<![a-z\\d])'}${escape(key)}(?!\\d)(?![a-z]${/[a-z]$/.test(key) ? '' : '{3}'})`);
      const m = rest.match(re);
      if (!m) continue;
      const to = (m.index ?? 0) + m[0].length;
      if (/^\d+$/.test(key) && UNIT_AFTER.test(rest.slice(to))) continue;
      // «NX300h» нь «300» биш «300h»: хамгийн урт таарсныг авна.
      if (!best || key.length > best.to - best.from) best = { value: s.value, from: to - key.length, to };
    }
  }
  return best;
}

const readSeries = (rest: string, model: Model, adjacent: boolean): string | null =>
  readSeriesAt(rest, model, adjacent)?.value ?? null;

/** Энгийн утга нь илүү түгээмэл: «бид 5 хүнтэй», «газтай», «орос», «Хан-Уул», «мини вэн», «хүйтэнд сул», «куб багатай». */
const PLAIN_KEYS = new Set(['бид', 'li', 'газ', 'орос', 'хан', 'мини'].map(looseText));
const PLAIN_WORDS = new Set(['сул', 'sul', 'куб', 'kub']);
/** Хоёр үсгийн нэрээс өөр утгагүй нь. Эхний гурав нь хувилбарын нэр ч байдаггүй: «prado gx»-ийн GX бол хувилбар. */
const CLEAR_PAIRS = ['rx', 'nx', 'ux', 'gx', 'lx', 'ls', 'gs', 'hs', 'ct', 'lc', 'rc', 'fx', 'gl'].map(looseText);

/**
 * Маркгүйгээр ганц үгээр хэлсэн машин: «fit», «виш», «rx». alone: өөр нэг ч үг байхгүй, тэгвэл «es», «mini», «570» ч машин.
 * beside: өөр машиныг нэрээр нь хэлсэн, тэгвэл хоёр үсэг нь түүний хувилбар байж мэднэ.
 */
export function carByWord(word: string, { alone = false, beside = false } = {}): CarMatch[] {
  const key = looseText(word);
  if (key === 'gaz' || key === 'sai') return []; // «газ» бол шатахуун, «25 say» бол үнэ. SAI-г findHits таньдаг
  if (alone && ['100', '105', '200', '300'].includes(key)) return findCars(`land cruiser ${key}`);
  if (alone && ['20', '30', '41'].includes(key)) return findCars(`prius ${key}`);
  const pairs = beside ? CLEAR_PAIRS.slice(0, 3) : CLEAR_PAIRS;
  const latin = word.replace(/[^a-zа-яёөү]/gi, '').length;
  if (!alone && (PLAIN_KEYS.has(key) || PLAIN_WORDS.has(word.toLowerCase()) || /^\d+$/.test(key) || (latin < 3 && !pairs.includes(key)))) return [];
  // Гурав хүртэл үсэгтэй нэрийг яг бичсэнээр нь: «xss» бол HS биш.
  const same = (p: Pattern) => p.key === key && (latin > 3 || p.alias.toLowerCase() === word.toLowerCase());
  return unique(PATTERNS.filter((p) => p.weak && same(p)).map(({ make, model }) =>
    match(make, model, model?.series.find((x) => x.aliases.some((a) => looseText(a) === key))?.value ?? null)));
}

/** Бичвэрт дурдсан бүх машин: "приус 30 эсвэл 41, эсвэл rx350". */
export const findCars = (text: string): CarMatch[] => findCarSpans(text).cars;

export type Span = { start: number; end: number };

/** Машинууд ба тэдгээрийн эх бичвэр дэх байрлал. */
export function findCarSpans(text: string): { cars: CarMatch[]; spans: Span[] } {
  const loose = looseParts(text);
  const src = loose.text;
  const hits = findHits(src);
  const cars: CarMatch[] = [];
  const spans: Span[] = [];
  const mark = (from: number, to: number) => {
    const inside = loose.parts.filter((p) => p.from < to && p.to > from);
    if (inside.length) spans.push({ start: inside[0].start, end: inside[inside.length - 1].end });
  };
  for (const [i, hit] of hits.entries()) {
    const { make, model } = hit.pattern;
    mark(hit.start, hit.end);
    if (!model) {
      if (!hits.some((h) => h.pattern.model && h.pattern.make === make)) cars.push(match(make));
      continue;
    }
    // Загварын дараах цувралуудыг дараалан уншина: "приус 30, 35, 41".
    const limit = hits[i + 1]?.start ?? src.length;
    let at = hit.end;
    const found: string[] = [];
    for (;;) {
      const next = readSeriesAt(src.slice(at, limit), model);
      if (!next) break;
      // «приус 41 11/21»: 11 нь дараагийн цуврал биш, он.
      if (found.length && isYearPair(next.value, src.slice(at + next.to, limit))) break;
      found.push(next.value);
      mark(at + next.from, at + next.to);
      at += next.to;
      at += src.slice(at, limit).match(/^\s(?:ba|bulun|buyu|esvel|yumu|or)(?=\s)/)?.[0].length ?? 0;
    }
    // «41 приус», «200 ланд»: цуврал нь нэрийнхээ өмнө. «20-30 приус» бол үнэ.
    const before = found.length ? null : src.slice(hits[i - 1]?.end ?? 0, hit.start).match(/(?<![\d.,]|\d[\s-])\d{2,3}\s$/);
    const ahead = before && model.series.find((x) => x.aliases.includes(before[0].trim()));
    if (ahead) {
      found.push(ahead.value);
      mark(hit.start - before[0].length, hit.start - 1);
    }
    // "lexus 570": цувралын дугаараар нь загварыг нь таньсан.
    const own = model.series.find((x) => x.aliases.some((a) => looseText(a) === hit.pattern.key));
    if (found.length === 0) cars.push(match(make, model, own?.value ?? null));
    for (const s of found) cars.push(match(make, model, s));
  }
  return { cars: unique(cars), spans };
}

function match(make: Make, model?: Model, series: string | null = null): CarMatch {
  return {
    make: make.slug,
    makeName: make.name,
    model: model?.slug ?? null,
    modelName: model?.name ?? null,
    series,
  };
}

export const makeOnly = (slug: string): CarMatch => match(findMake(slug)!);

function unique(list: CarMatch[]): CarMatch[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const key = `${c.make}.${c.model}.${c.series}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

export type ResolvedCar = {
  make: string;
  makeName: string;
  model: string;
  modelName: string;
  series: string | null;
  trim: string | null;
  known: boolean;
};

/**
 * Зарын гарчиг, импортын "марк + загвар" талбараас машиныг таньж цэвэрлэнэ.
 * Танихгүй загвар ирвэл алдаа гаргахгүй, бичсэн нэрээр нь хадгална.
 */
export function resolveCar(brand: string, model = ''): ResolvedCar {
  const brandText = brand.trim();
  const modelText = model.replace(/#\s*\w+/g, ' ').replace(/\s+/g, ' ').trim();
  const full = `${brandText} ${modelText}`.trim();
  const src = looseText(full);
  const knownMake = findHits(looseText(brandText)).find((h) => !h.pattern.model)?.pattern.make;
  const hits = findHits(src, knownMake?.slug);
  const modelHit =
    hits.find((h) => h.pattern.model && (!knownMake || h.pattern.make === knownMake)) ??
    hits.find((h) => h.pattern.model);
  const make = modelHit?.pattern.make ?? knownMake ?? hits[0]?.pattern.make;

  if (!make) {
    const [first = 'Бусад', ...rest] = full.split(' ');
    const name = rest.join(' ') || first;
    return {
      make: 'other', makeName: first, model: slugify(name), modelName: name, series: null, trim: null, known: false,
    };
  }
  if (!modelHit?.pattern.model) {
    const name = stripMake(modelText || full, make) || 'Бусад';
    return {
      make: make.slug, makeName: make.name, model: slugify(name), modelName: name, series: null, trim: null, known: false,
    };
  }
  const m = modelHit.pattern.model;
  const rest = src.slice(modelHit.end);
  const series = readSeries(rest, m, true) ?? readSeries(` ${rest} ${src.slice(0, modelHit.start)}`, m, false);
  return {
    make: make.slug,
    makeName: make.name,
    model: m.slug,
    modelName: m.name,
    series,
    trim: readTrim(modelText || full, make, m, series, badgeOf(modelHit.pattern)),
    known: true,
  };
}

function stripMake(text: string, make: Make): string {
  let out = text;
  for (const alias of [...make.aliases].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`(^|[\\s-])${escape(alias)}(?=$|[\\s-])`, 'gi'), ' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Mercedes E200, BMW 320i: загвар нь "E-Class" ч хүн "E200" гэж хэлдэг. */
function badgeOf(p: Pattern): string {
  const badge = /^[a-z]*\d{2,3}[a-z]{0,2}$/i.test(p.alias);
  if (!badge || !p.model || looseText(p.model.name) === p.key) return '';
  return p.make.slug === 'mercedes-benz' ? p.alias.toUpperCase() : p.make.slug === 'bmw' ? p.alias : '';
}

/** Үлдсэн хэсэг нь хувилбар: "Prius 41 G Touring" → "G Touring". */
function readTrim(text: string, make: Make, model: Model, series: string | null, badge: string): string | null {
  const aliases = [...make.aliases, ...model.aliases].sort((a, b) => b.length - a.length);
  let out = ` ${text} `;
  for (const a of aliases) {
    out = out.replace(new RegExp(`(?<![\\p{L}])${escape(a)}(?![\\p{L}])`, 'giu'), ' ');
  }
  out = out.replace(/pruis|priuse/gi, ' ').replace(/α/g, ' ');
  if (series) {
    const s = model.series.find((x) => x.value === series);
    for (const a of [...(s?.aliases ?? [])].sort((x, y) => y.length - x.length)) {
      out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(a)}(?![\\p{L}\\p{N}])`, 'giu'), ' ');
    }
  }
  out = `${badge} ${out}`
    .replace(/[·|,]+/g, ' ')
    .replace(/\bser(?:ies)?\s?(\d)\b/gi, 'Ser $1')
    .replace(/winter\s*package/gi, 'Winter Package')
    .replace(/full\s*option/gi, 'Full Option')
    .replace(/\s+/g, ' ')
    .trim();
  return out ? out.slice(0, 60) : null;
}

export function carTitle(c: { makeName: string; modelName?: string | null; series?: string | null }): string {
  return [c.makeName, c.modelName, c.series].filter(Boolean).join(' ');
}
