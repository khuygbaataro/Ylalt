import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { apiKeys, user, type ApiScope, type User } from '@/db/schema';
import { cleanLine } from '@/domain/text';
import { AppError, notFound } from '../errors';
import { audit } from '../events';

export const MAX_KEYS = 10;
const START = 'yl_live_';
const hashOf = (key: string) => createHash('sha256').update(key).digest('hex');

/** Түлхүүрийг зөвхөн энд нэг удаа буцаана. Санд нь хээ (hash) л үлдэнэ. */
export async function createKey(userId: string, name: string, scopes: ApiScope[]): Promise<{ id: number; key: string }> {
  const label = cleanLine(name, 60);
  if (!label) throw new AppError('Түлхүүртээ нэр өгнө үү.', 422, { name: 'Жишээ нь: Манай сайт' });
  const [mine] = await db.select({ n: count() }).from(apiKeys).where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)));
  if (mine.n >= MAX_KEYS) throw new AppError(`${MAX_KEYS} хүртэл түлхүүртэй байж болно. Хэрэглэхээ больсноо цуцлаарай.`, 409);
  const key = START + randomBytes(24).toString('hex');
  const [row] = await db.insert(apiKeys).values({
    userId, name: label, prefix: key.slice(0, START.length + 4), hash: hashOf(key),
    scopes: scopes.includes('write') ? ['read', 'write'] : ['read'],
  }).returning({ id: apiKeys.id });
  await audit(userId, 'api_key.create', `api_key:${row.id}`, { name: label });
  return { id: row.id, key };
}

export async function revokeKey(actor: User, id: number): Promise<void> {
  const [row] = await db.select({ userId: apiKeys.userId, revokedAt: apiKeys.revokedAt }).from(apiKeys).where(eq(apiKeys.id, id));
  if (!row || (row.userId !== actor.id && actor.role !== 'admin')) throw notFound('Түлхүүр');
  if (row.revokedAt) return;
  await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, id));
  await audit(actor.id, 'api_key.revoke', `api_key:${id}`);
}

const SHOWN = {
  id: apiKeys.id, userId: apiKeys.userId, name: apiKeys.name, prefix: apiKeys.prefix, scopes: apiKeys.scopes,
  calls: apiKeys.calls, lastUsedAt: apiKeys.lastUsedAt, revokedAt: apiKeys.revokedAt,
};

export async function listKeys(userId?: string): Promise<{ id: number; userId: string; name: string; prefix: string; scopes: ApiScope[]; calls: number; lastUsedAt: Date | null; revokedAt: Date | null }[]> {
  return db.select(SHOWN).from(apiKeys).where(userId ? eq(apiKeys.userId, userId) : undefined).orderBy(desc(apiKeys.id)).limit(500);
}

export type KeyOwner = { keyId: number; scopes: ApiScope[]; perMinute: number; user: User };

/** Хүчинтэй түлхүүрийн эзэн. Цуцалсан түлхүүр, хориглосон хүн бол null. */
export async function ownerOf(key: string): Promise<KeyOwner | null> {
  if (!key.startsWith(START)) return null;
  const [row] = await db.select({ key: apiKeys, user }).from(apiKeys).innerJoin(user, eq(user.id, apiKeys.userId))
    .where(and(eq(apiKeys.hash, hashOf(key)), isNull(apiKeys.revokedAt)));
  if (!row || row.user.banned) return null;
  await db.update(apiKeys).set({ calls: sql`${apiKeys.calls} + 1`, lastUsedAt: new Date() }).where(eq(apiKeys.id, row.key.id));
  return { keyId: row.key.id, scopes: row.key.scopes, perMinute: row.key.perMinute, user: row.user };
}
