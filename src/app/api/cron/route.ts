import { onVercel, sameText } from '@/server/env';
import { runJobs } from '@/server/jobs';
import { ready } from '@/server/ready';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Байнга ажилладаггүй сервер дээр давтан ажлуудыг гаднаас нь дуудна. Vercel дээр түлхүүр тавиагүй ч ажиллана:
 * цаг нь болоогүй ажил давтагдахгүй, дуудсан хүнд юу хийснийг нь хэлэхгүй.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret ? !sameText(req.headers.get('authorization') ?? '', `Bearer ${secret}`) : !onVercel) return new Response('Хориотой', { status: 401 });
  await ready();
  const done = await runJobs();
  return Response.json(secret ? done : { ok: true });
}
