import { after } from 'next/server';
import { connected, sameText } from '@/server/env';
import { readBytes } from '@/server/http';
import { logError } from '@/server/log';
import { handleEvent } from '@/server/messenger/bot';
import { eventsOf, sendToFacebook, validSignature } from '@/server/messenger/facebook';
import { ready } from '@/server/ready';

export const maxDuration = 60;

/** Facebook webhook-ийг анх холбоход нэг удаа шалгана. */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = process.env.MESSENGER_VERIFY_TOKEN;
  const ok = !!token && q.get('hub.mode') === 'subscribe' && sameText(q.get('hub.verify_token') ?? '', token);
  return new Response(ok ? q.get('hub.challenge') : 'forbidden', { status: ok ? 200 : 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export async function POST(req: Request) {
  if (!connected.messenger()) return new Response('not connected', { status: 503 });
  const raw = await readBytes(req, 1_000_000).then((b) => b.toString('utf8'), () => null);
  if (raw === null) return new Response('too large', { status: 413 });
  if (!validSignature(raw, req.headers.get('x-hub-signature-256'), process.env.MESSENGER_APP_SECRET!)) return new Response('forbidden', { status: 403 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new Response('bad json', { status: 400 }); }
  const events = eventsOf(body);
  // Facebook 5 секундын дотор 200 хүлээдэг: ажлаа хариу өгсний дараа хийнэ.
  after(async () => {
    await ready();
    for (const e of events) await handleEvent(e, (m) => sendToFacebook(e.psid, m)).catch((err) => logError('messenger', err));
  });
  return new Response('EVENT_RECEIVED');
}
