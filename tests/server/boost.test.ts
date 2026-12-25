import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  for (const k of Object.keys(process.env)) if (/^(FB_|QPAY_|BANK_|MESSENGER_)/.test(k)) delete process.env[k];
  Object.assign(process.env, {
    NEXT_PUBLIC_SITE_URL: 'https://ylalt.test', BETTER_AUTH_SECRET: 'zuvhun-testiin-nuuts-ug-0123456789',
    BANK_NAME: 'Тест банк', BANK_ACCOUNT: '0000000000', BANK_OWNER: 'Тест',
  });
});

import { closeDb, db, useMemoryDb } from '@/db';
import { boosts, listings, notifications, orders, settings, usageLimits, type Listing, type User } from '@/db/schema';
import { adRoom, boostMode, monthSpend, retryBoost, stopBoost, syncBoosts, WHY } from '@/server/boost';
import { budgetOf } from '@/server/boost/ad';
import { runJobs } from '@/server/jobs';
import { createListing, publishListing, setListingState } from '@/server/listings/service';
import { confirmBank, createOrder, grantVip, refundOrder } from '@/server/orders';
import { DEFAULTS, setSetting } from '@/server/settings';
import { car, makePhotos, makeUser } from './helpers';

const MIN = 60_000;
const DAY = 86_400_000;
const TOKEN = 'huuramch-token';
let seller: User;
let admin: User;
let made = 0;

type Obj = { id: string; kind: string; body: Record<string, unknown>; status: string };
type Call = { method: string; path: string; body: Record<string, unknown>; key: string | null };
/** Хуурамч Facebook: үүсгэсэн зүйлээ санаж, ижил түлхүүртэй хүсэлтэд өмнөх дугаараа буцаана. */
class FakeFacebook {
  objects = new Map<string, Obj>();
  keys = new Map<string, string>();
  calls: Call[] = [];
  account: Record<string, unknown> = { account_status: 1, currency: 'USD' };
  adStatus = 'PENDING_REVIEW';
  insights: Record<string, unknown>[] = [];
  /** Хүсэлтэд тохирвол алдаа өгнө. after: үүсгэсний дараа холболт тасарна. */
  fail: ((c: Call) => { status: number; error: Record<string, unknown> } | 'after' | null) | null = null;

  handle = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(url);
    if (u.host !== 'graph.facebook.com') throw new Error(`Тестээс гадагш хандлаа: ${u.host}`);
    expect(url).not.toContain(TOKEN);
    const c: Call = {
      method: init.method ?? 'GET', path: u.pathname.replace('/v27.0/', ''), body: init.body ? JSON.parse(String(init.body)) : Object.fromEntries(u.searchParams),
      key: new Headers(init.headers).get('X-Client-Idempotent-Key'),
    };
    this.calls.push(c);
    const bad = this.fail?.(c);
    if (bad && bad !== 'after') return Response.json({ error: bad.error }, { status: bad.status });
    const res = this.answer(c);
    if (bad === 'after') throw new TypeError('fetch failed');
    return Response.json(res);
  };

  private answer(c: Call): unknown {
    const [head, kind] = c.path.split('/');
    if (c.method === 'GET') {
      if (kind === 'insights') return { data: this.insights };
      if (head.startsWith('act_')) return this.account;
      if (c.body.fields === 'ad_review_feedback') return { ad_review_feedback: { global: { X: 'Зураг тохирохгүй' } } };
      const ad = this.objects.get(head)!;
      return { effective_status: ad.status === 'ACTIVE' && this.adStatus === 'PAUSED' ? 'ACTIVE' : this.adStatus };
    }
    if (kind) {
      const seen = c.key && this.keys.get(c.key);
      if (seen) return { id: seen };
      const id = String(1000 + this.objects.size);
      this.objects.set(id, { id, kind, body: c.body, status: String(c.body.status ?? '') });
      if (c.key) this.keys.set(c.key, id);
      return { id };
    }
    const o = this.objects.get(head)!;
    if (c.body.status) o.status = String(c.body.status);
    return { success: true };
  }

  of = (kind: string) => [...this.objects.values()].filter((o) => o.kind === kind);
}
let fb: FakeFacebook;
let clock: number;
/** Дараагийн ажиллалт: түрээс, 15 минутын завсар дууссан байна. */
const sync = (minutes = 16) => { clock += minutes * MIN; return syncBoosts(new Date(clock)); };

beforeAll(useMemoryDb);
afterAll(closeDb);
beforeEach(async () => {
  for (const t of [boosts, orders, listings, notifications, settings, usageLimits]) await db.delete(t);
  seller = await makeUser();
  admin = await makeUser({ role: 'admin' });
  fb = new FakeFacebook();
  clock = Date.now();
  vi.stubGlobal('fetch', vi.fn(fb.handle));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const goLive = () => {
  for (const [k, v] of Object.entries({ FB_BOOST_MODE: 'live', FB_ADS_ACCESS_TOKEN: TOKEN, FB_AD_ACCOUNT_ID: 'act_1', FB_PAGE_ID: '2' })) vi.stubEnv(k, v);
};
async function vip(budget = 63_000, days = 7): Promise<Listing> {
  const l = await createListing({ userId: seller.id }, car({ photos: await makePhotos(seller.id, 5), year: 2012 - (++made % 8), mileage: 100_000 + made * 7_000 }));
  const listing = await publishListing(seller, l.id, { consent: true });
  await grantVip(admin, listing.id, days, budget);
  return listing;
}
const all = () => db.select().from(boosts).orderBy(boosts.id);
const one = async () => (await all())[0];
const staffNotes = async (part: string) => (await db.select().from(notifications).where(eq(notifications.userId, admin.id))).filter((n) => n.title.includes(part));
/** Үүсгэж, шалгалт давуулж, асаана. */
async function running(budget?: number): Promise<Listing> {
  const l = await vip(budget);
  await sync();
  fb.adStatus = 'PAUSED';
  await sync();
  expect((await one()).status).toBe('active');
  return l;
}

describe('горим, төсөв', () => {
  it('анхдагч нь dry_run; түлхүүргүй бол live гэсэн ч dry_run', () => {
    expect(boostMode()).toBe('dry_run');
    vi.stubEnv('FB_BOOST_MODE', 'live');
    expect(boostMode()).toBe('dry_run');
    goLive();
    expect(boostMode()).toBe('live');
    vi.stubEnv('FB_BOOST_MODE', 'off');
    expect(boostMode()).toBe('off');
  });

  it('төгрөгийг цент рүү доош, өдөрт 2.5 доллараас багагүй', () => {
    expect(budgetOf(63_000, 7, 3_600)).toEqual({ cents: 1750, runDays: 7 });
    expect(budgetOf(27_000, 14, 3_600)).toEqual({ cents: 750, runDays: 3 });
    expect(budgetOf(1_000, 3, 3_600)).toEqual({ cents: 27, runDays: 1 });
  });
});

describe('dry_run', () => {
  it('бүх алхмыг бичнэ, сүлжээнд гарахгүй, нэг л удаа', async () => {
    const l = await vip();
    expect(await sync()).toEqual({ started: 1, checked: 0 });
    expect(await sync()).toEqual({ started: 0, checked: 0 });
    expect(fetch).not.toHaveBeenCalled();
    const b = await one();
    expect(b).toMatchObject({ status: 'dry_run', spend: 0, startsAt: null, adId: null });
    expect(b.calls.map((c) => c.step)).toEqual(['campaign', 'adset', 'creative', 'ad', 'activate_adset', 'activate_campaign', 'activate_ad']);
    const body = (step: string) => b.calls.find((c) => c.step === step)!.body as Record<string, unknown>;
    for (const step of ['campaign', 'adset', 'ad']) expect(body(step).status).toBe('PAUSED');
    expect(body('adset')).toMatchObject({ lifetime_budget: 1750, targeting: { geo_locations: { countries: ['MN'] } } });
    const text = JSON.stringify(b.calls);
    expect(text).toContain(`https://ylalt.test/zar/`);
    expect(text).toContain('utm_source=facebook');
    expect(text).not.toContain('99112233');
    expect(b.landingUrl).toContain(String(l.id));
  });

  it('5 минутын давтан ажил дуудахад ажиллана', async () => {
    await vip();
    expect(await runJobs('boosts')).toMatchObject({ boosts: { ok: true, result: { started: 1, checked: 0 } } });
    expect((await one()).status).toBe('dry_run');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('off үед юу ч хийхгүй; тохиргоогоор унтраавал дараалалд үлдэнэ', async () => {
    await vip();
    vi.stubEnv('FB_BOOST_MODE', 'off');
    expect(await sync()).toEqual({ started: 0, checked: 0 });
    vi.unstubAllEnvs();
    await setSetting('boost', { ...DEFAULTS.boost, enabled: false });
    await sync();
    expect((await one()).status).toBe('queued');
  });

  it('сарын дээд дүн хүрвэл шинэ зар явахгүй, админд нэг удаа мэдэгдэнэ', async () => {
    await setSetting('boost', { ...DEFAULTS.boost, monthlyCap: 100_000 });
    await vip();
    await vip();
    await sync();
    await sync();
    expect((await all()).map((b) => [b.status, b.error])).toEqual([['dry_run', null], ['queued', WHY.cap]]);
    expect(await monthSpend()).toEqual({ planned: 63_000, spent: 0, cap: 100_000 });
    expect(await staffNotes('дээд дүн')).toHaveLength(1);
  });

  it('том төсөв багтахгүй ч араас нь жижиг нь багтвал эхэлнэ', async () => {
    await setSetting('boost', { ...DEFAULTS.boost, monthlyCap: 100_000 });
    await vip(63_000);
    await vip(63_000);
    await vip(27_000);
    await sync();
    expect((await all()).map((b) => [b.status, b.error])).toEqual([['dry_run', null], ['queued', WHY.cap], ['dry_run', null]]);
  });

  it('дараалалд хүлээж байгаа төлсөн төсвийг дахин бусдад зарахгүй', async () => {
    goLive();
    await setSetting('boost', { ...DEFAULTS.boost, monthlyCap: 100_000 });
    expect(await adRoom()).toBe(100_000);
    await vip(63_000);
    expect((await one()).status).toBe('queued');
    expect(await adRoom()).toBe(37_000);
  });

  it('нэг удаад 2-оос олон эхлүүлэхгүй', async () => {
    for (let i = 0; i < 3; i++) await vip();
    expect((await sync()).started).toBe(2);
    expect((await sync()).started).toBe(1);
  });
});

describe('live, хуурамч Facebook-тэй', () => {
  beforeEach(goLive);

  it('PAUSED үүсгэж, шалгалт давсны дараа л асаана', async () => {
    await vip();
    await sync();
    let b = await one();
    expect(b).toMatchObject({ status: 'queued', campaignId: '1000', adSetId: '1001', creativeId: '1002', adId: '1003', startsAt: null });
    expect([...fb.objects.values()].filter((o) => o.status === 'ACTIVE')).toEqual([]);
    await sync();
    expect((await one()).status).toBe('queued');
    fb.adStatus = 'PAUSED';
    await sync();
    b = await one();
    expect(b.status).toBe('active');
    expect(b.endsAt!.getTime() - b.startsAt!.getTime()).toBe(7 * DAY);
    expect(fb.of('ads')[0].status).toBe('ACTIVE');
    expect(fb.objects.size).toBe(4);
    expect(JSON.stringify(b.calls)).not.toContain(TOKEN);
  });

  it('алхам бүрийн дундаас унаад үргэлжлүүлэхэд давхар үүсэхгүй', async () => {
    await vip();
    for (const kind of ['campaigns', 'adsets', 'adcreatives', 'ads']) {
      // Facebook үүсгэсэн ч хариу нь ирээгүй: хамгийн аюултай тохиолдол.
      let once = true;
      fb.fail = (c) => (once && c.path.endsWith(`/${kind}`) ? ((once = false), 'after') : null);
      await sync();
    }
    fb.fail = null;
    await sync();
    for (const kind of ['campaigns', 'adsets', 'adcreatives', 'ads']) expect(fb.of(kind)).toHaveLength(1);
    expect(await one()).toMatchObject({ status: 'queued', adId: fb.of('ads')[0].id, attempts: 0, error: null });
  });

  it('хоёр ажиллалт зэрэгцсэн ч нэг л зар', async () => {
    await vip();
    clock += MIN;
    await Promise.all([syncBoosts(new Date(clock)), syncBoosts(new Date(clock))]);
    expect(fb.of('campaigns')).toHaveLength(1);
    expect(fb.of('ads')).toHaveLength(1);
  });

  it('түр зуурын алдааг 8 удаа оролдоод зогсоно', async () => {
    await vip();
    fb.fail = (c) => (c.path.endsWith('/campaigns') ? { status: 400, error: { code: 80004, message: 'Too many calls' } } : null);
    for (let i = 0; i < 7; i++) await sync();
    expect(await one()).toMatchObject({ status: 'queued', attempts: 7 });
    await sync();
    expect(await one()).toMatchObject({ status: 'failed', attempts: 8 });
    expect(await staffNotes('явсангүй')).toHaveLength(1);
    fb.fail = null;
    await retryBoost(admin, (await one()).id);
    await sync();
    expect(await one()).toMatchObject({ status: 'queued', attempts: 0, adId: expect.any(String) });
  });

  it('эрхийн алдаанд дараалалд үлдэж, өдөрт нэг мэдэгдэл', async () => {
    await vip();
    await vip();
    fb.fail = () => ({ status: 401, error: { code: 190, message: 'Token expired' } });
    await sync();
    expect(fb.calls).toHaveLength(1);
    await sync();
    expect((await all()).map((b) => [b.status, b.attempts])).toEqual([['queued', 0], ['queued', 0]]);
    expect(await staffNotes('эрх')).toHaveLength(1);
  });

  it('данс идэвхгүй эсвэл доллараар биш бол юу ч үүсгэхгүй', async () => {
    await vip();
    fb.account = { account_status: 2, currency: 'USD' };
    await sync();
    fb.account = { account_status: 1, currency: 'MNT' };
    await sync();
    expect(fb.objects.size).toBe(0);
    expect((await one()).status).toBe('queued');
  });

  it('Facebook татгалзвал эзэнд шалтгааныг хэлнэ, асаахгүй', async () => {
    await vip();
    await sync();
    fb.adStatus = 'DISAPPROVED';
    await sync();
    expect(await one()).toMatchObject({ status: 'failed', error: `${WHY.rejected}: Зураг тохирохгүй` });
    const notes = await db.select().from(notifications).where(eq(notifications.userId, seller.id));
    expect(notes.some((n) => n.body?.includes('Зураг тохирохгүй'))).toBe(true);
    expect(fb.of('ads')[0].status).toBe('PAUSED');
  });

  it('тоо, зарцуулалтыг төгрөгөөр хадгалж, 15 минутаас ойр асуухгүй', async () => {
    await running();
    fb.insights = [{ reach: '1200', impressions: '1500', inline_link_clicks: '40', spend: '8.75', account_currency: 'USD' }];
    await sync();
    expect(await one()).toMatchObject({ reach: 1200, impressions: 1500, clicks: 40, spend: 31_500, budget: 63_000 });
    const before = fb.calls.length;
    await sync(5);
    expect(fb.calls).toHaveLength(before);
    expect(await monthSpend()).toMatchObject({ planned: 63_000, spent: 31_500 });
  });

  it('төсөв дуусвал зогсооно, хугацаа дуусвал дууссан болно', async () => {
    await running();
    fb.insights = [{ spend: '17.50' }];
    await sync();
    expect(await one()).toMatchObject({ status: 'completed', spend: 63_000 });
    expect(fb.of('ads')[0].status).toBe('PAUSED');
  });

  it('хугацаа дуусахад completed, дараа нь 3 хоног тоог шинэчилнэ', async () => {
    await running();
    fb.insights = [{ spend: '10' }];
    await sync(7 * 24 * 60 + 1);
    expect(await one()).toMatchObject({ status: 'completed', spend: 36_000 });
    fb.insights = [{ spend: '11' }];
    await sync(4 * 60);
    expect((await one()).spend).toBe(39_600);
    fb.insights = [{ spend: '12' }];
    await sync(4 * 24 * 60);
    expect((await one()).spend).toBe(39_600);
  });

  it('зарагдмагц дараагийн ажиллалтад зогсоно, 15 минут хүлээхгүй', async () => {
    const l = await running();
    await setListingState(seller, l.id, 'sold');
    await sync(1);
    expect(await one()).toMatchObject({ status: 'paused', error: WHY.sold });
    expect(fb.of('ads')[0].status).toBe('PAUSED');
  });

  it('буулгасан зарыг дахин нийтэлбэл төлсөн түгээлт нь үргэлжилнэ', async () => {
    const l = await running();
    for (const how of ['archive', 'sold'] as const) {
      await setListingState(seller, l.id, how);
      await sync(1);
      expect(await one()).toMatchObject({ status: 'paused', error: how === 'sold' ? WHY.sold : WHY.gone });
      expect(fb.of('ads')[0].status).toBe('PAUSED');
      await setListingState(seller, l.id, 'renew');
      await sync();
      await sync();
      expect(await one()).toMatchObject({ status: 'active', error: null });
      expect(fb.of('ads')[0].status).toBe('ACTIVE');
    }
    expect(fb.of('campaigns')).toHaveLength(1);
  });

  it('шалгуулж байхад зарагдвал огт асаахгүй', async () => {
    const l = await vip();
    await sync();
    await setListingState(seller, l.id, 'sold');
    fb.adStatus = 'PAUSED';
    await sync();
    expect((await one()).status).toBe('paused');
    expect(fb.of('ads')[0].status).toBe('PAUSED');
    expect(fb.of('campaigns')[0].status).toBe('PAUSED');
  });

  it('Facebook дээр зогсоогүй бол зогссон гэж бичихгүй, дахин оролдоно', async () => {
    await running();
    const { id } = await one();
    fb.fail = (c) => (c.body.status === 'PAUSED' ? { status: 500, error: { code: 2, message: 'Down' } } : null);
    await expect(stopBoost(id, 'Админ', admin.id)).rejects.toMatchObject({ status: 502 });
    expect((await one()).status).toBe('active');
    expect(await staffNotes('зогсоож чадсангүй')).toHaveLength(1);
    fb.fail = null;
    await sync(1);
    expect((await one()).status).toBe('paused');
    expect(fb.of('ads')[0].status).toBe('PAUSED');
  });

  it('асаах дундаа унавал дахин асаана; зарагдсан бол Facebook дээр зогсооно', async () => {
    const l = await vip();
    await sync();
    fb.adStatus = 'PAUSED';
    let once = true;
    fb.fail = (c) => (once && c.body.status === 'ACTIVE' && c.path === fb.of('ads')[0].id ? ((once = false), 'after') : null);
    await sync();
    expect((await one()).status).toBe('queued');
    expect(fb.of('ads')[0].status).toBe('ACTIVE');
    await setListingState(seller, l.id, 'sold');
    await sync(1);
    expect((await one()).status).toBe('paused');
    expect(fb.of('ads')[0].status).toBe('PAUSED');
  });

  it('сарын дээд дүн live үед ч барина', async () => {
    await setSetting('boost', { ...DEFAULTS.boost, monthlyCap: 100_000 });
    await vip();
    await vip();
    await sync();
    await sync();
    expect(fb.of('campaigns')).toHaveLength(1);
    expect((await all())[1]).toMatchObject({ status: 'queued', error: WHY.cap, campaignId: null });
    expect(await staffNotes('дээд дүн')).toHaveLength(1);
  });

  it('захиалгыг буцаахад Facebook дээр зогсоно, дахин эхлүүлэхгүй', async () => {
    const l = await createListing({ userId: seller.id }, car({ photos: await makePhotos(seller.id, 5), year: 2012 - (++made % 8), mileage: 100_000 + made * 7_000 }));
    await publishListing(seller, l.id, { consent: true });
    const order = await createOrder(seller, l.id, 'vip7', 'bank');
    await confirmBank(admin, order.id, 'TX9');
    await sync();
    fb.adStatus = 'PAUSED';
    await sync();
    await refundOrder(admin, order.id, 'Буцаасан');
    expect(await one()).toMatchObject({ status: 'paused', error: WHY.refunded });
    expect(fb.of('ads')[0].status).toBe('PAUSED');
    await expect(retryBoost(admin, (await one()).id)).rejects.toMatchObject({ status: 409 });
    await expect(retryBoost(seller, (await one()).id)).rejects.toMatchObject({ status: 403 });
  });

  it.each(['dry_run', 'off'])('горимыг %s болгосон ч явж буй зарыг чимээгүй орхихгүй', async (mode) => {
    await running();
    vi.stubEnv('FB_BOOST_MODE', mode);
    const before = fb.calls.length;
    await sync();
    expect(fb.calls).toHaveLength(before);
    expect((await one()).status).toBe('active');
    expect(await staffNotes('хянахгүй')).toHaveLength(1);
  });
});
