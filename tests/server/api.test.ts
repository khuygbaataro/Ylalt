import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/db/schema';

// Зургийг жинхэнэ хадгалалт руу биш, түр хавтсанд бичнэ.
const dir = mkdtempSync(path.join(process.cwd(), '.data', 'test-api-'));
vi.stubEnv('DATA_DIR', path.relative(process.cwd(), dir));
const { closeDb, db, useMemoryDb } = await import('@/db');
const { apiKeys, dealers, listings, usageLimits, user } = await import('@/db/schema');
const { filtersToParams } = await import('@/domain/filters');
const { createKey, listKeys, revokeKey } = await import('@/server/api/keys');
const { csvCell } = await import('@/server/api/facebook');
const { openapi } = await import('@/server/api/openapi');
const { scrub } = await import('@/server/api/public');
const { LIST_PARAMS } = await import('@/server/api/schema');
const { createListing, publishListing } = await import('@/server/listings/service');
const { car, makePhotos, makeUser, picture } = await import('./helpers');

type Handler = (req: Request, ctx: { params: Promise<never> }) => Promise<Response>;
const ROUTES = {
  listings: await import('@/app/api/v1/listings/route'), one: await import('@/app/api/v1/listings/[id]/route'),
  action: await import('@/app/api/v1/listings/[id]/[action]/route'), photos: await import('@/app/api/v1/photos/route'),
  cars: await import('@/app/api/v1/cars/route'), price: await import('@/app/api/v1/price/route'),
  hooks: await import('@/app/api/v1/webhooks/route'), hook: await import('@/app/api/v1/webhooks/[id]/route'),
  openapi: await import('@/app/api/v1/openapi.json/route'), feed: await import('@/app/api/v1/feeds/facebook.csv/route'),
  mcp: await import('@/app/api/mcp/route'),
};
const FILES: Record<string, object> = {
  '/listings': ROUTES.listings, '/listings/{id}': ROUTES.one, '/photos': ROUTES.photos, '/cars': ROUTES.cars, '/price': ROUTES.price,
  '/webhooks': ROUTES.hooks, '/webhooks/{id}': ROUTES.hook, '/openapi.json': ROUTES.openapi, '/feeds/facebook.csv': ROUTES.feed,
};
for (const a of ['publish', 'sold', 'archive', 'renew']) FILES[`/listings/{id}/${a}`] = ROUTES.action;

const PHONE = '99112233';
const SECRETS = [PHONE, '9911 2233', '88007766', 'bat@gmail.com', 'owner@secret.mn', 'Батболд'];
let owner: User, other: User, key: string, readKey: string, otherKey: string, live: number, web: Server, webUrl: string;

type Sent = { key?: string; method?: string; body?: unknown; params?: Record<string, string>; ip?: string; headers?: Record<string, string> };
async function call(handler: unknown, url = '/', { key: k, method = 'GET', body, params = {}, ip = '1.1.1.1', headers = {} }: Sent = {}) {
  const raw = body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body);
  const res = await (handler as Handler)(new Request(`http://localhost:3000/api/v1${url}`, {
    method, body: raw, headers: { 'x-forwarded-for': ip, ...(k && { authorization: `Bearer ${k}` }), ...headers },
  }), { params: Promise.resolve(params as never) });
  const text = await res.text();
  // Аль ч хариунд хувийн мэдээлэл гарахгүй.
  for (const s of SECRETS) expect(text).not.toContain(s);
  expect(text).not.toContain(`"${owner.id}"`);
  return { status: res.status, headers: res.headers, text, json: text.startsWith('{') ? JSON.parse(text) : null };
}
const create = (body: object, k = key) => call(ROUTES.listings.POST, '/listings', { method: 'POST', key: k, body });
const act = (id: number, action: string, body?: object, k = key) => call(ROUTES.action.POST, '', { method: 'POST', key: k, body, params: { id: String(id), action } });

beforeAll(async () => {
  await useMemoryDb();
  owner = await makeUser({ id: 'owner-secret-id', name: 'Батболд', email: 'owner@secret.mn', phone: '88007766' });
  other = await makeUser({ id: 'other-secret-id' });
  key = (await createKey(owner.id, 'Манай сайт', ['write'])).key;
  readKey = (await createKey(owner.id, 'Унших', ['read'])).key;
  otherKey = (await createKey(other.id, 'Өөр', ['write'])).key;
  const l = await createListing({ userId: owner.id }, car({
    photos: await makePhotos(owner.id, 3), contactName: 'Батболд', phone: PHONE,
    description: 'Гэмтэлгүй. Утас 9911 2233, 99-11-22-33, +976 99112233, bat@gmail.com. Үнэ 85 000 000', video: 'https://x.mn/99112233',
  }));
  live = (await publishListing(owner, l.id, { consent: true })).id;
  // Бичвэртээ утас бичсэн зарыг хүн хянадаг. Модератор зөвшөөрсөн гэж үзнэ.
  await db.update(listings).set({ status: 'active' }).where(eq(listings.id, live));
  web = createServer(async (req, res) => {
    if (!req.url?.startsWith('/ok')) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'image/jpeg' }).end(await picture(Number(req.url.slice(3)) || 1));
  });
  await new Promise<void>((r) => web.listen(0, '127.0.0.1', r));
  webUrl = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
});
beforeEach(() => db.delete(usageLimits));
afterAll(async () => { web.close(); await closeDb(); rmSync(dir, { recursive: true, force: true }); vi.unstubAllEnvs(); });

describe('түлхүүр', () => {
  it('санд зөвхөн хээ нь хадгалагдаж, жагсаалтад бүтнээр нь гарахгүй', async () => {
    expect(key).toMatch(/^yl_live_[0-9a-f]{48}$/);
    const rows = await db.select().from(apiKeys);
    expect(JSON.stringify(rows)).not.toContain(key);
    const mine = await listKeys(owner.id);
    expect(mine).toHaveLength(2);
    expect(mine[0]).not.toHaveProperty('hash');
    expect(key.startsWith(mine[1].prefix)).toBe(true);
  });
  it('түлхүүргүй, буруу, цуцалсан, хориглосон хүний түлхүүрээр бичихгүй', async () => {
    expect((await call(ROUTES.listings.POST, '', { method: 'POST', body: {} })).status).toBe(401);
    expect((await create({}, 'yl_live_buruu')).json.error.code).toBe('unauthorized');
    const { id, key: k } = await createKey(other.id, 'Түр', ['write']);
    await expect(revokeKey(owner, id)).rejects.toMatchObject({ status: 404 });
    await revokeKey(other, id);
    await revokeKey(other, id);
    expect((await call(ROUTES.cars.GET, '', { key: k })).status).toBe(401);
    const bad = await makeUser({ banned: true });
    expect((await call(ROUTES.cars.GET, '', { key: (await createKey(bad.id, 'x', ['read'])).key })).status).toBe(401);
  });
  it('унших түлхүүрээр бичихгүй', async () => {
    expect((await create({}, readKey)).json.error.code).toBe('forbidden');
    expect((await call(ROUTES.hooks.POST, '', { key: readKey, method: 'POST', body: { url: 'https://a.mn', events: ['listing.sold'] } })).status).toBe(403);
  });
  it('админы түлхүүр ч өөр хүний зарыг засахгүй', async () => {
    const admin = await makeUser({ role: 'admin' });
    const { key: k } = await createKey(admin.id, 'x', ['write']);
    expect((await call(ROUTES.one.PATCH, '', { method: 'PATCH', key: k, body: { price: 1_000_000 }, params: { id: String(live) } })).status).toBe(403);
  });
  it('10-аас олон түлхүүр үүсгэхгүй', async () => {
    const u = await makeUser();
    for (let i = 0; i < 10; i++) await createKey(u.id, `k${i}`, ['read']);
    await expect(createKey(u.id, 'илүү', ['read'])).rejects.toMatchObject({ status: 409 });
  });
});

describe('хязгаар', () => {
  it('түлхүүргүй бол IP-гээр 20, дараа нь 429 ба Retry-After', async () => {
    for (let i = 0; i < 20; i++) expect((await call(ROUTES.cars.GET)).status).toBe(200);
    const r = await call(ROUTES.cars.GET);
    expect(r).toMatchObject({ status: 429, json: { error: { code: 'rate_limited' } } });
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(r.headers.get('x-ratelimit-remaining')).toBe('0');
    expect((await call(ROUTES.cars.GET, '', { ip: '2.2.2.2' })).headers.get('x-ratelimit-remaining')).toBe('19');
  });
  it('түлхүүр өөрийн хязгаартай', async () => {
    await db.update(apiKeys).set({ perMinute: 2 }).where(eq(apiKeys.prefix, readKey.slice(0, 12)));
    const codes = [];
    for (let i = 0; i < 3; i++) codes.push((await call(ROUTES.cars.GET, '', { key: readKey })).status);
    expect(codes).toEqual([200, 200, 429]);
  });
});

describe('унших', () => {
  it('хайлт сайттай ижил шүүлтүүртэй, утас, имэйл, нэр гарахгүй', async () => {
    const r = await call(ROUTES.listings.GET, '/listings?car=toyota.prius&price_max=30000000&per_page=5');
    expect(r).toMatchObject({ status: 200, json: { total: 1, pages: 1, page: 1, per_page: 5 } });
    const [l] = r.json.data;
    expect(l).toMatchObject({ id: live, title: 'Toyota Prius 41', car: 'toyota.prius.41', fuel: 'hybrid', video: null, seller: { kind: 'private', name: null } });
    expect(l.description).toContain('85 000 000');
    expect(l.url).toBe(`http://localhost:3000/zar/${live}-toyota-prius-41-2012`);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect((await call(ROUTES.listings.GET, '/listings?fuel=diesel')).json.data).toEqual([]);
  });
  it('VIP зар байрандаа, тэмдэглэгдсэн ирнэ: хуудас дутахгүй', async () => {
    await db.update(listings).set({ vipUntil: new Date(Date.now() + 60_000) }).where(eq(listings.id, live));
    const r = await call(ROUTES.listings.GET, '/listings');
    expect(r.json).toMatchObject({ total: 1, data: [{ id: live, vip: true }] });
    expect(r.json).not.toHaveProperty('vip');
    await db.update(listings).set({ vipUntil: null }).where(eq(listings.id, live));
  });
  it('буруу шүүлтүүрийг чимээгүй хаяхгүй, алдаа болгоно', async () => {
    const r = await call(ROUTES.listings.GET, '/listings?fuel=benzin&page=abc&huudas=2');
    expect(r).toMatchObject({ status: 422, json: { error: { code: 'invalid' } } });
    expect(Object.keys(r.json.error.fields).sort()).toEqual(['fuel', 'huudas', 'page']);
    expect((await call(ROUTES.listings.GET, '/listings?per_page=51')).status).toBe(422);
    expect((await call(ROUTES.listings.GET, '/listings?page=1&sort=recommended&fuel=hybrid,petrol&price_min=30000000&price_max=20000000')).status).toBe(200);
  });
  it('баримтжуулсан шүүлтүүр бүр сайтын шүүлтүүртэй таарна', () => {
    const all = filtersToParams({
      q: 'a', cars: ['toyota'], body: ['jeep'], fuel: ['gas'], gearbox: ['manual'], drive: ['awd'], steering: ['left'], color: ['red'],
      plate: ['with_plate'], plateRegion: ['ub'], leasing: ['any'], features: ['camera'], place: ['ub'], priceMin: 1, priceMax: 1, yearMin: 1, yearMax: 1, importMin: 1,
      importMax: 1, mileageMin: 1, mileageMax: 1, engineMin: 1, engineMax: 1, seatsMin: 1, seller: 'dealer', dealer: 'x', goodDeal: true, barter: true, sort: 'new', page: 2,
    });
    expect([...all.keys()].sort()).toEqual(Object.keys(LIST_PARAMS).sort());
  });
  it('ноорог зар эзэнд нь л харагдана', async () => {
    const { id } = await createListing({ userId: owner.id }, car(), 'web');
    const params = { id: String(id) };
    expect((await call(ROUTES.one.GET, '', { params })).status).toBe(404);
    expect((await call(ROUTES.one.GET, '', { params, key: otherKey })).status).toBe(404);
    const mine = await call(ROUTES.one.GET, '', { params, key });
    expect(mine.json).toMatchObject({ id, status: 'draft', missing: { photos: expect.any(String) } });
    expect((await call(ROUTES.one.GET, '', { params: { id: '1 or 1' } })).status).toBe(404);
  });
  it('толь, үнэ', async () => {
    const { json } = await call(ROUTES.cars.GET);
    const toyota = json.data.find((m: { key: string }) => m.key === 'toyota');
    expect(toyota.models.find((m: { key: string }) => m.key === 'toyota.prius').series.map((s: { key: string }) => s.key)).toContain('toyota.prius.41');
    expect((await call(ROUTES.price.GET, '/price?brand=Toyota&model=Prius%2041&year=2012')).json).toMatchObject({ car: 'toyota.prius.41', km: null, market: null });
    expect((await call(ROUTES.price.GET, '/price?brand=Toyota')).json.error.fields).toMatchObject({ model: 'Заавал бөглөнө.' });
    expect((await call(ROUTES.price.GET, '/price?brand=Toyota&model=Prius&year=хуучин')).status).toBe(422);
  });
});

describe('бичих', () => {
  const base = { brand: 'Тоёота', model: 'Приус 30', year: 2010, price: 15_500_000, mileage: 150_000, fuel: 'hybrid', gearbox: 'automatic', district: 'bzd' };

  it('давтан илгээвэл нэг зар, зургийг холбоосоор татна, нийтэлнэ, засна, зарна', async () => {
    const first = await create({ ...base, external_id: 'A-1', photos: [`${webUrl}/ok1`, `${webUrl}/ok2`] });
    expect(first).toMatchObject({ status: 201, json: { status: 'draft', external_id: 'A-1', title: 'Toyota Prius 30', missing: {} } });
    const id = first.json.id;
    expect(first.json.photos).toHaveLength(2);
    expect(await create({ ...base, external_id: 'A-1' })).toMatchObject({ status: 200, json: { id } });
    // Өөр хүний ижил дугаар бол тусдаа зар.
    expect((await create({ ...base, external_id: 'A-1' }, otherKey)).status).toBe(201);
    const [row] = await db.select().from(listings).where(eq(listings.id, id));
    expect(row).toMatchObject({ source: 'api', userId: owner.id, phone: '88007766', contactName: 'Батболд' });

    expect(await act(id, 'publish', {})).toMatchObject({ status: 200, json: { status: 'active' } });
    const patched = await call(ROUTES.one.PATCH, '', { method: 'PATCH', key, body: { price: 14_000_000 }, params: { id: String(id) } });
    expect(patched.json).toMatchObject({ price: 14_000_000, oldPrice: 15_500_000 });
    expect((await call(ROUTES.one.PATCH, '', { method: 'PATCH', key: otherKey, body: { price: 1_000_000 }, params: { id: String(id) } })).status).toBe(403);
    expect((await act(id, 'sold', undefined, otherKey)).status).toBe(403);
    expect((await act(id, 'sold')).json.status).toBe('sold');
    expect((await act(id, 'ustga')).status).toBe(404);
  });
  it('анхны зар нийтлэхэд зөвшөөрөл заавал', async () => {
    const u = await makeUser({ phone: '95001122' });
    const { key: k } = await createKey(u.id, 'x', ['write']);
    const { json } = await create({ ...base, model: 'Aqua', photos: [`${webUrl}/ok5`] }, k);
    expect((await act(json.id, 'publish', undefined, k)).json.error.fields).toHaveProperty('consent');
    expect((await act(json.id, 'publish', { consent: true }, k)).json.status).toBe('active');
  });
  it('хамт ажиллагсад нь өөр хүний өмнөөс зөвшөөрөл өгөхгүй', async () => {
    const [d] = await db.insert(dealers).values({ slug: 'test-auto', name: 'Тест авто' }).returning();
    const a = await makeUser({ dealerId: d.id, phone: '95003344' });
    const b = await makeUser({ dealerId: d.id });
    const ka = (await createKey(a.id, 'a', ['write'])).key;
    const kb = (await createKey(b.id, 'b', ['write'])).key;
    const { json } = await create({ ...base, model: 'Harrier', photos: [`${webUrl}/ok6`] }, ka);
    expect((await act(json.id, 'publish', { consent: true }, kb)).status).toBe(422);
    const done = await act(json.id, 'publish', { consent: true }, ka);
    expect(done.json).toMatchObject({ status: 'active', seller: { kind: 'dealer', name: 'Тест авто', url: 'http://localhost:3000/hudaldaa/test-auto' } });
    // Оруулсан хүн нь бүртгэлээ устгасан ч салоны зарыг хамт ажиллагсад нь засаж чадна.
    await db.update(listings).set({ userId: null }).where(eq(listings.id, json.id));
    const patched = await call(ROUTES.one.PATCH, '', { method: 'PATCH', key: kb, body: { price: 16_000_000, photos: [`${webUrl}/ok7`] }, params: { id: String(json.id) } });
    expect(patched).toMatchObject({ status: 200, json: { price: 16_000_000 } });
    expect(patched.json.photos).toHaveLength(1);
  });
  it('буруу талбарыг монголоор хэлнэ', async () => {
    const r = await create({ brand: 'Toyota', year: '2012', price: 100, fuel: 'us', utas: 1 });
    expect(r).toMatchObject({ status: 422, json: { error: { code: 'invalid', fields: {
      model: 'Загвараа сонгоно уу', year: 'Үйлдвэрлэсэн оныг зөв оруулна уу', utas: 'Ийм талбар алга.', fuel: expect.stringContaining('petrol'),
    } } } });
    expect((await call(ROUTES.listings.POST, '', { method: 'POST', key, headers: { 'content-type': 'application/json' }, body: undefined })).status).toBe(422);
    const before = await db.$count(listings);
    expect((await create({ ...base, photos: [`${webUrl}/alga`] })).json.error.fields.photos).toContain('alga');
    expect((await create({ ...base, photos: ['http://169.254.169.254/latest'] })).status).toBe(422);
    expect((await create({ ...base, photos: [(await makePhotos(other.id, 1))[0].src] })).status).toBe(422);
    expect(await db.$count(listings)).toBe(before);
  });
  it('зураг файлаар, холбоосоор', async () => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(await picture(9))], 'a.jpg', { type: 'image/jpeg' }));
    const up = await call(ROUTES.photos.POST, '', { method: 'POST', key, body: form });
    expect(up).toMatchObject({ status: 201, json: { width: 1200, height: 900 } });
    expect((await create({ ...base, model: 'Vitz', photos: [up.json.src] })).json.photos[0].url).toBe(up.json.url);
    // Өөр хүний зургийг ашиглахгүй.
    expect((await create({ ...base, photos: [up.json.src] }, otherKey)).status).toBe(422);
    expect((await call(ROUTES.photos.POST, '', { method: 'POST', key, body: { url: `${webUrl}/ok7` } })).status).toBe(201);
    expect((await call(ROUTES.photos.POST, '', { method: 'POST', key, body: { url: 'file:///etc/passwd' } })).status).toBe(422);
  });
});

describe('утас нуух', () => {
  it.each([
    '9911-2233', '99.11.22.33', '9 9 1 1 2 2 3 3', '+97699112233', '976-9911-2233', 'утас:99112233.', '99112233/88112233',
  ])('%s', (s) => expect(scrub(s)).not.toMatch(/\d{2}/));
  it.each(['85 000 000 төгрөг', '180 000 км', '2012/2026 он', '225/65 R17', '1800 см³'])('%s хэвээр', (s) => expect(scrub(s)).toBe(s));
  it('танихгүй марк дотор утас бичсэн ч гарахгүй', async () => {
    const u = await makeUser({ phone: '95005566' });
    const { key: k } = await createKey(u.id, 'x', ['write']);
    const r = await create({ brand: 'Зарна', model: 'машин 99112233', year: 2010, price: 5_000_000 }, k);
    expect(r.json).toMatchObject({ status: 'draft', car: null });
  });
});

it('Facebook каталог', async () => {
  const { text, headers, status } = await call(ROUTES.feed.GET, '/feeds/facebook.csv');
  expect(status).toBe(200);
  expect(headers.get('content-type')).toContain('text/csv');
  const [head, ...rows] = text.trim().split('\r\n');
  expect(head).toContain('vehicle_id,title,description,url,image[0].url');
  // Facebook-ийн заавал шаарддаг баганууд.
  for (const c of ['make', 'model', 'year', 'mileage.value', 'mileage.unit', 'body_style', 'price', 'exterior_color', 'state_of_vehicle', 'address.city', 'address.region', 'address.country', 'latitude', 'longitude']) {
    expect(head.split(',')).toContain(c);
  }
  expect(rows[0]).toContain('Улаанбаатар,Улаанбаатар,MN,47.918,106.918,');
  expect(rows.some((r) => r.startsWith(`${live},Toyota Prius 41 2012,`) && r.includes('23800000 MNT') && r.includes('-1600.jpg'))).toBe(true);
  expect((await call(ROUTES.feed.GET, '/feeds/facebook.csv?dealer=baihgui')).status).toBe(404);
  expect((await call(ROUTES.feed.GET, '/feeds/facebook.csv?dealer=test-auto')).text.trim().split('\r\n')).toHaveLength(2);
  expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
});

it('OpenAPI бодит хаягуудтай таарна', async () => {
  const doc = openapi();
  const methods = (paths: object, up: boolean) => Object.entries(paths).flatMap(([p, m]) => Object.keys(m)
    .filter((k) => /^(get|post|patch|delete)$/i.test(k)).map((k) => `${up ? k.toUpperCase() : k} ${p}`)).sort();
  expect(methods(doc.paths, true)).toEqual(methods(FILES, false));
  const names = new Set(Object.keys(doc.components.schemas));
  for (const [, name] of JSON.stringify(doc.paths).matchAll(/#\/components\/schemas\/(\w+)/g)) expect(names).toContain(name);
  expect(doc.components.schemas.ListingInput).toMatchObject({ required: ['brand', 'model', 'year', 'price'], additionalProperties: false });
  for (const [name, s] of Object.entries(doc.components.schemas)) for (const [field, p] of Object.entries(s.properties)) {
    if (name !== 'Error') expect(p.description, `${name}.${field}`).toBeTruthy();
  }
  expect((await call(ROUTES.openapi.GET)).json.openapi).toBe('3.1.0');
});

describe('MCP', () => {
  const rpc = (method: string, params?: object, id: number | undefined = 1) => call(ROUTES.mcp.POST, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', id, method, params } });
  it('танилцана, хэрэгслүүдээ харуулна', async () => {
    expect((await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })).json.result)
      .toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} } });
    expect((await call(ROUTES.mcp.POST, '', { method: 'POST', body: { jsonrpc: '2.0', method: 'notifications/initialized' } })).status).toBe(202);
    const { tools } = (await rpc('tools/list')).json.result;
    expect(tools.map((t: { name: string }) => t.name)).toEqual(['search_cars', 'get_car', 'price_guide']);
    expect(ROUTES.mcp.GET().status).toBe(405);
  });
  it('чөлөөт бичвэрээр хайна, утас өгөхгүй', async () => {
    const r = await rpc('tools/call', { name: 'search_cars', arguments: { text: '30 саяас доош приус 41' } });
    expect(r.json.result.structuredContent).toMatchObject({ total: 1, data: [{ id: live }] });
    expect(JSON.parse(r.json.result.content[0].text).data[0].id).toBe(live);
    expect((await rpc('tools/call', { name: 'get_car', arguments: { id: live } })).json.result.structuredContent.id).toBe(live);
    expect((await rpc('tools/call', { name: 'price_guide', arguments: { brand: 'Toyota', model: 'Prius 41', year: 2012 } })).json.result.structuredContent.title).toBe('Toyota Prius 41');
  });
  it('алдаа', async () => {
    expect((await rpc('tools/call', { name: 'get_car', arguments: { id: 1 } })).json.result.isError).toBe(true);
    expect((await rpc('tools/call', { name: 'search_cars', arguments: { fuel: 'us' } })).json.result.isError).toBe(true);
    expect((await rpc('tools/call', { name: 'delete_car' })).json.error.code).toBe(-32602);
    expect((await rpc('resources/list')).json.error.code).toBe(-32601);
    expect((await call(ROUTES.mcp.POST, '', { method: 'POST', body: [1] })).json.error.code).toBe(-32600);
  });
});

describe('/api/cron', () => {
  it('нууц таарахгүй бол ажиллахгүй', async () => {
    const { GET } = await import('@/app/api/cron/route');
    const ask = (auth?: string) => GET(new Request('http://localhost/api/cron', { headers: auth ? { authorization: auth } : {} }));
    vi.stubEnv('CRON_SECRET', '');
    expect((await ask('Bearer ')).status).toBe(401);
    vi.stubEnv('CRON_SECRET', 'test-cron');
    expect((await ask()).status).toBe(401);
    expect((await ask('Bearer buruu')).status).toBe(401);
    // Бүх ажлыг саяхан хийсэн гэж тэмдэглэнэ: тест гадагш хүсэлт явуулахгүй.
    const { JOBS } = await import('@/server/jobs');
    const { settings } = await import('@/db/schema');
    await db.insert(settings).values(JOBS.map((j) => ({ key: `job:${j.name}`, value: {} }))).onConflictDoUpdate({ target: settings.key, set: { updatedAt: sql`now()` } });
    const ok = await ask('Bearer test-cron');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({});
  });
});

it('эзэн нь устсан ч түлхүүр ажиллахгүй', async () => {
  const u = await makeUser();
  const { key: k } = await createKey(u.id, 'x', ['read']);
  await db.delete(user).where(eq(user.id, u.id));
  expect((await call(ROUTES.cars.GET, '', { key: k })).status).toBe(401);
});
