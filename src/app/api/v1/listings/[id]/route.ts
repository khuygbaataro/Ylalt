import { body, idOf, keyed, open, preflight } from '@/server/api/handler';
import { onePublic } from '@/server/api/read';
import { patchBody } from '@/server/api/schema';
import { patchByApi } from '@/server/api/write';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const GET = open<{ id: string }>(({ params, actor }) => onePublic(idOf(params.id), actor));
export const PATCH = keyed<{ id: string }>('write', async ({ req, params, actor }) => patchByApi(actor, idOf(params.id), await body(req, patchBody)));
export const OPTIONS = preflight();
