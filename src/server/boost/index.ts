import 'server-only';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { site } from '@/config/site';
import { db } from '@/db';
import { boosts, listings, orders, type Boost, type BoostCall, type Listing, type Order, type User } from '@/db/schema';
import { formatPriceFull } from '@/domain/format';
import { connected, isLocal } from '../env';
import { AppError, forbidden, notFound } from '../errors';
import { audit, notify } from '../events';
import { listingTitle } from '../listings/card';
import { notifyStaff } from '../orders/staff';
import { getSetting } from '../settings';
import { today } from '../stats';
import { activateRequests, budgetOf, CREATE_STEPS, createRequest, dryRunCalls, ID_OF, stopRequest, type AdPlan } from './ad';
import { graph, GraphError, idempotencyKey } from './graph';

/**
 * VIP зарын Facebook түгээлт. 5 минут тутам syncBoosts() ажиллана:
 * queued → (campaign, ad set, creative, ad: бүгд PAUSED) → Facebook шалгана → ACTIVE → completed.
 * Алхам бүрийн дугаарыг шууд хадгалдаг тул дундаас нь унавал үргэлжлүүлнэ, давхар зар үүсгэхгүй.
 */

export type BoostMode = 'off' | 'dry_run' | 'live';

/** Мөнгө зарцуулах горим гурван нөхцөл зэрэг биелсэн үед л: эзэн зөвшөөрсөн, түлхүүртэй, нийтийн https хаягтай. */
export const boostMode = (): BoostMode => {
  const want = process.env.FB_BOOST_MODE?.trim();
  if (want === 'off') return 'off';
  return want === 'live' && connected.facebookAds() && site.url.startsWith('https://') && !isLocal ? 'live' : 'dry_run';
};

/** VIP-тэй хамт Facebook түгээлт зарж байгаа эсэх. Локал дээр туршилтын мөнгөөр бүх урсгалыг бүтнээр нь үзүүлнэ. */
export async function adsOpen(): Promise<boolean> {
  const mode = boostMode();
  return (mode === 'live' || (mode === 'dry_run' && isLocal)) && (await getSetting('boost')).enabled;
}

/**
 * Энэ сард Facebook-т зарцуулж болох үлдсэн дүн. Явуулж чадахгүй түгээлтийн мөнгийг хүнээс авч болохгүй:
 * төлөгдөөд дараалалд хүлээж байгаа бүх төсвийг хасна.
 */
export async function adRoom(): Promise<number> {
  if (!(await adsOpen())) return 0;
  const [{ planned }, { monthlyCap }] = await Promise.all([committed(new Date(), 'all'), getSetting('boost')]);
  return Math.max(0, monthlyCap - planned);
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const LEASE = 4 * MINUTE;
const WATCH_EVERY = 15 * MINUTE;
const NEW_PER_RUN = 2;
const MAX_ATTEMPTS = 8;

export const WHY = {
  sold: 'Машин зарагдсан', gone: 'Зар идэвхгүй болсон', checking: 'Зарыг дахин шалгаж байна', refunded: 'Захиалгын мөнгийг буцаасан',
  cap: 'Энэ сарын Facebook-ийн дээд дүн хүрсэн', rejected: 'Facebook зөвшөөрөөгүй',
} as const;
const STOP_FAILED = 'Facebook дээр зогсоож чадсангүй';

type Row = { boost: Boost; listing: Listing; order: Pick<Order, 'status'> | null };
type Run = { now: Date; usdRate: number; cap: number; live: boolean; accountOk: boolean };

/** Эрх, тохиргооны алдаа: бусад мөр дээр ч давтагдах тул энэ удаагийн ажиллалтыг зогсооно. */
class Halted extends Error {}

export async function syncBoosts(now = new Date()): Promise<{ started: number; checked: number }> {
  const out = { started: 0, checked: 0 };
  const mode = boostMode();
  if (mode === 'off') {
    await warnUnwatched();
    return out;
  }
  const { enabled, monthlyCap: cap, usdRate } = await getSetting('boost');
  const run: Run = { now, usdRate, cap, live: mode === 'live', accountOk: false };
  await sortWaiting();
  if (!run.live) await warnUnwatched();
  try {
    if (run.live) {
      await stopUnwanted();
      out.checked += await each(run, and(eq(boosts.status, 'active'), idle(now, WATCH_EVERY)), 30, checkRunning);
    }
    if (enabled) {
      if (run.live) out.checked += await each(run, and(eq(boosts.status, 'queued'), isNotNull(boosts.adId), onSale, idle(now, WATCH_EVERY)), 20, review);
      out.started = await each(run, and(eq(boosts.status, 'queued'), isNull(boosts.adId), onSale, idle(now, LEASE)), NEW_PER_RUN, start);
    }
    if (run.live) {
      // Facebook тоогоо хэдэн өдөр засдаг.
      await each(run, and(
        inArray(boosts.status, ['completed', 'paused']), isNotNull(boosts.adId), isNotNull(boosts.startsAt),
        gt(boosts.endsAt, new Date(now.getTime() - 3 * DAY)), idle(now, 180 * MINUTE),
      ), 10, async (b) => { await saveNumbers(b, run); return true; });
    }
  } catch (e) {
    if (!(e instanceof Halted)) throw e;
  }
  return out;
}

const idle = (now: Date, ms: number) => or(isNull(boosts.syncedAt), lt(boosts.syncedAt, new Date(now.getTime() - ms)));
const onSale = sql`exists (select 1 from ${listings} where ${listings.id} = ${boosts.listingId} and ${listings.status} = 'active')`;

/** Мөрийг авч "түрээслэнэ". Сүлжээ хүлээх хооронд transaction барихгүй ч хоёр процесс нэг мөрийг зэрэг авахгүй. */
async function claim(where: SQL | undefined, now: Date): Promise<Boost | null> {
  return db.transaction(async (tx) => {
    const [free] = await tx.select({ id: boosts.id }).from(boosts).where(where)
      // Эхэлснийг нь түрүүлж дуусгана, дараа нь дарааллаараа.
      .orderBy(sql`${boosts.campaignId} is null`, asc(boosts.id)).limit(1).for('update', { skipLocked: true });
    if (!free) return null;
    const [row] = await tx.update(boosts).set({ syncedAt: now }).where(eq(boosts.id, free.id)).returning();
    return row;
  });
}

/** false буцаавал тоолохгүй: энэ нь сарын дүнд багтаагүй ч араас нь жижиг төсөвтэй нь багтаж болно. */
async function each(run: Run, where: SQL | undefined, max: number, work: (b: Boost, run: Run) => Promise<boolean>): Promise<number> {
  let done = 0;
  for (let used = 0, tries = 0; used < max && tries < 50; tries++) {
    const b = await claim(where, run.now);
    if (!b) break;
    try {
      if (!(await work(b, run))) continue;
      done++;
    } catch (e) {
      await onError(b.id, e);
    }
    used++;
  }
  return done;
}

async function rowOf(id: number): Promise<Row | null> {
  const [row] = await db.select({ boost: boosts, listing: listings, order: { status: orders.status } }).from(boosts)
    .innerJoin(listings, eq(listings.id, boosts.listingId)).leftJoin(orders, eq(orders.id, boosts.orderId)).where(eq(boosts.id, id));
  return row ?? null;
}

async function save(id: number, values: Partial<typeof boosts.$inferInsert>, only?: Boost['status']): Promise<Boost | null> {
  const [row] = await db.update(boosts).set(values).where(and(eq(boosts.id, id), only && eq(boosts.status, only))).returning();
  return row ?? null;
}

/** Хүсэлтийг илгээж, хариутай нь бүртгэнэ. Token, гарын үсэг бүртгэлд орохгүй. */
async function send(id: number, req: BoostCall, key?: string): Promise<Record<string, unknown>> {
  const log = (response: unknown) => db.update(boosts)
    .set({ calls: sql`${boosts.calls} || ${JSON.stringify([{ ...req, response }])}::jsonb` }).where(eq(boosts.id, id));
  try {
    const res = await graph('POST', req.path, req.body as Record<string, unknown>, key);
    await log({ id: res.id, success: res.success });
    return res;
  } catch (e) {
    if (e instanceof GraphError) await log({ error: e.message, ...e.detail });
    throw e;
  }
}

// --- Эхлүүлэх ---------------------------------------------------------------

function planOf(b: Boost, listing: Listing, run: Run): AdPlan {
  const { cents, runDays } = budgetOf(b.budget, b.days, run.usdRate);
  return {
    boostId: b.id, listing, landingUrl: b.landingUrl, cents, runDays, endsAt: b.endsAt ?? new Date(run.now.getTime() + runDays * DAY),
    accountId: process.env.FB_AD_ACCOUNT_ID?.trim() || '{AD_ACCOUNT_ID}', pageId: process.env.FB_PAGE_ID?.trim() || '{PAGE_ID}',
  };
}

async function start(first: Boost, run: Run): Promise<boolean> {
  let b = first;
  const row = await rowOf(b.id);
  if (!row) return true;
  if (!b.campaignId && !(await fitsCap(b, run, 'made'))) return false;

  if (!run.live) {
    await save(b.id, { status: 'dry_run', calls: dryRunCalls(planOf(b, row.listing, run)), error: null }, 'queued');
    // Нийтийн сайт дээр төлсөн хүний зар бодитоор яваагүйг ажилтнууд мэдэх ёстой.
    if (!isLocal) await notifyStaff({ title: 'VIP зар Facebook-т бодитоор яваагүй', body: 'Туршилтын горимтой байна. Холбосны дараа админаас дахин эхлүүлнэ.', href: '/admin/facebook' }, 'boost-dry-run');
    return true;
  }
  await checkAccount(run);
  const { runDays } = planOf(b, row.listing, run);
  if (!b.adSetId && (!b.endsAt || b.endsAt.getTime() < run.now.getTime() + DAY)) {
    // Шалгалт дуустал хүрэх түр хугацаа. Хадгалдаг тул дахин оролдоход хүсэлт яг ижил байна.
    b = (await save(b.id, { endsAt: new Date(run.now.getTime() + (runDays + 3) * DAY) }))!;
  }
  const round = b.calls.filter((c) => c.step === 'retry').length;
  for (const step of CREATE_STEPS) {
    if (b[ID_OF[step]]) continue;
    const req = createRequest(step, planOf(b, row.listing, run), b);
    const res = await send(b.id, req, idempotencyKey(b.id, `${step}:${round}`, req.body));
    if (!res.id) throw new GraphError('retry', 'Facebook дугаар буцаасангүй');
    b = (await save(b.id, { [ID_OF[step]]: String(res.id), attempts: 0, error: null }))!;
    if (b.status !== 'queued') return true; // Энэ хооронд зогсоосон. Бүгд PAUSED тул мөнгө явахгүй.
  }
  return true;
}

async function checkAccount(run: Run): Promise<void> {
  if (run.accountOk) return;
  const id = (process.env.FB_AD_ACCOUNT_ID ?? '').trim().replace(/^act_/, '');
  const a = await graph('GET', `act_${id}`, { fields: 'account_status,currency,disable_reason' });
  if (Number(a.account_status) !== 1) throw new GraphError('admin', `Зарын данс идэвхгүй (төлөв ${a.account_status}, шалтгаан ${a.disable_reason ?? 'алга'})`);
  if (a.currency !== 'USD') throw new GraphError('admin', `Зарын данс доллараар биш (${a.currency}): төсөв буруу бодогдоно`);
  run.accountOk = true;
}

/** Facebook-ийн шалгалтыг харж, давсан бол асаана. */
async function review(b: Boost, run: Run): Promise<boolean> {
  const { status, issues } = await statusOf(b.adId!);
  if (status === 'PENDING_REVIEW' || status === 'IN_PROCESS') return true;
  if (status === 'DISAPPROVED') { await reject(b); return true; }
  if (issues) throw new GraphError('fatal', issues);
  if (!['PAUSED', 'ADSET_PAUSED', 'CAMPAIGN_PAUSED', 'PREAPPROVED', 'ACTIVE'].includes(status)) {
    await oddStatus(b, status);
    return true;
  }
  if (!(await fitsCap(b, run, 'none'))) return false;
  const row = await rowOf(b.id);
  if (!row || unwanted(row)) return true;

  const endsAt = new Date(run.now.getTime() + budgetOf(b.budget, b.days, run.usdRate).runDays * DAY);
  // startsAt-ыг асаахаас өмнө бичнэ: дундаас нь унавал "асаалттай байж магадгүй" гэдгийг мэднэ.
  if (!(await save(b.id, { startsAt: run.now, endsAt }, 'queued'))) return true;
  for (const req of activateRequests(b, endsAt)) await send(b.id, req);
  if (await save(b.id, { status: 'active', attempts: 0, error: null }, 'queued')) {
    await notify(row.listing.userId, { title: `${listingTitle(row.listing)} зар Facebook дээр явж эхэллээ`, href: `/vip/${b.listingId}` });
    return true;
  }
  const stopped = await rowOf(b.id); // Асааж байх зуур хүн зогсоосон.
  if (stopped) await halt(stopped.boost, 'paused', stopped.boost.error ?? '', run.now);
  return true;
}

async function statusOf(adId: string): Promise<{ status: string; issues: string }> {
  const r = await graph('GET', adId, { fields: 'effective_status,configured_status,issues_info' });
  const issues = Array.isArray(r.issues_info) ? (r.issues_info as { error_summary?: string; error_message?: string }[]) : [];
  return {
    status: String(r.effective_status ?? ''),
    issues: issues.map((i) => i.error_summary || i.error_message || 'Тодорхойгүй асуудал').join('. ').slice(0, 400),
  };
}

const oddStatus = (b: Boost, status: string) => notifyStaff({
  title: status === 'PENDING_BILLING_INFO' ? 'Facebook-ийн зарын дансны төлбөрийг шалгана уу' : `Boost №${b.id}: танихгүй төлөв ${status || 'хоосон'}`, href: '/admin/facebook',
}, `boost-status:${status}`);

/** Шалтгааны талбарыг тусад нь уншина: нэр нь буруу байвал төлөвийн дуудлага хамт унахгүй. */
async function reject(b: Boost): Promise<void> {
  const r = await graph('GET', b.adId!, { fields: 'ad_review_feedback' }).catch(() => null);
  const global = (r?.ad_review_feedback as { global?: Record<string, unknown> } | undefined)?.global ?? {};
  const reason = Object.values(global).map(String).join(' ').slice(0, 400);
  if (!(await halt(b, 'failed', reason ? `${WHY.rejected}: ${reason}` : WHY.rejected))) return;
  const row = await rowOf(b.id);
  await notify(row?.listing.userId ?? null, {
    title: 'Facebook зарыг тань зөвшөөрсөнгүй', href: `/vip/${b.listingId}`,
    body: `${reason ? `Шалтгаан: ${reason} ` : ''}Сайт дээрх VIP хэвээр. Зураг, мэдээллээ засаад бидэнд хэлбэл дахин илгээнэ.`,
  });
  await notifyStaff({ title: `Boost №${b.id}: Facebook татгалзсан`, body: reason, href: '/admin/facebook' });
}

// --- Явж буйг хянах, зогсоох -------------------------------------------------

function unwanted({ boost, listing, order }: Row): string | null {
  if (order?.status === 'refunded') return WHY.refunded;
  if (listing.status === 'sold') return WHY.sold;
  if (listing.status === 'pending') return WHY.checking;
  if (listing.status !== 'active') return WHY.gone;
  return boost.error?.startsWith(STOP_FAILED) ? 'Зогсоох хүсэлт' : null;
}

const joined = () => db.select({ boost: boosts, listing: listings, order: { status: orders.status } }).from(boosts)
  .innerJoin(listings, eq(listings.id, boosts.listingId)).leftJoin(orders, eq(orders.id, boosts.orderId));

/** Зарагдсан, буусан машинд мөнгө зарцуулахгүй: 15 минут хүлээхгүй, ажиллах бүрт. */
async function stopUnwanted(): Promise<void> {
  for (const row of await joined().where(eq(boosts.status, 'active')).limit(500)) {
    const why = unwanted(row);
    if (why) await halt(row.boost, 'paused', why);
  }
}

/** Дараалалд байгаа ч хэрэггүй болсныг буцаана. Дахин нийтэлсэн, шалгалтаас гарсан зарын төлсөн түгээлтийг үргэлжлүүлнэ. */
async function sortWaiting(): Promise<void> {
  for (const row of await joined().where(eq(boosts.status, 'queued')).limit(500)) {
    const why = unwanted(row);
    if (why && why !== WHY.checking) await halt(row.boost, 'paused', why);
  }
  const back = and(eq(boosts.status, 'paused'), inArray(boosts.error, [WHY.checking, WHY.gone, WHY.sold]), eq(listings.status, 'active'));
  for (const row of await joined().where(back).limit(500)) {
    const why = unwanted(row);
    await save(row.boost.id, why ? { error: why } : { status: 'queued', error: null, syncedAt: null }, 'paused');
  }
  const refused = and(eq(boosts.status, 'paused'), eq(boosts.error, WHY.checking), ne(listings.status, 'active'), ne(listings.status, 'pending'));
  for (const row of await joined().where(refused).limit(500)) await save(row.boost.id, { error: unwanted(row) }, 'paused');
}

async function warnUnwatched(): Promise<void> {
  const [one] = await db.select({ id: boosts.id }).from(boosts).where(eq(boosts.status, 'active')).limit(1);
  if (one) {
    await notifyStaff({
      title: 'Facebook дээр явж байгаа зарыг хянахгүй байна', body: 'Жинхэнэ горим унтарсан. Ads Manager дээр зогсоох эсвэл горимыг асаана уу.', href: '/admin/facebook',
    }, 'boost-unwatched');
  }
}

/** Төсвийг центээр хэдээр үүсгэсэн бэ. Ханш дараа нь өөрчлөгдсөн ч зарцуулалт төсвөөс давж харагдахгүй. */
function centsOf(b: Boost, run: Run): number {
  const made = b.calls.findLast((c) => c.step === 'adset' && (c.response as { id?: unknown } | undefined)?.id);
  return Number((made?.body as { lifetime_budget?: number } | undefined)?.lifetime_budget) || budgetOf(b.budget, b.days, run.usdRate).cents;
}

async function saveNumbers(b: Boost, run: Run): Promise<Boost> {
  const r = await graph('GET', `${b.adId}/insights`, { fields: 'reach,impressions,inline_link_clicks,spend,account_currency', date_preset: 'maximum' });
  const d = (Array.isArray(r.data) ? r.data[0] : undefined) as Record<string, unknown> | undefined;
  if (!d) return b; // Зар эхлээгүй үед хоосон ирнэ.
  const n = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
  return (await save(b.id, {
    reach: n(d.reach), impressions: n(d.impressions), clicks: n(d.inline_link_clicks),
    spend: n((Number(d.spend) || 0) * 100 / Math.max(1, centsOf(b, run)) * b.budget),
  })) ?? b;
}

async function checkRunning(first: Boost, run: Run): Promise<boolean> {
  const b = await saveNumbers(first, run);
  if (b.endsAt && b.endsAt <= run.now) {
    if (await save(b.id, { status: 'completed', error: null, attempts: 0 }, 'active')) await finished(b);
    return true;
  }
  if (b.spend >= b.budget) {
    if (await halt(b, 'completed', null, run.now)) await finished(b);
    return true;
  }
  const { status, issues } = await statusOf(b.adId!);
  if (status === 'DISAPPROVED') await reject(b);
  else if (issues) throw new GraphError('fatal', issues);
  else if (!['ACTIVE', 'PENDING_REVIEW', 'IN_PROCESS', 'PREAPPROVED'].includes(status)) await oddStatus(b, status);
  else if (b.attempts || b.error) await save(b.id, { attempts: 0, error: null }, 'active');
  return true;
}

async function finished(b: Boost): Promise<void> {
  const row = await rowOf(b.id);
  await notify(row?.listing.userId ?? null, { title: 'Facebook зарын хугацаа дууслаа', body: 'Хэдэн хүн орж ирснийг тайлангаас хараарай.', href: `/vip/${b.listingId}` });
}

/**
 * Зогсооно. Facebook дээр асаалттай байж болох зарыг эхлээд тэнд нь зогсоож, амжилттай бол л төлвийг солино.
 * Амжилтгүй бол active хэвээр: дараагийн ажиллалтад дахин оролдоно.
 */
async function halt(b: Boost, status: 'paused' | 'failed' | 'completed', why: string | null, now = new Date()): Promise<boolean> {
  const mayRun = !!b.adId && !!b.startsAt;
  if (mayRun) {
    try {
      if (boostMode() !== 'live') throw new GraphError('admin', 'жинхэнэ горим унтраалттай');
      await send(b.id, stopRequest(b.adId!));
    } catch (e) {
      if (!(e instanceof GraphError)) throw e;
      await save(b.id, { status: 'active', error: `${STOP_FAILED}: ${e.message}` });
      await notifyStaff({
        title: `Boost №${b.id}-г Facebook дээр зогсоож чадсангүй`, body: `${e.message}. Ads Manager дээр гараар зогсооно уу.`, href: '/admin/facebook',
      }, `boost-stop:${b.id}`);
      return false;
    }
  }
  await save(b.id, { status, error: why || null, ...(mayRun && { endsAt: now }) });
  return true;
}

async function onError(id: number, e: unknown): Promise<void> {
  if (!(e instanceof GraphError)) throw e;
  const [b] = await db.select().from(boosts).where(eq(boosts.id, id));
  if (!b) return;
  console.error('[boost]', id, e.kind, e.message, e.detail.code ?? '', e.detail.subcode ?? '');
  // Зогсоох хүсэлтийн тэмдэглэгээг дарж бичихгүй.
  const error = b.error?.startsWith(STOP_FAILED) ? b.error : e.message;
  if (e.kind === 'admin') {
    await save(id, { error });
    await notifyStaff({ title: 'Facebook зарын эрх, тохиргоог засах хэрэгтэй', body: e.message, href: '/admin/facebook' }, 'boost-admin');
    throw new Halted();
  }
  const attempts = b.attempts + 1;
  await save(id, { attempts, error });
  if (e.kind === 'retry' && attempts < MAX_ATTEMPTS) return;
  if (b.status === 'queued') {
    if (await halt(b, 'failed', e.message)) await notifyStaff({ title: `Boost №${id} явсангүй`, body: e.message, href: '/admin/facebook' });
  } else if (b.status === 'active') {
    await notifyStaff({ title: `Boost №${id}: асуудал гарлаа`, body: e.message, href: '/admin/facebook' }, `boost-active:${id}`);
  }
}

// --- Сарын дээд дүн ----------------------------------------------------------

const monthStart = (now: Date) => new Date(`${today(now).slice(0, 7)}-01T00:00:00+08:00`);

/**
 * Энэ сард амласан дүн: явж буй, үүсгэж эхэлсэн зарын бүтэн төсөв + дууссаных нь бодит зарцуулалт.
 * Туршилтын горимд туршилтын мөрүүдээ тоолно, жинхэнэ горимд тоолохгүй.
 */
async function committed(now: Date, queued: 'none' | 'made' | 'all'): Promise<{ planned: number; spent: number }> {
  const from = monthStart(now);
  const test = boostMode() === 'live' ? sql`false` : and(eq(boosts.status, 'dry_run'), gt(boosts.updatedAt, from));
  const waiting = queued === 'none' ? undefined : and(eq(boosts.status, 'queued'), queued === 'made' ? isNotNull(boosts.campaignId) : undefined);
  const whole = or(eq(boosts.status, 'active'), waiting, test);
  const ended = and(inArray(boosts.status, ['completed', 'paused', 'failed']), gt(boosts.endsAt, from), isNotNull(boosts.startsAt));
  const [row] = await db.select({
    planned: sql<string>`coalesce(sum(case when ${whole} then ${boosts.budget} when ${ended} then ${boosts.spend} else 0 end), 0)`,
    spent: sql<string>`coalesce(sum(case when ${boosts.status} = 'active' or ${ended} then ${boosts.spend} else 0 end), 0)`,
  }).from(boosts);
  return { planned: Number(row.planned), spent: Number(row.spent) };
}

export async function monthSpend(): Promise<{ planned: number; spent: number; cap: number }> {
  return { ...(await committed(new Date(), 'made')), cap: (await getSetting('boost')).monthlyCap };
}

async function fitsCap(b: Boost, run: Run, queued: 'none' | 'made'): Promise<boolean> {
  const { planned } = await committed(run.now, queued);
  if (planned + b.budget <= run.cap) return true;
  await save(b.id, { error: WHY.cap });
  await notifyStaff({
    title: 'Facebook-ийн сарын дээд дүн хүрлээ',
    body: `${formatPriceFull(run.cap)}-өөс ${formatPriceFull(planned)} нь захиалагдсан. Шинэ зар явахгүй, дараалалд хүлээнэ.`, href: '/admin/facebook',
  }, 'boost-cap');
  return false;
}

// --- Админ, тайлан -----------------------------------------------------------

export async function stopBoost(id: number, why: string, by: string | null): Promise<void> {
  const [b] = await db.select().from(boosts).where(eq(boosts.id, id));
  if (!b) throw notFound('Facebook зар');
  if (!['queued', 'dry_run', 'active'].includes(b.status)) return;
  const stopped = await halt(b, 'paused', why.trim().slice(0, 300) || 'Админ зогсоосон');
  await audit(by, 'boost.stop', `boost:${id}`, { why, stopped });
  if (!stopped) throw new AppError('Facebook дээр зогсоож чадсангүй. Дахин оролдсоор байна, яаралтай бол Ads Manager дээр зогсооно уу.', 502);
}

export async function retryBoost(admin: User, id: number): Promise<void> {
  if (admin.role !== 'admin') throw forbidden();
  const row = await rowOf(id);
  if (!row) throw notFound('Facebook зар');
  const { boost: b, listing, order } = row;
  if (!['failed', 'dry_run', 'paused'].includes(b.status)) throw new AppError('Энэ зарыг дахин эхлүүлэх шаардлагагүй.', 409);
  if (order?.status === 'refunded') throw new AppError('Мөнгийг нь буцаасан захиалга байна.', 409);
  if (listing.status !== 'active') throw new AppError('Зар идэвхгүй байна.', 409);
  // Татгалзсан зарыг дахин асаахгүй, шинээр үүсгэнэ. Ad set хэвээр тул нийт төсөв нэмэгдэхгүй.
  const fresh = b.status === 'failed' && b.adId;
  const calls: BoostCall[] = b.status === 'dry_run' ? [] : [...b.calls, { step: 'retry', method: '', path: '', body: null }];
  await db.update(boosts).set({
    status: 'queued', error: null, attempts: 0, syncedAt: null, calls, ...(fresh && { creativeId: null, adId: null }),
  }).where(and(eq(boosts.id, id), eq(boosts.status, b.status)));
  await audit(admin.id, 'boost.retry', `boost:${id}`, { from: b.status });
}

/** Нэг зарын түгээлтүүд, төлсөн дүнтэй нь. Сүүлийнх нь эхэнд. */
export const boostsOf = (listingId: number) =>
  db.select({ boost: boosts, amount: orders.amount, method: orders.method }).from(boosts).leftJoin(orders, eq(orders.id, boosts.orderId))
    .where(eq(boosts.listingId, listingId)).orderBy(desc(boosts.id)).limit(5);
