import sharp from 'sharp';
import { db } from '@/db';
import { uploads, user, type User } from '@/db/schema';
import type { ListingInput } from '@/domain/listing-input';

let n = 0;

export async function makeUser(values: Partial<typeof user.$inferInsert> = {}): Promise<User> {
  const id = values.id ?? `u${++n}`;
  const [row] = await db.insert(user).values({ id, name: 'Тест', email: `${id}@test.local`, ...values }).returning();
  return row;
}

/** Файлгүйгээр зөвхөн бүртгэл: зургийн хурууны хээг өөрөө өгч болно. */
export async function makePhotos(userId: string, count = 3, hash?: string) {
  const rows = await db
    .insert(uploads)
    .values(Array.from({ length: count }, () => ({
      key: `2026/12/${String(++n).padStart(20, '0')}`, userId, width: 1200, height: 900, bytes: 1000,
      hash: hash ?? (BigInt.asUintN(64, BigInt(++n) * 0x9e3779b97f4a7c15n)).toString(16).padStart(16, '0'),
    })))
    .returning();
  return rows.map((r) => ({ src: r.key, w: r.width, h: r.height }));
}

export const car = (values: Partial<ListingInput> = {}): Omit<ListingInput, 'photos'> & { photos: ListingInput['photos'] } => ({
  brand: 'Toyota', model: 'Prius 41', year: 2012, importYear: 2026, price: 23_800_000, negotiable: false, barter: false, mileage: 180_000,
  fuel: 'hybrid', gearbox: 'automatic', drive: 'fwd', steering: 'right', body: 'wagon', color: 'black', interior: null,
  engineCc: 1800, seats: null, plate: 'not_registered', plateRegion: null, leasing: [], downPercent: null, features: ['camera'], description: '',
  video: null, photos: [], aimag: 'ub', district: 'bzd', contactName: 'Бат', phone: '99112233', refCode: null, ...values,
});

/** Дотроо зурагтай жинхэнэ JPG. Утга бүрд өөр зураг гарна. */
export function picture(seed: number, width = 1200, height = 900): Promise<Buffer> {
  const bars = Array.from({ length: 12 }, (_, i) =>
    `<rect x="${i * 100}" y="0" width="100" height="900" fill="hsl(${(seed * 47 + i * 31) % 360} 60% ${20 + ((seed * 13 + i * i * 7) % 60)}%)"/>`);
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">${bars.join('')}</svg>`))
    .resize(width, height).jpeg().toBuffer();
}
