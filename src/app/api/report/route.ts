import { z } from 'zod';
import { db } from '@/db';
import { reports } from '@/db/schema';
import { REPORT_REASONS, valuesOf } from '@/domain/options';
import { cleanText } from '@/domain/text';
import { markOf } from '@/server/client';
import { notFound } from '@/server/errors';
import { readJson, route } from '@/server/http';
import { limit } from '@/server/limits';
import { getListing } from '@/server/listings/service';
import { getUser } from '@/server/session';

const body = z.object({ listing: z.int32().positive(), reason: z.enum(valuesOf(REPORT_REASONS)), note: z.string().max(1000).default('') });

export const POST = route(async (req) => {
  const { listing, reason, note } = await readJson(req, body, 5000);
  await limit(`report:${markOf(req.headers)}`, 10, 3600);
  if (!(await getListing(listing))) throw notFound('Зар олдсонгүй.');
  await db.insert(reports).values({ listingId: listing, userId: (await getUser())?.id ?? null, reason, note: cleanText(note, 1000) });
});
