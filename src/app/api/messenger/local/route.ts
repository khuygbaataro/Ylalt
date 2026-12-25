import { randomUUID } from 'node:crypto';
import { isLocal } from '@/server/env';
import { AppError, notFound } from '@/server/errors';
import { route } from '@/server/http';
import { handleEvent, historyOf } from '@/server/messenger/bot';
import type { OutMessage } from '@/server/messenger/types';
import { MAX_UPLOAD_BYTES, savePhoto } from '@/server/photos';

/** Туршилтын чат: жинхэнэ ботын логик, Facebook руу юу ч явахгүй. Зөвхөн энэ компьютер дээр. */
function who(psid: unknown): string {
  if (!isLocal) throw notFound();
  if (typeof psid !== 'string' || !/^local:[\w-]{8,60}$/.test(psid)) throw new AppError('Буруу хүсэлт', 400);
  return psid;
}

export const GET = route(async (req) => ({ messages: await historyOf(who(new URL(req.url).searchParams.get('psid'))) }));

export const POST = route(async (req) => {
  const form = await req.formData();
  const psid = who(form.get('psid'));
  const text = (key: string) => { const v = form.get(key); return typeof v === 'string' && v ? v.slice(0, 4000) : undefined; };
  const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0 && f.size <= MAX_UPLOAD_BYTES).slice(0, 20);
  const photos = [];
  for (const f of files) photos.push(await savePhoto(Buffer.from(await f.arrayBuffer()), { userId: null }));
  const messages: OutMessage[] = [];
  await handleEvent({ psid, mid: `local:${randomUUID()}`, text: text('text'), payload: text('payload'), photos }, (m) => { messages.push(m); });
  return { photos: photos.map((p) => p.src), messages };
});
