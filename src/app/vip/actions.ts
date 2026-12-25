'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { PAY_METHODS } from '@/db/schema';
import type { Result } from '@/lib/result';
import { act } from '@/server/http';
import { createOrder } from '@/server/orders';
import { needUser } from '@/server/session';

const input = z.object({ listingId: z.int32().positive(), plan: z.string().max(40), method: z.enum(PAY_METHODS) });

/** Зөвхөн аль багцыг сонгосныг авна: үнэ, хоногийг сервер мэднэ. */
export async function buyVip(raw: z.input<typeof input>): Promise<Result<void>> {
  return act(async () => {
    const x = input.parse(raw);
    const order = await createOrder(await needUser(), x.listingId, x.plan, x.method);
    redirect(`/tolbor/${order.id}`);
  });
}
