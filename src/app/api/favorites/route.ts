import { z } from 'zod';
import { addFavorites, setFavorite } from '@/server/favorites';
import { readJson, route } from '@/server/http';
import { limit } from '@/server/limits';
import { needUser } from '@/server/session';

const id = z.int32().positive();

export const POST = route(async (req) => {
  const u = await needUser();
  await limit(`fav:${u.id}`, 120, 60);
  const { listing, on } = await readJson(req, z.object({ listing: id, on: z.boolean() }), 1000);
  await setFavorite(u.id, listing, on);
});

/** Нэвтэрсний дараа: төхөөрөмж дээрхийг бүртгэлтэй нь нэгтгэнэ. */
export const PUT = route(async (req) => {
  const u = await needUser();
  const { ids } = await readJson(req, z.object({ ids: z.array(id).max(200) }), 5000);
  return { ids: await addFavorites(u.id, ids) };
});
