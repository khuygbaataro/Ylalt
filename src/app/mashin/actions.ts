'use server';
import { and, count, eq } from 'drizzle-orm';
import { db } from '@/db';
import { savedSearches } from '@/db/schema';
import { activeChips, filtersToParams, parseFilters } from '@/domain/filters';
import type { Result } from '@/lib/result';
import { AppError } from '@/server/errors';
import { act } from '@/server/http';
import { getUser } from '@/server/session';

export async function saveSearch(query: string): Promise<Result<void>> {
  return act(async () => {
    const u = await getUser();
    if (!u) throw new AppError('Эхлээд нэвтэрнэ үү.', 401, { login: '1' });
    const f = parseFilters(new URLSearchParams(String(query).slice(0, 2000)));
    const chips = activeChips(f);
    if (!chips.length) throw new AppError('Эхлээд марк, үнэ зэргээ сонгоно уу.');
    const clean = filtersToParams({ ...f, page: 1, sort: 'recommended' }).toString();
    const mine = eq(savedSearches.userId, u.id);
    const [same] = await db.select({ id: savedSearches.id }).from(savedSearches).where(and(mine, eq(savedSearches.query, clean)));
    if (same) return;
    const [{ n }] = await db.select({ n: count() }).from(savedSearches).where(mine);
    if (n >= 20) throw new AppError('20 хайлт хадгалсан байна. Хуучнаасаа устгаад дахин оролдоно уу.');
    await db.insert(savedSearches).values({ userId: u.id, name: chips.slice(0, 5).map((c) => c.label).join(', ').slice(0, 140), query: clean, notify: true, checkedAt: new Date() });
  });
}
