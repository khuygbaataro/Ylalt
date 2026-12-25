import type { Result } from '@/lib/result';

export const OFFLINE = 'Холбогдсонгүй. Интернэтээ шалгаад дахин оролдоно уу.';

/** fetch-ийн алдаа англи бичвэртэй ("Failed to fetch"): хүнд юу хийхийг нь монголоор хэлнэ. */
export const why = (e: unknown, fallback = OFFLINE) =>
  e instanceof TypeError || e instanceof SyntaxError || !(e instanceof Error) ? OFFLINE : e.message || fallback;

/** Серверийн үйлдэл сүлжээ тасрахад хуудсыг унагахгүй, ердийн алдаа болж буцна. */
export const safe = <T,>(run: Promise<Result<T>>): Promise<Result<T>> =>
  run.catch(() => ({ ok: false as const, message: OFFLINE, fields: {} }));
