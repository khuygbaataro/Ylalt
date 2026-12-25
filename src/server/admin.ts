import 'server-only';
import { and, count, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { notFound as pageNotFound } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/db';
import {
  boosts, dealers, importRuns, importSources, listings, orders, reports, session, uploads, user,
  type Boost, type BoostStatus, type Listing, type ListingStatus, type Order, type OrderStatus, type Role, type User,
} from '@/db/schema';
import { formatPhone, normalizePhone } from '@/domain/format';
import { looseText, slugify } from '@/domain/text';
import { listKeys } from './api/keys';
import { stopBoost } from './boost';
import { setupMessenger } from './messenger/facebook';
import { AppError, forbidden, notFound } from './errors';
import { audit, emitListing } from './events';
import { runImport } from './import';
import { getListing, moderate, write } from './listings/service';
import { isStaff, requireUser } from './session';
import { DEFAULTS, setSetting } from './settings';

/** Админы бүх уншилт, үйлдэл. Үйлдэл бүр эрхийг өөрөө дахин шалгаж, бүртгэл үлдээнэ. */

export const PER_PAGE = 30;

// ---------------------------------------------------------------------------
// Эрх
// ---------------------------------------------------------------------------

/** Эрхгүй хүнд админ хуудас байдгийг ч мэдэгдэхгүй. */
export async function staffPage(path: string): Promise<User> {
  const u = await requireUser(path);
  if (!isStaff(u)) pageNotFound();
  return u;
}

export async function adminPage(path: string): Promise<User> {
  const u = await requireUser(path);
  if (u.role !== 'admin') pageNotFound();
  return u;
}

const mustStaff = (a: User) => { if (!isStaff(a) || a.banned) throw forbidden(); };
const mustAdmin = (a: User) => { if (a.role !== 'admin' || a.banned) throw forbidden(); };

// ---------------------------------------------------------------------------
// Нууцлах
// ---------------------------------------------------------------------------

const SECRET_NAME = /TOKEN|SECRET|KEY|PASSWORD|DATABASE_URL|CLIENT_ID/;

/** Гадны алдаа, хүсэлтийн бичлэгт түлхүүр орсон байж болзошгүй тул харуулахын өмнө арилгана. */
export function redact(value: unknown): string {
  let text = typeof value === 'string' ? value : JSON.stringify(value, null, 1) ?? '';
  for (const [name, secret] of Object.entries(process.env)) {
    if (SECRET_NAME.test(name) && secret && secret.length >= 6) text = text.replaceAll(secret, '***');
  }
  return text
    .replace(/((?:access_token|appsecret_proof|client_secret|api_key|password)["']?\s*[=:]\s*["']?)[^&"'\s,}]+/gi, '$1***')
    .replace(/Bearer\s+[\w.~+/=-]+/g, 'Bearer ***')
    .replace(/(postgres(?:ql)?:\/\/)[^@\s]+@/gi, '$1***@');
}

// ---------------------------------------------------------------------------
// Жагсаалтын туслах
// ---------------------------------------------------------------------------

export type Paged<T> = { rows: T[]; total: number; page: number; pages: number };

export const pageOf = (raw: unknown): number => Math.min(10_000, Math.max(1, Math.trunc(Number(raw)) || 1));
const paged = <T,>(rows: T[], total: number, page: number): Paged<T> =>
  ({ rows, total, page, pages: Math.max(1, Math.ceil(total / PER_PAGE)) });
const offset = (page: number) => (page - 1) * PER_PAGE;
const like = (q: string) => `%${q.replace(/[%_\\]/g, '')}%`;

// ---------------------------------------------------------------------------
// Хянах
// ---------------------------------------------------------------------------

export type Similar = Pick<Listing, 'id' | 'makeName' | 'modelName' | 'series' | 'year' | 'price' | 'status'> & { why: ('photo' | 'phone')[] };
export type ReviewItem = { listing: Listing; ownerBanned: boolean; similar: Similar[] };

export async function pendingListings(actor: User, page = 1): Promise<Paged<ReviewItem>> {
  mustStaff(actor);
  const where = eq(listings.status, 'pending');
  const [[{ n }], rows] = await Promise.all([
    db.select({ n: count() }).from(listings).where(where),
    db.select({ listing: listings, ownerBanned: user.banned }).from(listings)
      .leftJoin(user, eq(user.id, listings.userId))
      .where(where).orderBy(listings.updatedAt, listings.id).limit(PER_PAGE).offset(offset(page)),
  ]);
  const items = await Promise.all(rows.map(async (r) => ({ listing: r.listing, ownerBanned: !!r.ownerBanned, similar: await similarTo(r.listing) })));
  return paged(items, n, page);
}

const SIMILAR = {
  id: listings.id, makeName: listings.makeName, modelName: listings.modelName, series: listings.series,
  year: listings.year, price: listings.price, status: listings.status,
};

/** Ижил утас эсвэл бараг ижил зурагтай бусад зар: луйвар, давхардлыг нүдээр тулгана. */
async function similarTo(l: Listing): Promise<Similar[]> {
  const others = and(ne(listings.id, l.id), ne(listings.status, 'draft'));
  const found = new Map<number, Similar>();
  const add = (rows: Omit<Similar, 'why'>[], why: 'photo' | 'phone') => {
    for (const row of rows) {
      const known = found.get(row.id) ?? { ...row, why: [] };
      if (!known.why.includes(why)) known.why.push(why);
      found.set(row.id, known);
    }
  };
  if (l.phone) add(await db.select(SIMILAR).from(listings).where(and(others, eq(listings.phone, l.phone))).limit(5), 'phone');
  const keys = l.photos.map((p) => p.src);
  if (keys.length) {
    const mine = await db.select({ hash: uploads.hash }).from(uploads).where(inArray(uploads.key, keys));
    const hashes = mine.map((m) => m.hash).filter((h): h is string => !!h && /^[0-9a-f]{16}$/.test(h));
    if (hashes.length) {
      const near = or(...hashes.map((h) => sql`bit_count(('x' || ${uploads.hash})::bit(64) # ('x' || ${h})::bit(64)) < 5`));
      add(await db.selectDistinct(SIMILAR).from(uploads).innerJoin(listings, eq(listings.id, uploads.listingId))
        .where(and(others, sql`${uploads.hash} is not null`, near)).limit(5), 'photo');
    }
  }
  return [...found.values()];
}

/** Зөвшөөрөх, татгалзах (идэвхтэй зарыг буулгах мөн адил). Гомдол нь шийдэгдсэнд тооцогдоно. */
export async function decide(actor: User, id: number, decision: { approve: true } | { approve: false; reason: string }): Promise<void> {
  mustStaff(actor);
  const l = await getListing(id);
  if (!l) throw notFound();
  // Зарагдсан, хугацаа дууссан зарын хуудас нээгддэг тул түүнийг ч буулгаж болно.
  const allowed: ListingStatus[] = decision.approve ? ['pending', 'rejected'] : ['pending', 'active', 'sold', 'expired'];
  if (!allowed.includes(l.status)) throw new AppError('Зарын төлөв өөрчлөгдсөн байна. Хуудсаа дахин ачаална уу.', 409);
  if (decision.approve && l.userId) {
    const [owner] = await db.select({ banned: user.banned }).from(user).where(eq(user.id, l.userId));
    if (owner?.banned) throw new AppError('Зарын эзэн хориглогдсон байна. Эхлээд хоригийг нь цуцална уу.', 409);
  }
  await moderate(actor, id, decision); // audit, мэдэгдэл тэнд
  await db.update(reports).set({ resolvedAt: new Date() }).where(and(eq(reports.listingId, id), isNull(reports.resolvedAt)));
}

export type ReportGroup = {
  listing: Pick<Listing, 'id' | 'makeName' | 'modelName' | 'series' | 'year' | 'price' | 'status' | 'photos'>;
  items: { id: number; reason: (typeof reports.$inferSelect)['reason']; note: string; createdAt: Date }[];
};

export async function openReports(actor: User): Promise<ReportGroup[]> {
  mustStaff(actor);
  const rows = await db
    .select({ report: reports, listing: { ...SIMILAR, photos: listings.photos } })
    .from(reports).innerJoin(listings, eq(listings.id, reports.listingId))
    .where(isNull(reports.resolvedAt)).orderBy(reports.createdAt).limit(200);
  const groups = new Map<number, ReportGroup>();
  for (const { report: r, listing } of rows) {
    const g = groups.get(listing.id) ?? { listing, items: [] };
    g.items.push({ id: r.id, reason: r.reason, note: r.note, createdAt: r.createdAt });
    groups.set(listing.id, g);
  }
  return [...groups.values()].slice(0, PER_PAGE);
}

export async function resolveReports(actor: User, listingId: number): Promise<void> {
  mustStaff(actor);
  await db.update(reports).set({ resolvedAt: new Date() }).where(and(eq(reports.listingId, listingId), isNull(reports.resolvedAt)));
  await audit(actor.id, 'report.resolve', `listing:${listingId}`);
}

// ---------------------------------------------------------------------------
// Зарууд
// ---------------------------------------------------------------------------

export async function findListings(actor: User, f: { q?: string; status?: ListingStatus; page?: number }): Promise<Paged<Listing>> {
  mustStaff(actor);
  const q = (f.q ?? '').trim().slice(0, 100);
  const page = f.page ?? 1;
  const where = and(f.status ? eq(listings.status, f.status) : undefined, q ? matching(q) : undefined);
  const [[{ n }], rows] = await Promise.all([
    db.select({ n: count() }).from(listings).where(where),
    db.select().from(listings).where(where).orderBy(desc(listings.updatedAt), desc(listings.id)).limit(PER_PAGE).offset(offset(page)),
  ]);
  return paged(rows, n, page);
}

/** 8 оронтой бол утас, бусад тоо бол зарын дугаар, үгүй бол нэр. */
function matching(q: string): SQL | undefined {
  const digits = q.replace(/[№#\s-]/g, '');
  if (/^\+?\d+$/.test(digits)) {
    const phone = normalizePhone(digits);
    if (phone) return eq(listings.phone, phone);
    const id = Number(digits);
    return Number.isSafeInteger(id) ? eq(listings.id, id) : sql`false`;
  }
  const words = looseText(q).split(' ').filter(Boolean).slice(0, 6);
  return or(
    ilike(listings.contactName, like(q)),
    words.length ? and(...words.map((w) => ilike(listings.searchText, like(w)))) : undefined,
  );
}

// ---------------------------------------------------------------------------
// Төлбөр: өөрчлөлт нь src/server/orders-д
// ---------------------------------------------------------------------------

export type OrderRow = { order: Order; buyer: string | null; make: string | null; model: string | null; series: string | null; year: number | null };

export async function findOrders(actor: User, f: { q?: string; status?: OrderStatus; page?: number }): Promise<Paged<OrderRow>> {
  mustAdmin(actor);
  const q = (f.q ?? '').trim().toUpperCase().slice(0, 20);
  const page = f.page ?? 1;
  const where = and(f.status ? eq(orders.status, f.status) : undefined, q ? ilike(orders.code, like(q)) : undefined);
  const [[{ n }], rows] = await Promise.all([
    db.select({ n: count() }).from(orders).where(where),
    db.select({ order: orders, buyer: user.name, make: listings.makeName, model: listings.modelName, series: listings.series, year: listings.year })
      .from(orders).leftJoin(user, eq(user.id, orders.userId)).leftJoin(listings, eq(listings.id, orders.listingId))
      .where(where).orderBy(desc(orders.createdAt), desc(orders.id)).limit(PER_PAGE).offset(offset(page)),
  ]);
  return paged(rows, n, page);
}

// ---------------------------------------------------------------------------
// Facebook: өөрчлөлт нь src/server/boost-д
// ---------------------------------------------------------------------------

export type BoostRow = { boost: Boost; make: string | null; model: string | null; series: string | null; year: number | null };

export async function findBoosts(actor: User, f: { status?: BoostStatus; page?: number }): Promise<Paged<BoostRow>> {
  mustStaff(actor);
  const page = f.page ?? 1;
  const where = f.status ? eq(boosts.status, f.status) : undefined;
  const [[{ n }], rows] = await Promise.all([
    db.select({ n: count() }).from(boosts).where(where),
    db.select({ boost: boosts, make: listings.makeName, model: listings.modelName, series: listings.series, year: listings.year })
      .from(boosts).leftJoin(listings, eq(listings.id, boosts.listingId))
      .where(where).orderBy(desc(boosts.id)).limit(PER_PAGE).offset(offset(page)),
  ]);
  return paged(rows, n, page);
}

/** Хориглосон хүний зарын Facebook түгээлтийг зогсооно. Зогсоож чадаагүйн тоог буцаана. */
async function stopBoostsOf(listingIds: number[], by: string): Promise<number> {
  if (!listingIds.length) return 0;
  const open = await db.select({ id: boosts.id }).from(boosts)
    .where(and(inArray(boosts.listingId, listingIds), inArray(boosts.status, ['queued', 'dry_run', 'active'])));
  let unstopped = 0;
  for (const b of open) {
    try {
      await stopBoost(b.id, 'Зарагчийг хориглосон', by);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      unstopped++;
    }
  }
  return unstopped;
}

// ---------------------------------------------------------------------------
// Импорт
// ---------------------------------------------------------------------------

export async function importOverview(actor: User) {
  mustStaff(actor);
  const sources = await db.select().from(importSources).orderBy(importSources.id);
  return Promise.all(sources.map(async (source) => ({
    source,
    runs: await db.select().from(importRuns).where(eq(importRuns.sourceId, source.id)).orderBy(desc(importRuns.startedAt), desc(importRuns.id)).limit(5),
  })));
}

export const dealerOptions = () => db.select({ id: dealers.id, name: dealers.name }).from(dealers).orderBy(dealers.name);

async function sourceOf(id: number) {
  const [source] = await db.select().from(importSources).where(eq(importSources.id, id));
  if (!source) throw notFound('Эх сурвалж');
  return source;
}

export async function runNow(actor: User, sourceId: number) {
  mustStaff(actor);
  const source = await sourceOf(sourceId);
  // Хоёр зэрэг татвал ижил машиныг хоёр нэмэх гэж унана.
  const [busy] = await db.select({ id: importRuns.id }).from(importRuns).where(and(
    eq(importRuns.sourceId, sourceId), eq(importRuns.status, 'running'), sql`${importRuns.startedAt} > now() - interval '10 minutes'`,
  )).limit(1);
  if (busy) throw new AppError('Энэ эх сурвалжаас яг одоо татаж байна. Хэдэн минутын дараа үзнэ үү.', 409);
  const run = await runImport(source);
  await audit(actor.id, 'import.run', `import:${sourceId}`, { status: run.status, created: run.created, updated: run.updated });
  if (run.status === 'failed') throw new AppError(`Татаж чадсангүй: ${redact(run.error ?? '').slice(0, 200)}`, 502);
  return run;
}

export async function setImportEnabled(actor: User, sourceId: number, enabled: boolean): Promise<void> {
  mustStaff(actor);
  await sourceOf(sourceId);
  await db.update(importSources).set({ enabled }).where(eq(importSources.id, sourceId));
  await audit(actor.id, enabled ? 'import.enable' : 'import.disable', `import:${sourceId}`);
}

const feedSchema = z.object({
  name: z.string().trim().min(2, 'Нэрээ бичнэ үү').max(60, '60 тэмдэгтээс богино бичнэ үү'),
  url: z.string().trim().max(500, 'Хаяг хэт урт байна').refine((v) => {
    const u = URL.canParse(v) ? new URL(v) : null;
    return !!u && u.protocol === 'https:' && !u.username && !u.password;
  }, 'https://-ээр эхэлсэн хаяг оруулна уу'),
  dealerId: z.int32().positive().nullable(),
  everyMinutes: z.number('Тоо оруулна уу').int('Бүхэл тоо оруулна уу').min(5, '5-аас багагүй минут').max(1440, '1440-өөс ихгүй минут'),
});

export async function addFeed(actor: User, input: unknown): Promise<number> {
  mustStaff(actor);
  const values = parse(feedSchema, input);
  if (values.dealerId) await dealerOf(values.dealerId);
  const base = slugify(values.name) || 'feed';
  const [row] = await db.insert(importSources)
    .values({ ...values, kind: 'feed', slug: `${base.slice(0, 40)}-${Date.now().toString(36)}` })
    .returning({ id: importSources.id });
  await audit(actor.id, 'import.add', `import:${row.id}`, { name: values.name });
  return row.id;
}

// ---------------------------------------------------------------------------
// Хүмүүс, дилерүүд
// ---------------------------------------------------------------------------

export type Person = User & { listings: number };

export async function findUsers(actor: User, f: { q?: string; page?: number }): Promise<Paged<Person>> {
  mustAdmin(actor);
  const q = (f.q ?? '').trim().slice(0, 100);
  const page = f.page ?? 1;
  const phone = normalizePhone(q);
  const where = q ? (phone ? eq(user.phone, phone) : or(ilike(user.name, like(q)), ilike(user.email, like(q)))) : undefined;
  const [[{ n }], rows] = await Promise.all([
    db.select({ n: count() }).from(user).where(where),
    db.select().from(user).where(where).orderBy(desc(user.createdAt), user.id).limit(PER_PAGE).offset(offset(page)),
  ]);
  const counts = rows.length
    ? await db.select({ userId: listings.userId, n: count() }).from(listings)
        .where(inArray(listings.userId, rows.map((r) => r.id))).groupBy(listings.userId)
    : [];
  const byUser = new Map(counts.map((c) => [c.userId, c.n]));
  return paged(rows.map((r) => ({ ...r, listings: byUser.get(r.id) ?? 0 })), n, page);
}

async function personOf(id: string): Promise<User> {
  const [row] = await db.select().from(user).where(eq(user.id, id));
  if (!row) throw notFound('Хэрэглэгч');
  return row;
}

async function dealerOf(id: number) {
  const [row] = await db.select().from(dealers).where(eq(dealers.id, id));
  if (!row) throw notFound('Авто худалдаа');
  return row;
}

/** Хориглоход нэвтрэлт нь шууд тасарч, харагдаж буй зарууд нь дахин шалгуулахаар буцна. */
export async function setBanned(actor: User, userId: string, banned: boolean): Promise<{ hidden: number; unstopped: number }> {
  mustAdmin(actor);
  if (actor.id === userId) throw new AppError('Өөрийгөө хориглох боломжгүй.', 409);
  await personOf(userId);
  await db.update(user).set({ banned }).where(eq(user.id, userId));
  const ids: number[] = [];
  let hidden = 0;
  if (banned) {
    await db.delete(session).where(eq(session.userId, userId));
    const mine = await db.select().from(listings).where(eq(listings.userId, userId));
    for (const l of mine) {
      ids.push(l.id);
      if (l.status !== 'active') continue;
      await write(l, { status: 'pending' });
      await emitListing('listing.removed', l.id);
      hidden++;
    }
  }
  const unstopped = await stopBoostsOf(ids, actor.id);
  await audit(actor.id, banned ? 'user.ban' : 'user.unban', `user:${userId}`, { hidden });
  return { hidden, unstopped };
}

export async function setRole(actor: User, userId: string, role: Role): Promise<void> {
  mustAdmin(actor);
  if (actor.id === userId) throw new AppError('Өөрийн эрхийг өөрчлөх боломжгүй.', 409);
  const before = await personOf(userId);
  await db.update(user).set({ role }).where(eq(user.id, userId));
  await audit(actor.id, 'user.role', `user:${userId}`, { from: before.role, to: role });
}

export async function setDealer(actor: User, userId: string, dealerId: number | null): Promise<void> {
  mustAdmin(actor);
  await personOf(userId);
  if (dealerId) await dealerOf(dealerId);
  await db.update(user).set({ dealerId }).where(eq(user.id, userId));
  await audit(actor.id, 'user.dealer', `user:${userId}`, { dealerId });
}

export async function setPhoneVerified(actor: User, userId: string, verified: boolean): Promise<void> {
  mustAdmin(actor);
  const u = await personOf(userId);
  if (verified && !u.phone) throw new AppError('Энэ хүн утасны дугаараа оруулаагүй байна.', 409);
  await db.update(user).set({ phoneVerifiedAt: verified ? new Date() : null }).where(eq(user.id, userId));
  await audit(actor.id, verified ? 'user.phone.verify' : 'user.phone.unverify', `user:${userId}`);
}

export const allDealers = (actor: User) => {
  mustAdmin(actor);
  return db.select().from(dealers).orderBy(dealers.name);
};

export async function setDealerVerified(actor: User, dealerId: number, verified: boolean): Promise<void> {
  mustAdmin(actor);
  await dealerOf(dealerId);
  await db.update(dealers).set({ verified }).where(eq(dealers.id, dealerId));
  await audit(actor.id, verified ? 'dealer.verify' : 'dealer.unverify', `dealer:${dealerId}`);
}

export const phoneText = (phone: string | null) => (phone ? formatPhone(phone) : 'Дугаар алга');

export async function apiKeyList(actor: User) {
  mustAdmin(actor);
  const keys = await listKeys();
  if (!keys.length) return [];
  const owners = await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, keys.map((k) => k.userId)));
  const names = new Map(owners.map((o) => [o.id, o.name]));
  return keys.map((k) => ({ ...k, owner: names.get(k.userId) ?? 'Нэргүй' }));
}

/** Page-ийн чатад байнгын цэс тавина. Амжилтгүй бол Facebook-ийн алхмын тайлбарыг алдаа болгоно. */
export async function setupChatMenu(actor: User): Promise<string> {
  mustAdmin(actor);
  const { ok, message } = await setupMessenger();
  await audit(actor.id, 'messenger.setup', 'messenger', { ok });
  if (!ok) throw new AppError(message, 502);
  return message;
}

// ---------------------------------------------------------------------------
// Тохиргоо
// ---------------------------------------------------------------------------

/** zod-ын бүх замыг "plan.0.price" хэлбэрээр талбарт нь буулгана. */
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.join('.') || 'form'] ??= i.message;
  throw new AppError(Object.values(fields)[0], 422, fields);
}

const whole = (min: number, max: number, message: string) =>
  z.number(message).int(message).min(min, message).max(max, message);

const planSchema = z.object({
  id: z.string().min(1).max(20),
  name: z.string().trim().min(1, 'Нэрээ бичнэ үү').max(30, '30 тэмдэгтээс богино бичнэ үү'),
  days: whole(1, 60, 'Хоног 1-ээс 60 хүртэл байна'),
  price: whole(1_000, 10_000_000, 'Үнэ 1,000-аас 10 сая ₮ хүртэл байна'),
  adBudget: whole(0, 10_000_000, 'Зарын төсөв 0-ээс 10 сая ₮ хүртэл байна'),
}).refine((p) => p.adBudget < p.price, { path: ['adBudget'], message: 'Зарын төсөв багцын үнээс бага байна' });

const SCHEMAS = {
  vipPlans: z.array(planSchema).min(1, 'Дор хаяж нэг багц хэрэгтэй').max(6)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, 'Багцын дугаар давхардсан байна'),
  boost: z.object({
    enabled: z.boolean(),
    monthlyCap: whole(0, 100_000_000, 'Сарын хязгаар 0-ээс 100 сая ₮ хүртэл байна'),
    usdRate: whole(2_000, 10_000, 'Ханш 2,000-аас 10,000 хүртэл байна'),
  }),
  listing: z.object({
    days: whole(1, 365, 'Хугацаа 1-ээс 365 хоног хүртэл байна'),
    freePerDay: whole(1, 100, 'Өдрийн тоо 1-ээс 100 хүртэл байна'),
  }),
};

export async function saveSetting(actor: User, key: keyof typeof DEFAULTS, value: unknown): Promise<void> {
  mustAdmin(actor);
  const clean = parse(SCHEMAS[key] as z.ZodType<(typeof DEFAULTS)[typeof key]>, value);
  await setSetting(key, clean);
  await audit(actor.id, 'settings.save', `settings:${key}`, { value: clean });
}
