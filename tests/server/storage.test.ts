import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { picture } from './helpers';

/** Supabase Storage-ийн REST хаягуудыг баримтынх нь дагуу дуурайсан сервер. */
const KEY = 'sb_secret_tuhain-tulhuur';
const cloud = { bucket: false, files: new Map<string, Buffer>(), down: 0, oldErrors: false };
const server = createServer((req, res) => {
  const parts: Buffer[] = [];
  req.on('data', (d: Buffer) => parts.push(d)).on('end', () => {
    const body = Buffer.concat(parts);
    const send = (status: number, data: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    const fail = (status: number, code: string) => (cloud.oldErrors ? send(400, { statusCode: String(status), error: code, message: code }) : send(status, { code, message: code }));
    const [, name] = /^\/storage\/v1\/object\/zurag(?:\/(.+))?$/.exec(req.url!) ?? [];
    if (cloud.down) return fail(cloud.down, 'SlowDown');
    if (req.headers.apikey !== KEY || req.headers.authorization !== `Bearer ${KEY}` || /mozilla/i.test(req.headers['user-agent'] ?? '')) return fail(401, 'InvalidJWT');
    if (req.url === '/storage/v1/bucket') {
      if (cloud.bucket) return fail(409, 'BucketAlreadyExists');
      cloud.bucket = true;
      expect(JSON.parse(body.toString())).toMatchObject({ id: 'zurag', public: false });
      return send(200, { name: 'zurag' });
    }
    if (!cloud.bucket) return fail(404, 'NoSuchBucket');
    if (req.method === 'POST') { cloud.files.set(name, body); return send(200, { Key: `zurag/${name}` }); }
    if (req.method === 'DELETE') return send(200, (JSON.parse(body.toString()).prefixes as string[]).filter((p) => cloud.files.delete(p)).map((p) => ({ name: p })));
    const file = cloud.files.get(name);
    return file ? res.writeHead(200, { 'content-type': 'image/webp' }).end(file) : fail(404, 'NoSuchKey');
  });
});
await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });

vi.stubEnv('VERCEL', '1');
vi.stubEnv('SUPABASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
vi.stubEnv('SUPABASE_SECRET_KEY', KEY);
vi.stubEnv('CLOUDINARY_API_KEY', '');

const { db, useMemoryDb } = await import('@/db');
const { photoFiles, uploads } = await import('@/db/schema');
const { dropUploads, savePhoto } = await import('@/server/photos');
const { GET } = await import('@/app/media/[...file]/route');
const get = (name: string) => GET(new Request(`http://localhost/media/${name}`), { params: Promise.resolve({ file: name.split('/') }) });
const save = async (n: number) => (await savePhoto(await picture(n), { userId: null })).src;
const drop = (src: string) => dropUploads(eq(uploads.key, src));
const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

beforeEach(async () => { Object.assign(cloud, { bucket: false, files: new Map(), down: 0, oldErrors: false }); logged.mockClear(); await useMemoryDb(); });
afterEach(() => { expect(JSON.stringify(logged.mock.calls)).not.toContain(KEY); });
afterAll(() => new Promise((ok) => { server.close(ok); }));

it.each([false, true])('зургийг Supabase-д хадгалж, өөрийн хаягаар үзүүлнэ, устгана (хуучин хэлбэрийн алдаа: %s)', async (oldErrors) => {
  cloud.oldErrors = oldErrors;
  // Сав нь үүсээгүй байхад хоёр зураг зэрэг орно.
  const [src] = await Promise.all([save(1), save(2)]);
  expect([...cloud.files.keys()].filter((k) => k.startsWith(src)).sort()).toEqual([`${src}-1600.webp`, `${src}-480.webp`, `${src}-960.webp`]);
  expect(cloud.files.size).toBe(6);
  expect(await db.$count(photoFiles)).toBe(0);
  const photo = await get(`${src}-480.webp`);
  expect(photo.status).toBe(200);
  expect(Buffer.from(await photo.arrayBuffer())).toEqual(cloud.files.get(`${src}-480.webp`));
  expect((await get(`${src}-960.jpg`)).headers.get('content-type')).toBe('image/jpeg');
  expect((await get('2026/12/00000000000000000000-480.webp')).status).toBe(404);
  expect(await drop(src)).toBe(1);
  expect(cloud.files.size).toBe(3);
  expect((await get(`${src}-480.webp`)).status).toBe(404);
  expect(logged).not.toHaveBeenCalled();
});

it.each([402, 503])('файлын сан ажиллахгүй үед ч (%s) зураг орж, харагдана', async (status) => {
  const before = await save(1);
  cloud.down = status;
  const src = await save(2);
  expect(await db.$count(photoFiles, eq(photoFiles.key, src))).toBe(3);
  expect(logged).toHaveBeenCalledTimes(1);
  expect((await get(`${src}-480.webp`)).status).toBe(200);
  // Түр уншигдахгүй зургийг «байхгүй» гэж хэлэхгүй: Vercel, browser тэр хариуг хадгалчихна.
  await expect(get(`${before}-480.webp`)).rejects.toThrow('Supabase Storage GET');
  // Устгаж чадаагүйг маргааш дахин оролдоно.
  expect(await drop(before)).toBe(0);
  cloud.down = 0;
  expect(await drop(before)).toBe(1);
  expect(await drop(src)).toBe(1);
  expect([cloud.files.size, await db.$count(photoFiles), await db.$count(uploads)]).toEqual([0, 0, 0]);
});
