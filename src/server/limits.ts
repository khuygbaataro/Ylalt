import 'server-only';
import { lt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { usageLimits } from '@/db/schema';
import { tooMany } from './errors';

/**
 * Нэг түлхүүр дээр хугацааны туршид хэдэн удаа хийж болохыг тоолно.
 * Сан дээр тоолдог тул олон сервер зэрэг ажиллахад ч зөв.
 */
export async function hit(key: string, max: number, seconds: number): Promise<{ ok: boolean; left: number; resetAt: Date }> {
  const [row] = await db
    .insert(usageLimits)
    .values({ key, count: 1, resetAt: sql`now() + make_interval(secs => ${seconds})` })
    .onConflictDoUpdate({
      target: usageLimits.key,
      set: {
        count: sql`case when ${usageLimits.resetAt} <= now() then 1 else ${usageLimits.count} + 1 end`,
        resetAt: sql`case when ${usageLimits.resetAt} <= now() then excluded.reset_at else ${usageLimits.resetAt} end`,
      },
    })
    .returning();
  return { ok: row.count <= max, left: Math.max(0, max - row.count), resetAt: row.resetAt };
}

export async function limit(key: string, max: number, seconds: number): Promise<void> {
  if (!(await hit(key, max, seconds)).ok) throw tooMany();
}

export const cleanLimits = () => db.delete(usageLimits).where(lt(usageLimits.resetAt, sql`now()`));
