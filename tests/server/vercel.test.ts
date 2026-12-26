import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { picture } from './helpers';

/** Vercel дээр диск рүү бичиж болохгүй, байнга ажиллах процесс байхгүй, хэдэн сервер зэрэг асдаг. */
const dir = mkdtempSync(join(tmpdir(), 'vercel-'));
vi.stubEnv('VERCEL', '1');
vi.stubEnv('DATA_DIR', relative(process.cwd(), dir));
for (const key of ['DATABASE_URL', 'POSTGRES_URL', 'SUPABASE_URL', 'BETTER_AUTH_SECRET', 'CRON_SECRET']) vi.stubEnv(key, '');
const later = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock('next/server', () => ({ after: (run: () => unknown) => later.push(run) }));

const { closeDb, db, useMemoryDb } = await import('@/db');
const { photoFiles, settings, uploads } = await import('@/db/schema');
const { appSecret, connected, isLocal } = await import('@/server/env');
const { JOBS } = await import('@/server/jobs');
const { dropUploads, readLocalPhoto, savePhoto } = await import('@/server/photos');
const { ready } = await import('@/server/ready');

/** Шинэ сервер: санах ойд нь юу ч байхгүй. */
const cold = () => { for (const key of ['__boot', '__secret', '__due']) Reflect.deleteProperty(globalThis, key); later.length = 0; };
const jobs = () => db.select().from(settings).where(eq(settings.key, 'job:import'));

beforeEach(async () => { cold(); await useMemoryDb(); });
afterAll(() => {
  const files = readdirSync(dir);
  rmSync(dir, { recursive: true, force: true });
  expect(files).toEqual([]);
});

it('нэвтрэлтийн нууцаа санд нэг удаа үүсгэнэ, дараагийн сервер түүнийг нь авна', async () => {
  expect(isLocal).toBe(false);
  expect(appSecret).toThrow();
  await ready();
  const secret = appSecret();
  expect(secret).toMatch(/^[0-9a-f]{64}$/);
  cold();
  await Promise.all([ready(), ready()]);
  expect(appSecret()).toBe(secret);
  vi.stubEnv('BETTER_AUTH_SECRET', 'ezniii-tavisan');
  expect(appSecret()).toBe('ezniii-tavisan');
  vi.stubEnv('BETTER_AUTH_SECRET', '');
});

it('давтан ажлыг хариу өгсний дараа, минутад нэг удаа хийнэ', async () => {
  vi.stubEnv('JOBS', 'off');
  await ready();
  await ready();
  expect(later).toHaveLength(1);
  await later[0]();
  expect(await jobs()).toEqual([]);
  expect((globalThis as { __jobs?: { timer?: unknown } }).__jobs?.timer).toBeUndefined();
  vi.stubEnv('JOBS', '');
});

it('сан холбоогүй бол эзэнд юу хийхийг хэлэх тэмдэгтэй алдаа гарна, холбосны дараа өөрөө сэргэнэ', async () => {
  await closeDb();
  await expect(ready()).rejects.toMatchObject({ digest: 'NO_DATABASE' });
  await useMemoryDb();
  await expect(ready()).resolves.toBeUndefined();
});

it('зургийг дискэнд биш санд хадгална, устгана', async () => {
  const { src } = await savePhoto(await picture(3), { userId: null });
  expect(await db.select({ width: photoFiles.width }).from(photoFiles)).toHaveLength(3);
  const { GET } = await import('@/app/media/[...file]/route');
  const get = (name: string) => GET(new Request(`http://localhost/media/${name}`), { params: Promise.resolve({ file: name.split('/') }) });
  const photo = await get(`${src}-480.webp`);
  expect(photo.status).toBe(200);
  expect(photo.headers.get('cache-control')).toContain('s-maxage=');
  expect(Buffer.from(await photo.arrayBuffer()).subarray(8, 12).toString()).toBe('WEBP');
  expect((await get(`${src}-481.webp`)).status).toBe(404);
  await dropUploads(eq(uploads.key, src));
  expect(await readLocalPhoto(`${src}-480.webp`)).toBeNull();
  expect(await db.select().from(photoFiles)).toEqual([]);
});

it('/api/cron түлхүүргүй ажиллах ч юу хийснээ хэлэхгүй, түлхүүр тавьбал шаардана', async () => {
  // Бүх ажлыг саяхан хийсэн гэж тэмдэглэнэ: тест гадагш хүсэлт явуулахгүй.
  await db.insert(settings).values(JOBS.map((j) => ({ key: `job:${j.name}`, value: {} })));
  const { GET } = await import('@/app/api/cron/route');
  const ask = () => GET(new Request('http://localhost/api/cron'));
  expect(await (await ask()).json()).toEqual({ ok: true });
  vi.stubEnv('CRON_SECRET', 'test-cron');
  expect((await ask()).status).toBe(401);
  vi.stubEnv('CRON_SECRET', '');
});

it('энэ компьютерт зориулсан тохиргоо Vercel дээр үйлчлэхгүй', async () => {
  vi.stubEnv('CLAUDE_LOGIN', '1');
  for (const key of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']) vi.stubEnv(key, '');
  expect(connected.claude()).toBe(false);
  const address = async (own: string) => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', own);
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'ylalt.vercel.app');
    vi.resetModules();
    return (await import('../../next.config')).default.env?.NEXT_PUBLIC_SITE_URL;
  };
  expect(await address('')).toBe('https://ylalt.vercel.app');
  expect(await address('http://localhost:3000')).toBe('https://ylalt.vercel.app');
  expect(await address('https://ylalt.mn')).toBe('https://ylalt.mn');
});
