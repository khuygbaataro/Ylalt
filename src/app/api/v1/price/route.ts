import { check, open, preflight } from '@/server/api/handler';
import { priceOf } from '@/server/api/read';
import { priceQuery } from '@/server/api/schema';

export const dynamic = 'force-dynamic';

export const GET = open(({ query }) => priceOf(check(priceQuery, Object.fromEntries(query))));
export const OPTIONS = preflight();
