import 'server-only';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { uploads, type Photo } from '@/db/schema';
import { MAX_UPLOAD_BYTES, savePhoto } from './photos';
import { safeFetch } from './safe-fetch';

const AT_ONCE = 4;
/** Импортод нээгдээгүй хаяг: 15 минут тутам дахин оролдож, бусад машиныг хүлээлгэхгүй. */
const dead = new Map<string, number>();
const DEAD_FOR = 6 * 3_600_000;

/**
 * Өөр системийн зургийг татаж өөртөө хадгална. Нэг хаягийг дахин татахгүй. Нээгдээгүй зургийг алгасна.
 * until өгвөл (импорт) тэр цагаас хойш шинээр татахгүй, зөвхөн байгааг нь буцаана.
 */
export async function storeRemotePhotos(urls: readonly string[], userId: string | null = null, until?: number): Promise<Photo[]> {
  const one = async (url: string): Promise<Photo | null> => {
    const [known] = await db.select().from(uploads)
      .where(and(eq(uploads.sourceUrl, url), userId ? eq(uploads.userId, userId) : isNull(uploads.userId))).limit(1);
    if (known) return { src: known.key, w: known.width, h: known.height };
    if (until && (Date.now() >= until || (dead.get(url) ?? 0) > Date.now())) return null;
    try {
      const res = await safeFetch(url, { timeoutMs: until ? 10_000 : 20_000, maxBytes: MAX_UPLOAD_BYTES });
      if (res.status !== 200) throw new Error(String(res.status));
      const photo = await savePhoto(res.body, { userId });
      await db.update(uploads).set({ sourceUrl: url }).where(eq(uploads.key, photo.src));
      return photo;
    } catch {
      // Нэг зураг эвдэрсэн ч бусдыг нь үргэлжлүүлнэ.
      if (until) {
        if (dead.size > 20_000) dead.clear();
        dead.set(url, Date.now() + DEAD_FOR);
      }
      return null;
    }
  };
  const list = [...new Set(urls)];
  const out: Photo[] = [];
  for (let i = 0; i < list.length; i += AT_ONCE) {
    out.push(...(await Promise.all(list.slice(i, i + AT_ONCE).map(one))).filter((p) => p !== null));
  }
  return out;
}
