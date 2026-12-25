import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'ylalt-'));
vi.stubEnv('DATA_DIR', path.relative(process.cwd(), dir));

const { closeDb, useMemoryDb } = await import('@/db');
const { makeToken, readToken } = await import('@/server/env');
const { hit } = await import('@/server/limits');
const { dHash, readLocalPhoto, savePhoto } = await import('@/server/photos');
const { isPrivateAddress, safeFetch } = await import('@/server/safe-fetch');
const { picture } = await import('./helpers');

beforeAll(useMemoryDb);
afterAll(async () => { await closeDb(); rmSync(dir, { recursive: true, force: true }); });

describe('зураг', () => {
  it('3 хэмжээгээр хадгалж, байршлын мэдээллийг нь арилгана', async () => {
    const withGps = await sharp(await picture(1)).withExif({ IFD3: { GPSLatitudeRef: 'N' } }).jpeg().toBuffer();
    const photo = await savePhoto(withGps, { userId: null });
    const file = await readLocalPhoto(`${photo.src}-480.webp`);
    const meta = await sharp(file!).metadata();
    expect(meta).toMatchObject({ width: 480, format: 'webp' });
    expect(meta.exif).toBeUndefined();
  });
  it('зураг биш файл, хавтаснаас гарах оролдлогыг авахгүй', async () => {
    await expect(savePhoto(Buffer.from('<script>'), { userId: null })).rejects.toMatchObject({ status: 415 });
    expect(await readLocalPhoto('../../secret-480.webp')).toBeNull();
    expect(await readLocalPhoto('2026/12/zzz-480.webp')).toBeNull();
  });
  it('жижигрүүлсэн, дахин шахсан ч ижил зургийг танина', async () => {
    const [a, small, b] = [await dHash(await picture(1)), await dHash(await sharp(await picture(1)).resize(640).jpeg({ quality: 40 }).toBuffer()), await dHash(await picture(2))];
    const far = (x: string, y: string) => (BigInt(`0x${x}`) ^ BigInt(`0x${y}`)).toString(2).replaceAll('0', '').length;
    expect(far(a, small)).toBeLessThan(5);
    expect(far(a, b)).toBeGreaterThan(8);
  });
});

it('хязгаар тоолно', async () => {
  const results = await Promise.all(Array.from({ length: 5 }, () => hit('t', 3, 60)));
  expect(results.filter((r) => r.ok)).toHaveLength(3);
});

it('холбоосын гарын үсэг хуурамч, хугацаа дууссан бол хүчингүй', () => {
  const token = makeToken('claim', 'psid:12', 60);
  expect(readToken('claim', token)).toBe('psid:12');
  expect(readToken('other', token)).toBeNull();
  expect(readToken('claim', token.replace(/^./, 'x'))).toBeNull();
  expect(readToken('claim', makeToken('claim', 'psid:12', -1))).toBeNull();
});

it('дотоод сүлжээ рүү хандуулахгүй', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.1', '::1', 'fd00::1', '::ffff:10.0.0.1']) expect(isPrivateAddress(ip), ip).toBe(true);
  for (const ip of ['8.8.8.8', '2606:4700::1111']) expect(isPrivateAddress(ip), ip).toBe(false);
  await expect(safeFetch('http://example.com')).rejects.toThrow('https');
  await expect(safeFetch('https://169.254.169.254/latest')).rejects.toThrow();
  await expect(safeFetch('https://user:pass@example.com')).rejects.toThrow();
});
