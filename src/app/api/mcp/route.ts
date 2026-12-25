import { open, preflight } from '@/server/api/handler';
import { mcp } from '@/server/api/mcp';

export const dynamic = 'force-dynamic';

export const POST = open(({ req }) => mcp(req), 60);
/** Төлөвгүй сервер тул урсгал, session байхгүй. */
export const GET = () => new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS' } });
export const DELETE = GET;
export const OPTIONS = preflight('POST');
