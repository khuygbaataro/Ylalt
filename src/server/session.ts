import 'server-only';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { user, type User } from '@/db/schema';
import { auth } from './auth';
import { AppError, forbidden } from './errors';

/** Одоо нэвтэрсэн хүн. Эрх, хориг өөрчлөгдвөл шууд мэдэгдэх тул сангаас уншина. */
export const getUser = cache(async (): Promise<User | null> => {
  const s = await (await auth()).api.getSession({ headers: await headers() });
  if (!s) return null;
  const [row] = await db.select().from(user).where(eq(user.id, s.user.id));
  return row && !row.banned ? row : null;
});

export const isStaff = (u: Pick<User, 'role'> | null | undefined) => u?.role === 'admin' || u?.role === 'moderator';

/** Хуудсанд: нэвтрээгүй бол нэвтрэх хуудас руу явуулаад буцааж авчирна. */
export async function requireUser(next: string): Promise<User> {
  const u = await getUser();
  if (!u) redirect(`/nevtreh?next=${encodeURIComponent(next)}`);
  return u;
}

/** Үйлдэл, API-д: нэвтрээгүй бол алдаа. */
export async function needUser(): Promise<User> {
  const u = await getUser();
  if (!u) throw new AppError('Эхлээд нэвтэрнэ үү.', 401);
  return u;
}

export async function needStaff(): Promise<User> {
  const u = await needUser();
  if (!isStaff(u)) throw forbidden();
  return u;
}

export async function needAdmin(): Promise<User> {
  const u = await needUser();
  if (u.role !== 'admin') throw forbidden();
  return u;
}
