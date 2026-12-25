import { body, keyed, open, preflight } from '@/server/api/handler';
import { findPublic } from '@/server/api/read';
import { createBody, listQuery, perPage } from '@/server/api/schema';
import { createByApi } from '@/server/api/write';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export const GET = open(({ query }) => {
  const size = perPage(query.get('per_page'));
  query.delete('per_page');
  return findPublic(listQuery(query), size);
});

export const POST = keyed('write', async ({ req, actor, owner }) => {
  const { listing, created } = await createByApi(actor, owner, await body(req, createBody));
  return Response.json(listing, { status: created ? 201 : 200 });
});

export const OPTIONS = preflight();
