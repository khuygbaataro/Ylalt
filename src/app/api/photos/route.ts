import { AppError } from '@/server/errors';
import { readForm, route } from '@/server/http';
import { limit } from '@/server/limits';
import { MAX_UPLOAD_BYTES, savePhoto } from '@/server/photos';
import { needUser } from '@/server/session';

/** Нэг хүсэлтэд нэг зураг: сүлжээ тасарвал бусад нь алдагдахгүй. */
export const POST = route(async (req) => {
  const user = await needUser();
  await limit(`photo:${user.id}`, 200, 3600);
  const file = (await readForm(req, MAX_UPLOAD_BYTES + 10_000, 'Зураг 20 МБ-аас бага байна.'))?.get('photo');
  if (!(file instanceof File)) throw new AppError('Зураг алга.', 400);
  const { src, w, h } = await savePhoto(Buffer.from(await file.arrayBuffer()), { userId: user.id });
  return { src, w, h };
});
