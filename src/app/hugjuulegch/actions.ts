'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { Result } from '@/lib/result';
import { check } from '@/server/api/handler';
import { createHook, deleteHook, resumeHook } from '@/server/api/hooks';
import { createKey, revokeKey } from '@/server/api/keys';
import { webhookBody } from '@/server/api/schema';
import { act } from '@/server/http';
import { limit } from '@/server/limits';
import { needUser } from '@/server/session';

const id = z.int32().positive();
const PAGE = '/hugjuulegch';

export async function makeKey(form: FormData): Promise<Result<{ key: string }>> {
  return act(async () => {
    const u = await needUser();
    await limit(`api:newkey:${u.id}`, 30, 86_400);
    const { key } = await createKey(u.id, String(form.get('name') ?? ''), form.get('write') ? ['read', 'write'] : ['read']);
    revalidatePath(PAGE);
    return { key };
  });
}

export async function dropKey(keyId: number): Promise<Result<void>> {
  return act(async () => {
    await revokeKey(await needUser(), id.parse(keyId));
    revalidatePath(PAGE);
  });
}

export async function makeHook(form: FormData): Promise<Result<{ secret: string }>> {
  return act(async () => {
    const u = await needUser();
    await limit(`api:newhook:${u.id}`, 30, 86_400);
    const events = form.getAll('events').map(String);
    const { secret } = await createHook(u.id, check(webhookBody, { url: String(form.get('url') ?? ''), events }));
    revalidatePath(PAGE);
    return { secret };
  });
}

export async function changeHook(hookId: number, action: 'delete' | 'resume'): Promise<Result<void>> {
  return act(async () => {
    const u = await needUser();
    const what = z.enum(['delete', 'resume']).parse(action);
    await (what === 'delete' ? deleteHook : resumeHook)(u.id, id.parse(hookId));
    revalidatePath(PAGE);
  });
}
