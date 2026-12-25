import { body, keyed } from '@/server/api/handler';
import { photoBody } from '@/server/api/schema';
import { photoByApi } from '@/server/api/write';
import { AppError } from '@/server/errors';
import { readForm } from '@/server/http';
import { MAX_UPLOAD_BYTES } from '@/server/photos';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const POST = keyed('write', async ({ req, actor }) => {
  let from: Buffer | string;
  if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
    const file = (await readForm(req, MAX_UPLOAD_BYTES + 10_000, 'Зураг 20 МБ-аас бага байна.'))?.get('file');
    if (!(file instanceof File)) throw new AppError('file: Зураг алга', 422, { file: 'Зураг алга' });
    from = Buffer.from(await file.arrayBuffer());
  } else from = (await body(req, photoBody)).url;
  return Response.json(await photoByApi(actor, from), { status: 201 });
});
