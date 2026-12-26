import { auth } from '@/server/auth';
import { hideIp } from '@/server/client';

export const dynamic = 'force-dynamic';

export const GET = async (req: Request) => (await auth()).handler(hideIp(req));
export const POST = GET;
