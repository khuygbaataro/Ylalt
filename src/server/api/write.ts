import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { listings, uploads, type Photo } from '@/db/schema';
import { AppError } from '../errors';
import { limit } from '../limits';
import { createListing, ownListing, publishListing, setListingState, updateListing, type Actor } from '../listings/service';
import { savePhoto } from '../photos';
import { storeRemotePhotos } from '../remote-photos';
import { photoLink } from './public';
import { onePublic } from './read';
import type { CreateBody, OwnListing, patchBody, photoOut } from './schema';
import type { z } from 'zod';

/** Бичих үйлдлүүд. Зар өөрчлөх дүрэм бүгд service.ts-д, энд зөвхөн гадны хэлбэрээс хөрвүүлнэ. */

const DAY = 86_400;
const photoQuota = (a: Actor) => limit(`api:photo:${a.id}`, 2000, DAY);

/** Гадны холбоосыг татаж хадгална, өөрийнх нь src-г сангаас олно. Нэг нь ч болохгүй бол аль нь болохыг хэлнэ. */
async function photosOf(actor: Actor, sources: string[], already: Photo[] = [], ownerId: string | null = actor.id): Promise<Photo[]> {
  const known = new Map(already.map((p) => [p.src, p]));
  const fail = (s: string) => new AppError(`Зургийг авч чадсангүй: ${s}`, 422, { photos: `Нээгдсэнгүй: ${s}` });
  const one = async (s: string): Promise<Photo> => {
    if (known.has(s)) return known.get(s)!;
    const [own] = await db.select().from(uploads).where(and(eq(uploads.key, s), eq(uploads.userId, actor.id)));
    if (own) return { src: own.key, w: own.width, h: own.height };
    if (!/^https?:\/\//i.test(s)) throw fail(s);
    await photoQuota(actor);
    const [saved] = await storeRemotePhotos([s], ownerId);
    if (!saved) throw fail(s);
    return saved;
  };
  const list = [...new Set(sources)];
  const out: Photo[] = [];
  for (let i = 0; i < list.length; i += 4) out.push(...(await Promise.all(list.slice(i, i + 4).map(one))));
  return out;
}

export async function createByApi(actor: Actor, owner: { name: string; phone: string | null }, input: CreateBody): Promise<{ listing: OwnListing; created: boolean }> {
  const { external_id: ext, photos, ...rest } = input;
  // Давтан илгээлтэд зургийг дахин татахгүй.
  const [old] = ext ? await db.select({ id: listings.id }).from(listings)
    .where(and(eq(listings.userId, actor.id), eq(listings.source, 'api'), eq(listings.externalId, ext))) : [];
  if (old) return { listing: (await onePublic(old.id, actor)) as OwnListing, created: false };
  await limit(`api:create:${actor.id}`, 500, DAY);
  const phone = rest.phone ?? owner.phone;
  const row = await createListing({ userId: actor.id, dealerId: actor.dealerId }, {
    ...rest, contactName: rest.contactName ?? owner.name, ...(phone && { phone }), photos: await photosOf(actor, photos ?? []) as { src: string }[],
  }, 'api', ext ?? null);
  return { listing: (await onePublic(row.id, actor)) as OwnListing, created: true };
}

export async function patchByApi(actor: Actor, id: number, { photos, ...patch }: z.output<typeof patchBody>): Promise<OwnListing> {
  const before = await ownListing(actor, id);
  await updateListing(actor, id, { ...patch, ...(photos && { photos: await photosOf(actor, photos, before.photos, before.userId ?? actor.id) as { src: string }[] }) });
  return (await onePublic(id, actor)) as OwnListing;
}

export const ACTIONS = ['publish', 'sold', 'archive', 'renew'] as const;

export async function actByApi(actor: Actor, id: number, action: (typeof ACTIONS)[number], consent: boolean): Promise<OwnListing> {
  if (action === 'publish') {
    // Утсаа нийтлэхийг зөвхөн тухайн хүн өөрөө зөвшөөрнө: хамт ажилладаг хүн нь орлож чадахгүй.
    const { userId } = await ownListing(actor, id);
    await publishListing(actor, id, { consent: consent && userId === actor.id });
  } else await setListingState(actor, id, action);
  return (await onePublic(id, actor)) as OwnListing;
}

export async function photoByApi(actor: Actor, from: Buffer | string): Promise<z.output<typeof photoOut>> {
  if (typeof from !== 'string') {
    await photoQuota(actor);
    const p = await savePhoto(from, { userId: actor.id });
    return { src: p.src, url: photoLink(p.src), width: p.w!, height: p.h! };
  }
  if (!/^https?:\/\//i.test(from)) throw new AppError('url: https хаяг байна', 422, { url: 'https хаяг байна' });
  const [p] = await photosOf(actor, [from]);
  return { src: p.src, url: photoLink(p.src), width: p.w!, height: p.h! };
}
