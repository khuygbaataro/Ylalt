import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/server/auth';
import { hideIp } from '@/server/client';

export const dynamic = 'force-dynamic';
const handler = toNextJsHandler(auth);
export const GET = (req: Request) => handler.GET(hideIp(req));
export const POST = (req: Request) => handler.POST(hideIp(req));
