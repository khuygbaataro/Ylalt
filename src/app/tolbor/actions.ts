'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { Result } from '@/lib/result';
import { act } from '@/server/http';
import { cancelOrder, checkPayment, payTest } from '@/server/orders';
import { needUser } from '@/server/session';

const id = z.int32().positive();

/** true = төлбөр орсон. */
export async function checkPay(orderId: number): Promise<Result<boolean>> {
  return act(async () => {
    const paid = await checkPayment(await needUser(), id.parse(orderId));
    if (paid) revalidatePath(`/tolbor/${orderId}`);
    return paid;
  });
}

export async function payTestOrder(orderId: number): Promise<Result<void>> {
  return act(async () => {
    await payTest(await needUser(), id.parse(orderId));
    revalidatePath(`/tolbor/${orderId}`);
  });
}

export async function cancelPay(orderId: number): Promise<Result<void>> {
  return act(async () => {
    await cancelOrder(await needUser(), id.parse(orderId));
    revalidatePath(`/tolbor/${orderId}`);
  });
}
