import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'VERCEL', 'CLIENT_IP_HEADER']) delete process.env[k];
  Object.assign(process.env, { NEXT_PUBLIC_SITE_URL: 'http://localhost:3000', BETTER_AUTH_SECRET: 'zuvhun-testiin-nuuts-ug-0123456789' });
});

import { POST } from '@/app/api/auth/[...all]/route';
import { GET as count } from '@/app/api/count/route';
import { closeDb, db, useMemoryDb } from '@/db';
import { messengerThreads, rateLimit, session, usageLimits, user } from '@/db/schema';
import { hideIp, MARK_HEADER, markOf, visitorOf } from '@/server/client';
import { readBytes, readForm, route } from '@/server/http';
import { runJobs } from '@/server/jobs';
import { errorText, logError } from '@/server/log';
import { makeUser } from './helpers';

beforeAll(useMemoryDb);
afterAll(closeDb);

const from = (ip: string, more: Record<string, string> = {}) => new Headers({ 'x-forwarded-for': ip, ...more });

describe('зочны тэмдэг', () => {
  beforeEach(() => { vi.unstubAllEnvs(); });

  it('хуурамч IP толгойгоор хязгаарыг тойрохгүй', () => {
    const real = markOf(from('203.0.113.7'));
    // Зочин зүүн талд нь дурын хаяг нэмж чадна, proxy баруун талд нь жинхэнийг тавьдаг.
    expect(markOf(from('1.2.3.4, 203.0.113.7'))).toBe(real);
    expect(markOf(from('203.0.113.7', { 'x-real-ip': '9.9.9.9', 'cf-connecting-ip': '9.9.9.9', 'x-client-mark': 'x' }))).toBe(real);
    expect(markOf(from('203.0.113.8'))).not.toBe(real);
    expect(markOf(from('::ffff:203.0.113.7'))).toBe(real);
  });

  it('байршуулсан газрынхаа толгойг уншина; IPv6-г нэг айлаар нь тоолно', () => {
    vi.stubEnv('CLIENT_IP_HEADER', 'cf-connecting-ip');
    expect(markOf(from('1.1.1.1', { 'cf-connecting-ip': '203.0.113.7' }))).toBe(markOf(from('2.2.2.2', { 'cf-connecting-ip': '203.0.113.7' })));
    vi.unstubAllEnvs();
    vi.stubEnv('VERCEL', '1');
    expect(markOf(from('1.1.1.1', { 'x-real-ip': '203.0.113.7' }))).toBe(markOf(from('2.2.2.2', { 'x-real-ip': '203.0.113.7' })));
    vi.unstubAllEnvs();
    expect(markOf(from('2001:db8:1:2:aaaa::1'))).toBe(markOf(from('2001:DB8:1:2:bbbb:cccc:0:9')));
    expect(markOf(from('2001:db8:1:3::1'))).not.toBe(markOf(from('2001:db8:1:2::1')));
  });

  it('тэмдгээс хаягийг таах аргагүй, нэг сүлжээний хоёр утас хоёр зочин', () => {
    expect(markOf(from('203.0.113.7'))).not.toContain('203');
    expect(visitorOf(from('203.0.113.7', { 'user-agent': 'A' }))).not.toBe(visitorOf(from('203.0.113.7', { 'user-agent': 'B' })));
    const hidden = hideIp(new Request('http://localhost:3000/', { headers: from('203.0.113.7') })).headers.get(MARK_HEADER)!;
    expect(hidden).toMatch(/^([0-9a-f]{4}:){4}:1$/);
  });

  it('нэг сүлжээний хүн нөгөөгийнхөө хязгаарт хаагдахгүй', async () => {
    const [a, b] = ['A', 'B'].map((phone) => from('203.0.113.7', { 'user-agent': phone }));
    await db.insert(usageLimits).values({ key: `count:${visitorOf(a)}`, count: 1000, resetAt: new Date(Date.now() + 60_000) });
    const ask = async (headers: Headers) => (await count(new Request('http://localhost:3000/api/count', { headers }), undefined)).status;
    expect([await ask(a), await ask(b)]).toEqual([429, 200]);
  });
});

describe('нэвтрэлт', () => {
  const post = (path: string, body: object, ip = '203.0.113.7') => POST(new Request(`http://localhost:3000/api/auth/${path}`, {
    method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', 'x-forwarded-for': ip, 'user-agent': 'Test phone' },
  }));
  const person = { email: 'daraa@test.local', password: 'zuvhun-test-1234', name: 'Тест' };

  it('хаяг, төхөөрөмжийг санд бичихгүй', async () => {
    expect((await post('sign-up/email', person)).status).toBe(200);
    expect(await db.select().from(session)).toMatchObject([{ ipAddress: null, userAgent: null }]);
    expect(JSON.stringify(await db.select().from(rateLimit))).not.toContain('203.0.113.7');
  });

  it('ADMIN_EMAILS-д дараа нь нэмсэн хүн дахин нэвтрэхэд админ болно, баталгаажаагүй хаяг болохгүй', async () => {
    const role = async () => (await db.select().from(user).where(eq(user.email, person.email)))[0].role;
    vi.stubEnv('ADMIN_EMAILS', 'Daraa@test.local');
    expect((await post('sign-in/email', person)).status).toBe(200);
    expect(await role()).toBe('user');
    await db.update(user).set({ emailVerified: true }).where(eq(user.email, person.email));
    expect((await post('sign-in/email', person)).status).toBe(200);
    expect(await role()).toBe('admin');
    vi.unstubAllEnvs();
  });
});

describe('хүсэлтийн хэмжээ', () => {
  const stream = (chunks: number, seen = { n: 0 }) => new Request('http://localhost:3000/', {
    method: 'POST', duplex: 'half',
    body: new ReadableStream({ pull(c) { if (seen.n++ < chunks) c.enqueue(new Uint8Array(1000)); else c.close(); } }),
  } as RequestInit);

  it('хэмжээгээ нуусан ч хязгаарт хүрмэгц уншихаа болино', async () => {
    const seen = { n: 0 };
    await expect(readBytes(stream(1_000_000, seen), 10_000)).rejects.toMatchObject({ status: 413 });
    expect(seen.n).toBeLessThan(20);
    expect((await readBytes(stream(5), 10_000)).length).toBe(5000);
  });

  it('маягт биш биеийг null гэнэ', async () => {
    expect(await readForm(stream(1), 10_000)).toBeNull();
    const form = new FormData();
    form.set('photo', new File(['abc'], 'a.jpg'));
    expect((await readForm(new Request('http://localhost:3000/', { method: 'POST', body: form }), 10_000))!.get('photo')).toBeInstanceOf(File);
  });
});

describe('өөр сайтаас ирсэн хүсэлт', () => {
  const post = route(async () => ({ ok: true }));
  const send = async (headers: Record<string, string>) => (await post(new Request('http://localhost:3000/api/x', { method: 'POST', headers }), undefined)).status;

  it('өөрийн хуудаснаас ирснийг л авна', async () => {
    expect(await send({ origin: 'http://localhost:3000' })).toBe(200);
    expect(await send({ 'sec-fetch-site': 'same-origin' })).toBe(200);
    // «null» гэсэн эх сурвалж (файл, sandbox) 500 биш 403 болно.
    for (const origin of ['null', 'https://uur.mn', 'хог']) expect(await send({ origin: encodeURI(origin) })).toBe(403);
    for (const from of ['cross-site', 'same-site', 'none']) expect(await send({ 'sec-fetch-site': from, origin: 'http://localhost:3000' })).toBe(403);
    expect(await send({})).toBe(403);
  });
});

describe('лог', () => {
  it('сангийн алдаанд хүний мэдээлэл гарахгүй', async () => {
    const phone = '99112233';
    const failed = await db.insert(user).values({ id: 'x', name: phone, email: 'nuuts@test.local' }).then(
      () => db.insert(user).values({ id: 'x', name: phone, email: 'nuuts@test.local' }),
    ).catch((e: unknown) => e);
    expect(String(failed)).toContain(phone);
    expect(errorText(failed)).toMatch(/23505/);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logError('туршилт', new Error('Хадгалж чадсангүй', { cause: failed }));
    const printed = spy.mock.calls.flat().join(' ');
    vi.restoreAllMocks();
    expect(printed).toContain('Хадгалж чадсангүй');
    for (const secret of [phone, 'nuuts@test.local']) {
      expect(errorText(failed)).not.toContain(secret);
      expect(printed).not.toContain(secret);
    }
  });
});

it('60 хоног чимээгүй чатыг устгаж, бүртгэлтэй хүнийхийг зөвхөн цэвэрлэнэ', async () => {
  const u = await makeUser();
  const old = new Date(Date.now() - 61 * 86_400_000);
  const state = { phone: '99112233' };
  await db.insert(messengerThreads).values([
    { psid: 'huuchin', state, updatedAt: old }, { psid: 'burtgeltei', userId: u.id, state, updatedAt: old }, { psid: 'shine', state },
  ]);
  expect(await runJobs('cleanup')).toMatchObject({ cleanup: { ok: true } });
  const rows = await db.select().from(messengerThreads);
  expect(rows.map((r) => [r.psid, r.state]).sort()).toEqual([['burtgeltei', {}], ['shine', state]]);
});
