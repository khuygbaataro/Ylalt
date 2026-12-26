import { z } from 'zod';
import type { AdvisorEvent } from '@/lib/advisor';
import { answer, prepare, readThread } from '@/server/ai';
import { markOf, visitorOf } from '@/server/client';
import { readJson, route } from '@/server/http';
import { logError } from '@/server/log';
import { getUser } from '@/server/session';

const Body = z.object({ thread: z.string().max(60).optional(), message: z.string().max(4000), listing: z.int32().positive().optional() });

export const GET = route(async (req) => {
  const id = new URL(req.url).searchParams.get('thread') ?? '';
  return { messages: id ? await readThread(id, (await getUser())?.id ?? null) : [] };
});

export const POST = route(async (req) => {
  const body = await readJson(req, Body, 20_000);
  const u = await getUser();
  const turn = await prepare({ ...body, userId: u?.id ?? null, who: u?.id ?? visitorOf(req.headers), network: markOf(req.headers), signal: req.signal });
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (e: AdvisorEvent) => { try { out.enqueue(encoder.encode(`${JSON.stringify(e)}\n`)); } catch { /* хүн хуудсаа хаасан */ } };
      try {
        await answer(turn, send);
      } catch (e) {
        logError('ai', e);
        send({ type: 'error', message: 'Хариулт бичиж чадсангүй. Дахин асуугаарай.' });
      }
      send({ type: 'done' });
      try { out.close(); } catch { /* аль хэдийн хаагдсан */ }
    },
  });
  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
});
