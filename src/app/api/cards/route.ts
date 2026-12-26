import { route } from '@/server/http';
import { limit } from '@/server/limits';
import { cardsByIds } from '@/server/listings/search';
import { visitorOf } from '@/server/client';

export const dynamic = 'force-dynamic';

/** Төхөөрөмж дээр хадгалсан дугааруудын картыг өгнө. */
export const GET = route(async (req) => {
  await limit(`cards:${visitorOf(req.headers)}`, 120, 60);
  const ids = (new URL(req.url).searchParams.get('ids') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return { cards: await cardsByIds(ids) };
});
