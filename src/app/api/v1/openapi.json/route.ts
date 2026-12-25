import { open, preflight } from '@/server/api/handler';
import { openapi } from '@/server/api/openapi';

export const dynamic = 'force-dynamic';

export const GET = open(async () => openapi());
export const OPTIONS = preflight();
