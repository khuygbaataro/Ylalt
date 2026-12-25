import 'server-only';
import {
  and, asc, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL,
} from 'drizzle-orm';
import { db } from '@/db';
import { dealers, listings } from '@/db/schema';
import { BODY_GROUPS, type Body } from '@/domain/options';
import { activeChips, sameKind, splitCarKey, type Filters } from '@/domain/filters';
import { isDistrict } from '@/domain/places';
import { looseText } from '@/domain/text';
import { isId, type Card } from '@/lib/listing';
import { toCard } from './card';

export const PAGE_SIZE = 24;

/** Шүүлтүүрийг SQL нөхцөл болгоно. Хайлт, тоолуур, API, AI бүгд үүнийг ашиглана. */
export function listingWhere(f: Partial<Filters>): SQL | undefined {
  const all: (SQL | undefined)[] = [eq(listings.status, 'active')];
  const any = <T,>(list: readonly T[] | undefined, make: (list: T[]) => SQL | undefined) => {
    if (list?.length) all.push(make([...list]));
  };

  any(f.cars, (keys) =>
    or(...keys.map((key) => {
      const { make, model, series } = splitCarKey(key);
      return and(
        eq(listings.make, make),
        model ? eq(listings.model, model) : undefined,
        series ? eq(listings.seriesKey, series) : undefined,
      );
    })));
  any(f.body, (groups) => {
    const bodies = new Set<Body>(BODY_GROUPS.filter((g) => groups.includes(g.value)).flatMap((g) => g.bodies));
    return inArray(listings.body, [...bodies]);
  });
  any(f.fuel, (v) => inArray(listings.fuel, v));
  any(f.gearbox, (v) => inArray(listings.gearbox, v));
  any(f.drive, (v) => inArray(listings.drive, v));
  any(f.steering, (v) => inArray(listings.steering, v));
  // Сувдан цагааныг ч хүн "цагаан" гэж хайдаг.
  any(f.color, (v) => inArray(listings.color, v.includes('white') ? [...v, 'pearl'] : v));
  any(f.plate, (v) => inArray(listings.plate, v));
  any(f.plateRegion, (v) => inArray(listings.plateRegion, v));
  any(f.leasing, (v) =>
    or(...v.map((x) =>
      x === 'any' ? sql`cardinality(${listings.leasing}) > 0`
        : x === 'none' ? sql`cardinality(${listings.leasing}) = 0`
          : sql`${x} = any(${listings.leasing})`)));
  for (const x of f.features ?? []) all.push(sql`${x} = any(${listings.features})`);
  any(f.place, (v) => or(...v.map((p) => (isDistrict(p) ? eq(listings.district, p) : eq(listings.aimag, p)))));

  if (f.priceMin || f.priceMax) all.push(gt(listings.price, 0));
  const range = (col: Parameters<typeof gte>[0], lo?: number | null, hi?: number | null) => {
    if (lo) all.push(gte(col, lo));
    if (hi) all.push(lte(col, hi));
  };
  range(listings.price, f.priceMin, f.priceMax);
  range(listings.year, f.yearMin, f.yearMax);
  range(listings.importYear, f.importMin, f.importMax);
  range(listings.mileage, f.mileageMin, f.mileageMax);
  range(listings.engineCc, f.engineMin, f.engineMax);
  range(listings.seats, f.seatsMin, null);

  if (f.seller === 'dealer') all.push(isNotNull(listings.dealerId));
  if (f.seller === 'private') all.push(isNull(listings.dealerId));
  if (f.dealer) {
    all.push(inArray(listings.dealerId, db.select({ id: dealers.id }).from(dealers).where(eq(dealers.slug, f.dealer))));
  }
  if (f.goodDeal) all.push(eq(listings.rating, 'low'));
  if (f.barter) all.push(eq(listings.barter, true));
  for (const word of looseText(f.q ?? '').split(' ').filter((w) => w.length > 1).slice(0, 8)) {
    all.push(ilike(listings.searchText, `%${word.replace(/[%_\\]/g, '')}%`));
  }
  return and(...all);
}

export function orderOf(sort: Filters['sort']): SQL[] {
  const newest = [sql`${listings.publishedAt} desc nulls last`, desc(listings.id)];
  switch (sort) {
    case 'new': return newest;
    case 'price_asc': return [sql`(${listings.price} = 0)`, asc(listings.price), ...newest];
    case 'price_desc': return [desc(listings.price), ...newest];
    case 'year_desc': return [desc(listings.year), sql`${listings.mileage} asc nulls last`, ...newest];
    case 'mileage_asc': return [sql`${listings.mileage} asc nulls last`, ...newest];
    case 'deal':
      return [sql`(${listings.rating} is not distinct from 'too_low')`, sql`${listings.diffPercent} asc nulls last`, ...newest];
    // Зураггүй зарыг доор нь. VIP энд нөлөөлөхгүй: VIP тусдаа, шошготой байрладаг.
    default: return [sql`(jsonb_array_length(${listings.photos}) = 0)`, ...newest];
  }
}

const withDealer = { name: dealers.name, slug: dealers.slug, loan: dealers.loan };

export async function findCards(
  where: SQL | undefined, order: SQL[], limit: number, offset = 0,
): Promise<Card[]> {
  const rows = await db
    .select({ listing: listings, dealer: withDealer })
    .from(listings)
    .leftJoin(dealers, eq(dealers.id, listings.dealerId))
    .where(where)
    .orderBy(...order)
    .limit(limit)
    .offset(offset);
  return rows.map((r) => toCard(r.listing, r.dealer));
}

export async function countListings(f: Partial<Filters>): Promise<number> {
  const [row] = await db.select({ n: count() }).from(listings).where(listingWhere(f));
  return row.n;
}

/** VIP байр: цаг тутам ээлжилнэ, бүгдэд ижил боломж. */
export function vipCards(f: Partial<Filters>, limit: number): Promise<Card[]> {
  const turn = Math.floor(Date.now() / 3_600_000);
  return findCards(
    and(listingWhere(f), gt(listings.vipUntil, new Date())),
    [sql`md5(${listings.id}::text || ${String(turn)})`],
    limit,
  );
}

export type SearchResult = {
  total: number;
  pages: number;
  cards: Card[];
  vip: Card[];
  /** Юм олдоогүй үед: аль сонголтыг хасвал хэдэн зар гарах вэ. */
  relax: { label: string; filters: Filters; count: number }[];
  /** Хайсан загвар нь алга үед: ижил төрлийн машин. */
  alike: { kind: string; filters: Filters; count: number } | null;
};

export async function searchListings(f: Filters, size = PAGE_SIZE): Promise<SearchResult> {
  const where = listingWhere(f);
  const [total, rows, vip] = await Promise.all([
    countListings(f),
    findCards(where, orderOf(f.sort), size, (f.page - 1) * size),
    f.page === 1 ? vipCards(f, 3) : [],
  ]);
  const shown = new Set(vip.map((c) => c.id));
  return {
    total,
    pages: Math.max(1, Math.ceil(total / size)),
    cards: rows.filter((c) => !shown.has(c.id)),
    vip,
    relax: total === 0 ? await relax(f) : [],
    alike: total === 0 ? await alike(f) : null,
  };
}

async function alike(f: Filters): Promise<SearchResult['alike']> {
  const same = sameKind(f);
  const n = same ? await countListings(same.filters) : 0;
  return same && n ? { kind: same.kind, filters: same.filters, count: n } : null;
}

/** Яг `size` зар, VIP нь байрандаа `vip` тэмдэгтэй. API-аар бүх хуудсыг татахад нэг ч зар алдагдахгүй. */
export const listingPage = (f: Filters, size: number): Promise<Card[]> =>
  findCards(listingWhere(f), orderOf(f.sort), size, (f.page - 1) * size);

async function relax(f: Filters): Promise<SearchResult['relax']> {
  const options = await Promise.all(
    activeChips(f).slice(0, 10).map(async (chip) => ({
      label: chip.label, filters: chip.without, count: await countListings(chip.without),
    })),
  );
  return options.filter((o) => o.count > 0).sort((a, b) => b.count - a.count).slice(0, 4);
}

export type SeriesFacet = { key: string; name: string; count: number };
export type ModelFacet = { key: string; name: string; count: number; series: SeriesFacet[] };
export type MakeFacet = { key: string; name: string; count: number; models: ModelFacet[] };

/** Марк → загвар → цуврал, зарын тоотой нь. Маркийн сонголтоос бусад шүүлтүүрийг тооцно. */
export async function carFacets(f: Partial<Filters> = {}): Promise<MakeFacet[]> {
  const rows = await db
    .select({
      make: listings.make, makeName: listings.makeName, model: listings.model, modelName: listings.modelName,
      series: listings.series, seriesKey: listings.seriesKey, n: count(),
    })
    .from(listings)
    .where(listingWhere({ ...f, cars: [] }))
    .groupBy(
      listings.make, listings.makeName, listings.model, listings.modelName, listings.series, listings.seriesKey,
    );
  const makes = new Map<string, MakeFacet>();
  for (const r of rows) {
    const make = makes.get(r.make) ?? { key: r.make, name: r.makeName, count: 0, models: [] };
    makes.set(r.make, make);
    make.count += r.n;
    const key = `${r.make}.${r.model}`;
    let model = make.models.find((m) => m.key === key);
    if (!model) make.models.push((model = { key, name: r.modelName, count: 0, series: [] }));
    model.count += r.n;
    if (r.series && r.seriesKey) {
      const sKey = `${key}.${r.seriesKey}`;
      const s = model.series.find((x) => x.key === sKey);
      if (s) s.count += r.n;
      else model.series.push({ key: sKey, name: r.series, count: r.n });
    }
  }
  const byCount = (a: { count: number; name: string }, b: { count: number; name: string }) =>
    b.count - a.count || a.name.localeCompare(b.name);
  const out = [...makes.values()].sort(byCount);
  for (const make of out) {
    make.models.sort(byCount);
    for (const model of make.models) model.series.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  }
  return out;
}

/** Төрөл тус бүрийн зарын тоо: нүүр хуудсанд. */
export async function bodyCounts(): Promise<Record<string, number>> {
  const rows = await db
    .select({ body: listings.body, n: count() })
    .from(listings)
    .where(eq(listings.status, 'active'))
    .groupBy(listings.body);
  return Object.fromEntries(
    BODY_GROUPS.map((g) => [
      g.value, rows.filter((r) => (g.bodies as readonly string[]).includes(r.body ?? '')).reduce((s, r) => s + r.n, 0),
    ]),
  );
}

/** Дугаараар нь хэд хэдэн зар авна (хадгалсан, харьцуулах). Өгсөн дарааллаар буцаана. */
export async function cardsByIds(ids: readonly number[]): Promise<Card[]> {
  const list = [...new Set(ids)].filter(isId).slice(0, 100);
  if (!list.length) return [];
  const rows = await findCards(
    and(inArray(listings.id, list), inArray(listings.status, ['active', 'sold', 'expired'])), [desc(listings.id)], 100,
  );
  return rows.sort((a, b) => list.indexOf(a.id) - list.indexOf(b.id));
}
