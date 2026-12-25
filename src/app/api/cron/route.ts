import { sameText } from '@/server/env';
import { runJobs } from '@/server/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Байнга ажилладаггүй сервер (Vercel г.м.) дээр давтан ажлуудыг гаднаас нь дуудна. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !sameText(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Хориотой', { status: 401 });
  return Response.json(await runJobs());
}
