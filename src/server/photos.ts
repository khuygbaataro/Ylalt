import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { and, desc, eq, inArray, isNull, lt, sql, type SQL } from 'drizzle-orm';
import sharp from 'sharp';
import { db } from '@/db';
import { dealers, listings, messengerThreads, photoFiles, uploads, type Photo } from '@/db/schema';
import { PHOTO_WIDTHS } from '@/lib/listing';
import { connected, dataDir, onVercel } from './env';
import { AppError } from './errors';
import { logError } from './log';
import { deleteFiles, getFile, putFiles } from './storage';

/**
 * Зураг хадгалах. Утасны зургийг босгож, байршил (GPS) зэрэг нууц мэдээллийг нь арилгаж,
 * 3 хэмжээгээр webp болгоно. Cloudinary, эсвэл Supabase-ийн файлын сан холбосон бол тийш, үгүй бол
 * .data/uploads руу (Vercel дээр өгөгдлийн санд).
 */

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const uploadsDir = path.join(dataDir, 'uploads');
const KEY = /^\d{4}\/\d{2}\/[a-z0-9]{20}$/;
const nameOf = (key: string, width: number) => `${key}-${width}.webp`;
const fileOf = (key: string, width: number) => path.join(uploadsDir, nameOf(key, width));

export async function savePhoto(file: Buffer, owner: { userId: string | null }): Promise<Photo & { src: string }> {
  if (!file.length || file.length > MAX_UPLOAD_BYTES) throw new AppError('Зураг 20 МБ-аас бага байна.', 413);
  let image: Buffer;
  let size: { width: number; height: number };
  try {
    // Метадатыг (GPS, утасны загвар) sharp өөрөө хаядаг.
    const out = await sharp(file, { limitInputPixels: 80_000_000, failOn: 'error' })
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer({ resolveWithObject: true });
    image = out.data;
    size = { width: out.info.width, height: out.info.height };
  } catch {
    throw new AppError('Энэ зургийг нээж чадсангүй. JPG эсвэл PNG зураг оруулна уу.', 415);
  }
  if (size.width < 200 || size.height < 200) throw new AppError('Зураг хэт жижиг байна.', 415);

  const src = connected.cloudinary() ? await toCloudinary(image) : await keep(image);
  await db.insert(uploads).values({
    key: src, userId: owner.userId, width: size.width, height: size.height, bytes: image.length, hash: await dHash(image),
  });
  return { src, w: size.width, h: size.height };
}

async function keep(image: Buffer): Promise<string> {
  const key = `${new Date().toISOString().slice(0, 7).replace('-', '/')}/${randomBytes(10).toString('hex')}`;
  const files = await Promise.all(PHOTO_WIDTHS.map(async (width) => (
    { key, width, data: await sharp(image).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer() })));
  if (connected.supabase()) {
    try {
      await putFiles(files.map((f) => ({ name: nameOf(key, f.width), data: f.data })));
      return key;
    } catch (e) {
      // Файлын сан дүүрсэн, түр ажиллахгүй үед ч зураг нэмэх зогсохгүй.
      logError('storage', e);
    }
  }
  if (onVercel) {
    await db.insert(photoFiles).values(files);
  } else {
    await mkdir(path.dirname(path.join(uploadsDir, key)), { recursive: true });
    await Promise.all(files.map((f) => writeFile(fileOf(key, f.width), f.data)));
  }
  return key;
}

/** Cloudinary-ийн дуудлага. Гарын үсэгт талбарууд цагаан толгойн дарааллаар орно, файл өөрөө орохгүй. */
async function cloudinary(what: 'upload' | 'destroy', values: Record<string, string>, file?: Blob): Promise<Record<string, unknown>> {
  const fields: Record<string, string> = { ...values, timestamp: String(Math.floor(Date.now() / 1000)) };
  const text = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('&');
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  form.set('api_key', process.env.CLOUDINARY_API_KEY!);
  form.set('signature', createHash('sha1').update(text + process.env.CLOUDINARY_API_SECRET).digest('hex'));
  if (file) form.set('file', file);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/${what}`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new AppError('Зураг хадгалж чадсангүй. Дахин оролдоно уу.', 502);
  return (await res.json()) as Record<string, unknown>;
}

const toCloudinary = async (image: Buffer): Promise<string> =>
  String((await cloudinary('upload', { folder: 'ylalt' }, new Blob([new Uint8Array(image)], { type: 'image/webp' }))).secure_url);

/** Хадгалсан файлыг устгана. Чадаагүй бол false: сангийн мөр нь үлдэж, маргаашийн цэвэрлэгээ дахин оролдоно. */
async function removeFiles(key: string): Promise<boolean> {
  try {
    if (KEY.test(key)) {
      if (connected.supabase()) await deleteFiles(PHOTO_WIDTHS.map((w) => nameOf(key, w)));
      if (onVercel) await db.delete(photoFiles).where(eq(photoFiles.key, key));
      else await Promise.all(PHOTO_WIDTHS.map((w) => rm(fileOf(key, w), { force: true })));
      return true;
    }
    const [, cloud, id] = /^https:\/\/res\.cloudinary\.com\/([^/]+)\/image\/upload\/(?:v\d+\/)?(ylalt\/[\w-]+)\.\w+$/.exec(key) ?? [];
    if (!id) return true; // Биднийх биш хаяг: устгах файл байхгүй.
    if (!connected.cloudinary() || cloud !== process.env.CLOUDINARY_CLOUD_NAME) return false;
    const { result } = await cloudinary('destroy', { public_id: id, invalidate: 'true' });
    return result === 'ok' || result === 'not found';
  } catch {
    return false;
  }
}

/** Зургийн хурууны хээ: 9×8 саарал зургийн хөрш цэгүүдийн гэрлийн зөрүү, 64 бит. */
export async function dHash(image: Buffer): Promise<string> {
  const px = await sharp(image).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) bits = (bits << 1n) | (px[y * 9 + x] > px[y * 9 + x + 1] ? 1n : 0n);
  }
  return bits.toString(16).padStart(16, '0');
}

/** /media/2026/12/ab12…-960.webp. Файлын сан холбохоос өмнөх, түүнийг ажиллахгүй байхад орсон зураг өөрт нь бий. */
export async function readLocalPhoto(name: string): Promise<Buffer | null> {
  const [, key = '', size] = /^(.+)-(\d+)\.webp$/.exec(name) ?? [];
  const width = Number(size);
  if (!KEY.test(key) || !(PHOTO_WIDTHS as readonly number[]).includes(width)) return null;
  const own = onVercel
    ? (await db.select({ data: photoFiles.data }).from(photoFiles).where(and(eq(photoFiles.key, key), eq(photoFiles.width, width))))[0]?.data
    : await readFile(fileOf(key, width)).catch(() => null);
  return own ?? (connected.supabase() ? getFile(name) : null);
}

/** Зар, чатын ноорог, дилерийн хуудас аль нь ч ашиглаагүй. Нэг зургийг хоёр зар (дилерийн хамт олон, feed) хуваалцаж болдог. */
const unused = and(
  sql`not exists (select 1 from ${listings} l, jsonb_array_elements(l.photos) p where p->>'src' = ${uploads.key})`,
  sql`not exists (select 1 from ${messengerThreads} t, jsonb_path_query(t.state, 'lax $.photos[*].src') p where p #>> '{}' = ${uploads.key})`,
  sql`not exists (select 1 from ${dealers} d where d.logo = ${uploads.key} or d.cover = ${uploads.key})`,
);

/** Хэрэггүй болсон зургийг файлтай нь устгана. */
export async function dropUploads(which: SQL | undefined): Promise<number> {
  const rows = await db.select({ key: uploads.key }).from(uploads).where(and(which, unused)).orderBy(desc(uploads.id)).limit(2000);
  let gone = 0;
  for (let i = 0; i < rows.length; i += 10) {
    const part = await Promise.all(rows.slice(i, i + 10).map(async ({ key }) => ((await removeFiles(key)) ? key : null)));
    const keys = part.filter((k) => k !== null);
    if (keys.length) await db.delete(uploads).where(inArray(uploads.key, keys));
    gone += keys.length;
  }
  return gone;
}

/** Маягтад оруулаад зар болгоогүй орхисон зургийг 2 хоногийн дараа устгана. */
export const cleanUploads = (): Promise<number> =>
  dropUploads(and(isNull(uploads.listingId), lt(uploads.createdAt, new Date(Date.now() - 2 * 86_400_000))));

export const photoOf = (key: string) => db.select().from(uploads).where(eq(uploads.key, key));
