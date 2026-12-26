import 'server-only';
import { and, eq, isNull, lt, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import { aiThreads, messengerMessages, messengerThreads, rateLimit, session, settings, verification, webhookDeliveries } from '@/db/schema';
import { sendAlerts } from './alerts';
import { syncBoosts } from './boost';
import { onVercel } from './env';
import { runDueImports } from './import';
import { cleanLimits } from './limits';
import { refreshMarket } from './listings/market';
import { dropUnclaimed, expireListings } from './listings/service';
import { errorText, logError } from './log';
import { settleMissed } from './orders';
import { cleanUploads } from './photos';
import { deliverWebhooks } from './webhooks';

/**
 * Давтан ажлууд. Локал болон өөрийн сервер дээр 30 секунд тутам шалгана. Vercel дээр зочны хүсэлтийн
 * дараа (ready.ts) болон 15 минут тутам (vercel.json, /api/cron). Нэг ажлыг хоёр процесс зэрэг авахгүй.
 */
export const JOBS = [
  { name: 'import', label: 'Өөр сайтын машин татах', every: 1, run: runDueImports },
  { name: 'webhooks', label: 'Webhook илгээх', every: 1, run: deliverWebhooks },
  { name: 'boosts', label: 'Facebook boost', every: 5, run: syncBoosts },
  { name: 'payments', label: 'Төлбөр тулгах', every: 10, run: settleMissed },
  { name: 'expire', label: 'Хугацаа дууссан зар', every: 15, run: () => expireListings() },
  { name: 'alerts', label: 'Мэдэгдэл', every: 30, run: sendAlerts },
  { name: 'market', label: 'Зах зээлийн үнэ', every: 60, run: () => refreshMarket() },
  { name: 'cleanup', label: 'Хуучин өгөгдөл цэвэрлэх', every: 1440, run: cleanup },
] as const;
export type JobName = (typeof JOBS)[number]['name'];

export type JobState = { ok: boolean; ms: number; result?: unknown; error?: string };

async function claim(name: string, minutes: number): Promise<boolean> {
  const rows = await db
    .insert(settings)
    .values({ key: `job:${name}`, value: {} })
    .onConflictDoUpdate({
      target: settings.key,
      set: { updatedAt: new Date() },
      setWhere: lt(settings.updatedAt, sql`now() - make_interval(secs => ${minutes * 60 - 10})`),
    })
    .returning({ key: settings.key });
  return rows.length > 0;
}

export async function runJobs(only?: JobName): Promise<Partial<Record<JobName, JobState>>> {
  const out: Partial<Record<JobName, JobState>> = {};
  for (const job of JOBS) {
    if (only ? job.name !== only : !(await claim(job.name, job.every))) continue;
    const started = Date.now();
    let state: JobState;
    try {
      state = { ok: true, result: await job.run(), ms: Date.now() - started };
    } catch (e) {
      logError(`ажил ${job.name}`, e);
      state = { ok: false, error: errorText(e), ms: Date.now() - started };
    }
    out[job.name] = state;
    await db
      .insert(settings)
      .values({ key: `job:${job.name}`, value: state })
      .onConflictDoUpdate({ target: settings.key, set: { value: state, updatedAt: sql`${settings.updatedAt}` } });
  }
  return out;
}

async function cleanup(): Promise<{ uploads: number }> {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
  await cleanLimits();
  await db.delete(session).where(lt(session.expiresAt, new Date()));
  await db.delete(verification).where(lt(verification.expiresAt, new Date()));
  await db.delete(rateLimit).where(lt(rateLimit.lastRequest, daysAgo(1).getTime()));
  await db.delete(webhookDeliveries).where(lt(webhookDeliveries.createdAt, daysAgo(30)));
  await db.delete(messengerMessages).where(lt(messengerMessages.createdAt, daysAgo(60)));
  // Чатын санах ойд утас, сүүлийн бичвэр нь байдаг. Бүртгэлтэй нь холбосноос бусдыг мөн 60 хоног л хадгална.
  const quiet = lt(messengerThreads.updatedAt, daysAgo(60));
  await db.delete(messengerThreads).where(and(quiet, isNull(messengerThreads.userId)));
  await db.update(messengerThreads).set({ state: {}, updatedAt: sql`${messengerThreads.updatedAt}` })
    .where(and(quiet, ne(messengerThreads.state, sql`'{}'::jsonb`)));
  await dropUnclaimed();
  // Нэвтрээгүй хүний AI яриаг 30 хоног л хадгална.
  await db.delete(aiThreads).where(and(isNull(aiThreads.userId), lt(aiThreads.updatedAt, daysAgo(30))));
  return { uploads: await cleanUploads() };
}

const store = globalThis as unknown as { __jobs?: { busy: boolean; timer?: NodeJS.Timeout } };
const state = (store.__jobs ??= { busy: false });

/** Цаг нь болсон ажлуудыг хийнэ. Өмнөх нь дуусаагүй бол алгасна. */
export async function runDue(): Promise<void> {
  if (state.busy || process.env.JOBS === 'off') return;
  state.busy = true;
  try {
    await runJobs();
  } catch (e) {
    logError('ажил', e);
  } finally {
    state.busy = false;
  }
}

export function startScheduler(): void {
  if (state.timer || onVercel) return;
  state.timer = setInterval(runDue, 30_000);
  state.timer.unref();
  void runDue();
}

export const jobStates = () => db.select().from(settings).where(sql`${settings.key} like 'job:%'`);
export const jobState = (name: JobName) => db.select().from(settings).where(eq(settings.key, `job:${name}`));
