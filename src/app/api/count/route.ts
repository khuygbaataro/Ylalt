import { parseFilters } from '@/domain/filters';
import { route } from '@/server/http';
import { limit } from '@/server/limits';
import { countListings } from '@/server/listings/search';
import { markOf } from '@/server/client';

export const dynamic = 'force-dynamic';

/** Шүүлтүүрийн товчин дээрх "34 зар харуулах". */
export const GET = route(async (req) => {
  await limit(`count:${markOf(req.headers)}`, 240, 60);
  return { count: await countListings(parseFilters(new URL(req.url).searchParams)) };
});
