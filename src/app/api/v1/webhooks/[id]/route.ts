import { idOf, keyed } from '@/server/api/handler';
import { deleteHook } from '@/server/api/hooks';

export const dynamic = 'force-dynamic';

export const DELETE = keyed<{ id: string }>('write', async ({ params, actor }) => {
  await deleteHook(actor.id, idOf(params.id, 'Webhook'));
  return new Response(null, { status: 204 });
});
