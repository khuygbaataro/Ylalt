import { facebookCsv } from '@/server/api/facebook';
import { open, preflight } from '@/server/api/handler';

export const dynamic = 'force-dynamic';

export const GET = open(async ({ query }) => new Response(await facebookCsv(query.get('dealer')), {
  headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'inline; filename="ylalt-facebook.csv"' },
}));
export const OPTIONS = preflight();
