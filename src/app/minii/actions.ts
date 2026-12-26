'use server';
import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { db } from '@/db';
import { savedSearches, user } from '@/db/schema';
import { normalizePhone } from '@/domain/format';
import { cleanLine } from '@/domain/text';
import type { Result } from '@/lib/result';
import { auth } from '@/server/auth';
import { AppError } from '@/server/errors';
import { audit } from '@/server/events';
import { act } from '@/server/http';
import { deleteDraft, forgetOwner, rememberPhone, setListingState } from '@/server/listings/service';
import { needUser } from '@/server/session';

const id = z.int32().positive();

/** Дахин нийтлэхэд автомат шалгалтад эргэлзвэл pending: true. */
export async function changeListing(listingId: number, action: 'sold' | 'archive' | 'renew' | 'delete'): Promise<Result<{ pending: boolean }>> {
  return act(async () => {
    const u = await needUser();
    const what = z.enum(['sold', 'archive', 'renew', 'delete']).parse(action);
    const l = what === 'delete' ? await deleteDraft(u, id.parse(listingId)) : await setListingState(u, id.parse(listingId), what);
    revalidatePath('/minii');
    return { pending: l?.status === 'pending' };
  });
}

export async function changeSearch(searchId: number, action: 'on' | 'off' | 'delete'): Promise<Result<void>> {
  return act(async () => {
    const u = await needUser();
    const mine = and(eq(savedSearches.id, id.parse(searchId)), eq(savedSearches.userId, u.id));
    if (action === 'delete') await db.delete(savedSearches).where(mine);
    else await db.update(savedSearches).set({ notify: action === 'on', checkedAt: new Date() }).where(mine);
    revalidatePath('/minii');
  });
}

export async function saveProfile(form: FormData): Promise<Result<void>> {
  return act(async () => {
    const u = await needUser();
    const name = cleanLine(form.get('name'), 60);
    if (!name) throw new AppError('Нэрээ бичнэ үү.', 422, { name: 'Нэрээ бичнэ үү' });
    const raw = String(form.get('phone') ?? '').trim();
    const phone = raw ? normalizePhone(raw) : null;
    if (raw && !phone) throw new AppError('Утасны дугаар 8 оронтой байна.', 422, { phone: 'Утасны дугаар 8 оронтой байна' });
    await db.update(user).set({ name, ...(!phone && { phone: null, phoneVerifiedAt: null }) }).where(eq(user.id, u.id));
    if (phone) await rememberPhone(u.id, phone);
    revalidatePath('/', 'layout');
  });
}

/** Бүртгэл, хадгалсан бүх зүйлийг устгана. Буцаах боломжгүй тул маягт дээр хоёр удаа асууна. */
export async function deleteAccount(form: FormData): Promise<void> {
  const u = await needUser();
  if (form.get('sure') !== 'on') redirect('/minii?tab=tohirgoo');
  await forgetOwner(u);
  await audit(null, 'user.delete', 'user', {});
  await (await auth()).api.signOut({ headers: await headers() });
  await db.delete(user).where(eq(user.id, u.id));
  redirect('/');
}
