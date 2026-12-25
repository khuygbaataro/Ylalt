import { body, idOf, keyed } from '@/server/api/handler';
import { publishBody } from '@/server/api/schema';
import { ACTIONS, actByApi } from '@/server/api/write';
import { notFound } from '@/server/errors';

export const dynamic = 'force-dynamic';

export const POST = keyed<{ id: string; action: string }>('write', async ({ req, params, actor }) => {
  const action = ACTIONS.find((a) => a === params.action);
  if (!action) throw notFound('Үйлдэл');
  const { consent = false } = action === 'publish' ? await body(req, publishBody) : {};
  return actByApi(actor, idOf(params.id), action, consent);
});
