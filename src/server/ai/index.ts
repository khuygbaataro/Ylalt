import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { aiThreads } from '@/db/schema';
import { hidePrivate } from '@/domain/advisor';
import { cleanText } from '@/domain/text';
import type { AdvisorEvent, AdvisorMessage } from '@/lib/advisor';
import { connected } from '../env';
import { AppError } from '../errors';
import { logError } from '../log';
import { hit, limit } from '../limits';
import { adviseByClaude, Refused } from './claude';
import { adviseByRules, type Reply } from './rules';
import { hydrate, hydrateCars, type Stored } from './shared';

const DAY = 86_400;
const MAX_TURNS = 60;
type Thread = typeof aiThreads.$inferSelect;
export type Turn = { thread: Thread; isNew: boolean; message: string; network?: string; signal?: AbortSignal };

const mine = (t: Thread | undefined, userId: string | null) => (t && (!t.userId || t.userId === userId) ? t : null);
const load = async (id: string, userId: string | null) =>
  (/^[\w-]{1,64}$/.test(id) ? mine((await db.select().from(aiThreads).where(eq(aiThreads.id, id)))[0], userId) : null);

export async function readThread(id: string, userId: string | null): Promise<AdvisorMessage[]> {
  const t = await load(id, userId);
  return t ? Promise.all((t.view as Stored[]).map(hydrate)) : [];
}

/** Шалгалт, хязгаар. Алдаа энд гарвал хариу эхлэхээс өмнө ердийн HTTP алдаа болно. */
export async function prepare(input: { thread?: string; message: string; listing?: number; userId: string | null; who: string; network?: string; signal?: AbortSignal }): Promise<Turn> {
  const message = hidePrivate(cleanText(input.message, 1000));
  if (!message) throw new AppError('Асуултаа бичнэ үү.', 422);
  await limit(`ai:10m:${input.who}`, 20, 600);
  await limit(`ai:day:${input.who}`, 60, DAY);
  // Browser-ээ солиод үргэлжлүүлэх роботыг сүлжээгээр нь барина. Нэг сүлжээнд олон хүн байдаг тул уужим.
  if (input.network) await limit(`ai:net:${input.network}`, 600, 600);
  const old = input.thread ? await load(input.thread, input.userId) : null;
  if (old && old.turns >= MAX_TURNS) throw new AppError('Энэ яриа уртассан байна. Шинээр эхлүүлээрэй.', 409);
  if (old) return { thread: old, isNew: false, message, network: input.network, signal: input.signal };
  const now = new Date();
  return {
    thread: { id: randomBytes(18).toString('base64url'), userId: input.userId, listingId: input.listing ?? null, messages: [], view: [], turns: 0, createdAt: now, updatedAt: now },
    isNew: true, message, network: input.network, signal: input.signal,
  };
}

/** Хариуг хэсэг хэсгээр нь илгээж, дуусмагц хадгална. */
export async function answer(turn: Turn, send: (e: AdvisorEvent) => void): Promise<void> {
  const { thread, message } = turn;
  const view = thread.view as Stored[];
  send({ type: 'thread', id: thread.id });
  let said = false;
  let messages = thread.messages;
  let reply: Omit<Stored, 'role'> | null = null;
  const perDay = Number(process.env.AI_DAILY_LIMIT) || 500;
  // Дүрмээр эхэлсэн яриаг Claude үргэлжлүүлбэл өмнөхийг мэдэхгүй тул дуустал нь дүрмээр явна.
  if (connected.claude() && (!view.length || messages.length)) {
    // Нэг сүлжээ сайтын өдрийн эрхийг ганцаараа дуусгаж болохгүй. Хэтэрсэн ч дүрмээр хариулна.
    const fair = !turn.network || (await hit(`ai:net-day:${turn.network}`, Math.ceil(perDay / 4), DAY)).ok;
    if (fair && (await hit('ai:site', perDay, DAY)).ok) {
      try {
        const out = await adviseByClaude({ message, before: thread.messages as Anthropic.Beta.Messages.BetaMessageParam[], listingId: thread.listingId }, (e) => { said ||= e.type === 'text' || e.type === 'cars'; send(e); }, turn.signal);
        messages = out.messages;
        reply = out.reply;
      } catch (e) {
        if (turn.signal?.aborted) return;
        if (e instanceof Refused) return void send({ type: 'error', message: 'Энэ асуултад хариулж чадахгүй нь. Машины талаар өөрөөр асуугаад үзээрэй.' });
        logError('ai', e);
        if (said) return void send({ type: 'error', message: 'Хариу дундаас тасарлаа. Дахин асуугаарай.' });
      }
    }
  }
  if (!reply) {
    const r: Reply = await adviseByRules(message, view, thread.listingId);
    reply = r;
    send({ type: 'text', text: r.text });
    for (const b of r.cars ?? []) { const block = await hydrateCars(b); if (block) send({ type: 'cars', block }); }
    if (r.replies.length) send({ type: 'replies', items: r.replies });
  }
  const next = { messages, view: [...view, { role: 'user', text: message }, { role: 'assistant', ...reply }], turns: thread.turns + 1 };
  if (turn.isNew) await db.insert(aiThreads).values({ ...thread, ...next });
  else await db.update(aiThreads).set(next).where(and(eq(aiThreads.id, thread.id), eq(aiThreads.turns, thread.turns)));
}
