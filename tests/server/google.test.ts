import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => {
  Object.assign(process.env, {
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000', BETTER_AUTH_SECRET: 'zuvhun-testiin-nuuts-ug-0123456789', ADMIN_EMAILS: 'Ezen@test.local',
    GOOGLE_CLIENT_ID: 'turshilt.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'turshiltiin-nuuts',
  });
  return new Map<string, string>();
});

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }), cookies: async () => jar }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw Object.assign(new Error('redirect'), { to }); } }));

import { GET, POST } from '@/app/api/auth/[...all]/route';
import { googleLogin, testLogin } from '@/app/nevtreh/actions';
import { closeDb, db, useMemoryDb } from '@/db';
import { account, session, user } from '@/db/schema';
import { payMethods } from '@/server/orders';

type Person = { sub: string; email: string; email_verified?: boolean; name?: string };
const BOLD: Person = { sub: '1', email: 'bold@test.local', email_verified: true, name: 'Болд' };

beforeAll(useMemoryDb);
afterAll(closeDb);
beforeEach(() => { jar.clear(); vi.restoreAllMocks(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

/** Товч дарсан хүнийг Google руу явуулж байгаа хаяг. */
async function press(next: string): Promise<URL> {
  const form = new FormData();
  form.set('next', next);
  const url = new URL(await googleLogin(form).then(() => '', (e: { to: string }) => e.to));
  // Next-ийн cookie-г гадуур нь дуурайна: нэвтрэлтийг эхлүүлсэн browser-т л байдаг гарын үсэгтэй state.
  const state = url.searchParams.get('state')!;
  jar.set('better-auth.state', `${state}.${createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(state).digest('base64')}`);
  return url;
}

/** Google-ээс буцаж ирэх. Жинхэнэ Google руу хүсэлт явахгүй. */
async function back(query: Record<string, string>, person: Person | null = BOLD, cookies = jar) {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  vi.stubGlobal('fetch', vi.fn(async (url: RequestInfo | URL) => {
    expect(String(url instanceof Request ? url.url : url)).toBe('https://oauth2.googleapis.com/token');
    return person
      ? Response.json({ access_token: 'google-token-1', token_type: 'Bearer', expires_in: 3599, scope: 'openid email profile', id_token: `${part({ alg: 'RS256' })}.${part({ iss: 'https://accounts.google.com', ...person })}.x` })
      : Response.json({ error: 'invalid_client', error_description: 'Unauthorized' }, { status: 401 });
  }));
  const cookie = [...cookies].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  const res = await GET(new Request(`http://localhost:3000/api/auth/callback/google?${new URLSearchParams(query)}`, { headers: { cookie, 'x-forwarded-for': '203.0.113.7' } }));
  vi.unstubAllGlobals();
  return { status: res.status, to: res.headers.get('location'), signedIn: /session_token=[^;]/.test(res.headers.get('set-cookie') ?? '') };
}

const login = async (person: Person | null, next = '/zar-oruulah') => back({ code: 'x', state: (await press(next)).searchParams.get('state')! }, person);
const row = async (email: string) => (await db.select().from(user).where(eq(user.email, email)))[0];

describe('Google-ээр нэвтрэх', () => {
  it('Google руу зөв хаяг, зөвхөн нэр ба имэйлийн эрхтэй явуулна', async () => {
    const url = await press('/zar-oruulah');
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'turshilt.apps.googleusercontent.com', redirect_uri: 'http://localhost:3000/api/auth/callback/google',
      response_type: 'code', prompt: 'select_account', code_challenge_method: 'S256',
    });
    expect(url.searchParams.get('scope')!.split(' ').sort()).toEqual(['email', 'openid', 'profile']);
  });

  it('шинэ хүн бүртгэгдээд явж байсан хуудсандаа буцна, дахин ороход давхар бүртгэл үүсэхгүй', async () => {
    for (let i = 0; i < 2; i++) expect(await login(BOLD, '/mashin?car=toyota.prius')).toEqual({ status: 302, to: '/mashin?car=toyota.prius', signedIn: true });
    expect(await db.select().from(user)).toMatchObject([{ name: 'Болд', email: BOLD.email, emailVerified: true, role: 'user' }]);
    const accounts = await db.select().from(account);
    expect(accounts).toMatchObject([{ providerId: 'google' }]);
    // Google-ийн түлхүүр санд ил бичигдэхгүй.
    expect(JSON.stringify(accounts)).not.toContain('google-token-1');
  });

  it('ADMIN_EMAILS-д байгаа, Google баталсан хаяг л админ болно', async () => {
    await login({ sub: '2', email: 'ezen@test.local', email_verified: true, name: 'Эзэн' });
    expect((await row('ezen@test.local')).role).toBe('admin');
    await db.delete(user).where(eq(user.email, 'ezen@test.local'));
    await login({ sub: '3', email: 'ezen@test.local', email_verified: false, name: 'Хуурамч' });
    expect((await row('ezen@test.local'))?.role ?? 'user').toBe('user');
  });

  it('хаагдсан хүн орохгүй, шалтгаанаа харна', async () => {
    await db.update(user).set({ banned: true }).where(eq(user.email, BOLD.email));
    await db.delete(session);
    expect(await login(BOLD, '/minii')).toEqual({ status: 302, to: expect.stringMatching(/^\/nevtreh\?next=%2Fminii&error=BANNED/), signedIn: false });
    expect(await db.select().from(session)).toEqual([]);
    await db.update(user).set({ banned: false }).where(eq(user.email, BOLD.email));
  });

  it('цуцалсан, түлхүүр буруу үед нэвтрэх хуудсандаа буцаж, явах газраа мартахгүй', async () => {
    const state = (await press('/zar-oruulah?id=5')).searchParams.get('state')!;
    expect((await back({ error: 'access_denied', state })).to).toBe('/nevtreh?next=%2Fzar-oruulah%3Fid%3D5&error=access_denied');
    expect((await login(null)).to).toMatch(/^\/nevtreh\?next=%2Fzar-oruulah&error=invalid_code/);
  });

  it('хугацаа дууссан, өөр хүний эхлүүлсэн нэвтрэлт англи алдаа биш, нэвтрэх хуудас гаргана', async () => {
    expect((await back({ code: 'x', state: 'baihgui' })).to).toBe('/nevtreh?error=state_mismatch');
    expect((await back({ code: 'x' })).to).toBe('/nevtreh?error=state_not_found');
    const state = (await press('/minii')).searchParams.get('state')!;
    expect(await back({ code: 'x', state }, BOLD, new Map())).toMatchObject({ to: expect.stringMatching(/^\/nevtreh\?.*error=state_mismatch/), signedIn: false });
  });

  it('Google дээр нууц үгээ бичиж, утсаараа баталгаажуулахад 10 минутын зай өгнө', async () => {
    const res = await POST(new Request('http://localhost:3000/api/auth/sign-in/social', {
      method: 'POST', body: JSON.stringify({ provider: 'google', callbackURL: '/minii' }), headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
    }));
    expect(res.headers.get('set-cookie')).toMatch(/better-auth\.state=[^;]+; Max-Age=600;/);
  });

  it('Google холбосны дараа туршилтын нэвтрэлт хаагдана, туршилтын төлбөр локалд үлдэнэ', async () => {
    const form = new FormData();
    form.set('role', 'admin');
    await expect(testLogin(form)).rejects.toMatchObject({ status: 403 });
    const signUp = await POST(new Request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST', body: JSON.stringify({ email: 'a@test.local', password: 'zuvhun-test-1234', name: 'А' }), headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
    }));
    expect(signUp.status).toBe(400);
    expect(payMethods()).toContain('test');
  });
});
