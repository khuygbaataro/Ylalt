import 'server-only';
import { after } from 'next/server';
import { onVercel } from './env';

const store = globalThis as unknown as { __boot?: Promise<void>; __due?: number };

/**
 * Хүсэлтийн эхэнд дуудна. Сервер асахдаа сантай холбогдож чадаагүй бол дахин оролдоно.
 * Vercel дээр байнга ажиллах процесс байхгүй тул давтан ажлуудыг хариу өгсний дараа, минутад нэг удаа гүйцээнэ.
 */
export async function ready(): Promise<void> {
  await (store.__boot ?? import('./boot').then((m) => m.boot()));
  if (!onVercel || Date.now() < (store.__due ?? 0)) return;
  store.__due = Date.now() + 60_000;
  after(() => import('./jobs').then((m) => m.runDue()));
}
