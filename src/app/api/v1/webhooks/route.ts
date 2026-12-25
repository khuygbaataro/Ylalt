import { body, keyed, preflight } from '@/server/api/handler';
import { createHook, listHooks } from '@/server/api/hooks';
import { webhookBody } from '@/server/api/schema';

export const dynamic = 'force-dynamic';

export const GET = keyed('read', async ({ actor }) => ({ data: await listHooks(actor.id) }));
export const POST = keyed('write', async ({ req, actor }) => Response.json(await createHook(actor.id, await body(req, webhookBody)), { status: 201 }));
export const OPTIONS = preflight();
