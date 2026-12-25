'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ROLES, type User } from '@/db/schema';
import type { Result } from '@/lib/result';
import * as admin from '@/server/admin';
import { revokeKey } from '@/server/api/keys';
import { retryBoost, stopBoost } from '@/server/boost';
import { AppError } from '@/server/errors';
import { act } from '@/server/http';
import { cancelOrder, confirmBank, grantVip, refundOrder } from '@/server/orders';
import { needAdmin, needStaff } from '@/server/session';

const id = z.int32().positive();
const userId = z.string().min(1).max(100);
const flag = z.boolean();
const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
/** "1,500,000" хэлбэрийг ч авна. Тоо биш бол NaN: zod талбарт нь алдаа гаргана. */
const num = (form: FormData, name: string): number => {
  const raw = text(form, name).replace(/[\s,₮]/g, '');
  return /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
};

async function run<T>(need: () => Promise<User>, work: (actor: User) => Promise<T>): Promise<Result<T>> {
  return act(async () => {
    const out = await work(await need());
    revalidatePath('/admin', 'layout');
    return out;
  });
}

export async function approve(listingId: number) {
  return run(needStaff, (u) => admin.decide(u, id.parse(listingId), { approve: true }));
}

export async function reject(listingId: number, form: FormData) {
  return run(needStaff, (u) => {
    const reason = [text(form, 'preset'), text(form, 'note').slice(0, 300)].filter(Boolean).join('. ');
    return admin.decide(u, id.parse(listingId), { approve: false, reason: z.string().min(3, 'Шалтгаанаа сонгох эсвэл бичнэ үү.').parse(reason) });
  });
}

export async function resolveReports(listingId: number) {
  return run(needStaff, (u) => admin.resolveReports(u, id.parse(listingId)));
}

export async function importNow(sourceId: number) {
  return run(needStaff, async (u) => void (await admin.runNow(u, id.parse(sourceId))));
}

export async function importToggle(sourceId: number, enabled: boolean) {
  return run(needStaff, (u) => admin.setImportEnabled(u, id.parse(sourceId), flag.parse(enabled)));
}

export async function addFeed(form: FormData) {
  return run(needStaff, (u) => admin.addFeed(u, {
    name: text(form, 'name'), url: text(form, 'url'), dealerId: Number(text(form, 'dealerId')) || null, everyMinutes: num(form, 'everyMinutes'),
  }));
}

export async function ban(target: string, banned: boolean) {
  return run(needAdmin, async (u) => {
    const { unstopped } = await admin.setBanned(u, userId.parse(target), flag.parse(banned));
    if (!unstopped) return;
    revalidatePath('/admin', 'layout');
    throw new AppError(`Хориглолоо. Гэхдээ ${unstopped} Facebook зарыг зогсоож чадсангүй. Facebook цэснээс шалгана уу.`, 502);
  });
}

export async function changeRole(target: string, form: FormData) {
  return run(needAdmin, (u) => admin.setRole(u, userId.parse(target), z.enum(ROLES).parse(form.get('role'))));
}

export async function linkDealer(target: string, form: FormData) {
  return run(needAdmin, (u) => admin.setDealer(u, userId.parse(target), Number(text(form, 'dealerId')) || null));
}

export async function verifyPhone(target: string, verified: boolean) {
  return run(needAdmin, (u) => admin.setPhoneVerified(u, userId.parse(target), flag.parse(verified)));
}

export async function verifyDealer(dealerId: number, verified: boolean) {
  return run(needAdmin, (u) => admin.setDealerVerified(u, id.parse(dealerId), flag.parse(verified)));
}

export async function savePlans(ids: string[], form: FormData) {
  return run(needAdmin, (u) => admin.saveSetting(u, 'vipPlans', z.array(z.string()).max(6).parse(ids).map((planId, i) => ({
    id: planId, name: text(form, `${i}.name`), days: num(form, `${i}.days`), price: num(form, `${i}.price`), adBudget: num(form, `${i}.adBudget`),
  }))));
}

export async function saveBoost(form: FormData) {
  return run(needAdmin, (u) => admin.saveSetting(u, 'boost', {
    enabled: form.get('enabled') === 'on', monthlyCap: num(form, 'monthlyCap'), usdRate: num(form, 'usdRate'),
  }));
}

export async function saveListingRules(form: FormData) {
  return run(needAdmin, (u) => admin.saveSetting(u, 'listing', { days: num(form, 'days'), freePerDay: num(form, 'freePerDay') }));
}

export async function giveVip(listingId: number, form: FormData) {
  return run(needAdmin, (u) => grantVip(u, id.parse(listingId), num(form, 'days'), num(form, 'adBudget')));
}

export async function bankPaid(orderId: number, form: FormData) {
  return run(needAdmin, (u) => confirmBank(u, id.parse(orderId), text(form, 'reference')));
}

export async function dropOrder(orderId: number) {
  return run(needAdmin, (u) => cancelOrder(u, id.parse(orderId)));
}

export async function refund(orderId: number, form: FormData) {
  return run(needAdmin, (u) => refundOrder(u, id.parse(orderId), text(form, 'note')));
}

export async function revokeApiKey(keyId: number) {
  return run(needAdmin, (u) => revokeKey(u, id.parse(keyId)));
}

export async function haltBoost(boostId: number) {
  return run(needAdmin, (u) => stopBoost(id.parse(boostId), 'Админ зогсоосон', u.id));
}

export async function rerunBoost(boostId: number) {
  return run(needAdmin, (u) => retryBoost(u, id.parse(boostId)));
}

export async function chatMenu() {
  return run(needAdmin, admin.setupChatMenu);
}
