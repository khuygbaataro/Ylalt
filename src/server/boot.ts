import 'server-only';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, migrate } from '@/db';
import { settings } from '@/db/schema';
import { isLocal } from './env';
import { startScheduler } from './jobs';
import { seed } from './seed';

const store = globalThis as unknown as { __boot?: Promise<void>; __secret?: string };

/** Сервер асахад нэг удаа: хүснэгт шинэчлэх, нууц түлхүүр, анхны өгөгдөл, давтан ажлууд. Болоогүй бол дараагийн хүсэлт дахин оролдоно. */
export function boot(): Promise<void> {
  return (store.__boot ??= start().catch((e: unknown) => {
    store.__boot = undefined;
    throw e;
  }));
}

async function start(): Promise<void> {
  await migrate();
  if (!isLocal && !process.env.BETTER_AUTH_SECRET?.trim()) store.__secret = await sharedSecret();
  await seed();
  startScheduler();
}

/** Зэрэг ассан бүх сервер нэг нууц хэрэглэнэ: хамгийн түрүүнд бичсэн нь үлдэнэ. */
async function sharedSecret(): Promise<string> {
  await db.insert(settings).values({ key: 'secret', value: { secret: randomBytes(32).toString('hex') } }).onConflictDoNothing();
  const [row] = await db.select().from(settings).where(eq(settings.key, 'secret'));
  return (row.value as { secret: string }).secret;
}
