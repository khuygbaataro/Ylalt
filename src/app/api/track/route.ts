import { z } from 'zod';
import { visitorOf } from '@/server/client';
import { readJson, route } from '@/server/http';
import { isBot, toSource, track } from '@/server/stats';

const body = z.object({ id: z.int32().positive(), source: z.string().max(20) });

/** Зарын үзэлт. Хаанаас ирснийг нь (Facebook, Google…) VIP тайланд харуулна. */
export const POST = route(async (req) => {
  const { id, source } = await readJson(req, body, 1000);
  if (isBot(req.headers.get('user-agent'))) return { counted: false };
  return { counted: await track('views', id, visitorOf(req.headers), toSource(source)) };
});
