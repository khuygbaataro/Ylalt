'use server';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { user } from '@/db/schema';
import { safeNext } from '@/lib/next-path';
import { auth } from '@/server/auth';
import { connected, localLoginAllowed, sign } from '@/server/env';
import { forbidden } from '@/server/errors';

export async function googleLogin(form: FormData): Promise<void> {
  if (!connected.google()) throw forbidden();
  const next = safeNext(form.get('next'));
  const here = `/nevtreh?next=${encodeURIComponent(next)}`;
  const { url } = await (await auth()).api.signInSocial({ body: { provider: 'google', callbackURL: next, errorCallbackURL: here }, headers: await headers() });
  redirect(url ?? `${here}&error=1`);
}

/** Google холбоогүй үед зөвхөн энэ компьютер дээр ажиллах туршилтын нэвтрэлт. */
export async function testLogin(form: FormData): Promise<void> {
  if (!localLoginAllowed()) throw forbidden();
  const role = form.get('role') === 'admin' ? 'admin' : 'user';
  const email = `${role}@ylalt.test`;
  const password = sign('test-login', role);
  const [known] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (known) await (await auth()).api.signInEmail({ body: { email, password }, headers: await headers() });
  else {
    await (await auth()).api.signUpEmail({ body: { email, password, name: role === 'admin' ? 'Туршилтын админ' : 'Туршилтын хэрэглэгч' }, headers: await headers() });
    if (role === 'admin') await db.update(user).set({ role }).where(eq(user.email, email));
  }
  redirect(safeNext(form.get('next')));
}

export async function logout(): Promise<void> {
  await (await auth()).api.signOut({ headers: await headers() });
  redirect('/');
}
