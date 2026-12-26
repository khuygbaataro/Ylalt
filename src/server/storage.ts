import 'server-only';

/**
 * Supabase-ийн файлын сан (Storage). Зураг өгөгдлийн санг дүүргэхгүй: сан дүүрвэл сайт бүхэлдээ бичихээ болино.
 * Сав нь хаалттай, зураг зөвхөн сайтын /media/… хаягаар гарна. Хаяг, түлхүүр: SUPABASE_URL, SUPABASE_SECRET_KEY.
 */
const BUCKET = 'zurag';
const JSON_BODY = { 'content-type': 'application/json' };

class StorageError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
const failedWith = (status: number) => (e: unknown) => {
  if (e instanceof StorageError && e.status === status) return null;
  throw e;
};

async function call(method: string, path: string, headers?: Record<string, string>, body?: string | Uint8Array<ArrayBuffer>): Promise<Buffer> {
  const key = process.env.SUPABASE_SECRET_KEY!.trim();
  const res = await fetch(new URL(`/storage/v1/${path}`, process.env.SUPABASE_URL!.trim()), {
    method, body, cache: 'no-store', signal: AbortSignal.timeout(15_000),
    headers: { ...headers, apikey: key, authorization: `Bearer ${key}` },
  });
  const answer = Buffer.from(await res.arrayBuffer());
  if (res.ok) return answer;
  let why: { statusCode?: string; httpStatusCode?: number; code?: string; message?: string } = {};
  try { why = JSON.parse(answer.toString()) ?? {}; } catch { /* JSON биш хариу */ }
  // Хуучин хэлбэрийн алдаа HTTP 400-аар ирээд, жинхэнэ кодоо дотроо бичдэг.
  const status = Number(why.statusCode ?? why.httpStatusCode) || res.status;
  throw new StorageError(status, `Supabase Storage ${method} ${status}: ${why.code ?? ''} ${why.message ?? ''}`.trim());
}

export async function putFiles(files: { name: string; data: Buffer }[]): Promise<void> {
  const put = () => Promise.all(files.map((f) => (
    call('POST', `object/${BUCKET}/${f.name}`, { 'content-type': 'image/webp', 'x-upsert': 'true' }, new Uint8Array(f.data)))));
  if (await put().catch(failedWith(404))) return;
  // Хамгийн анхны зураг: савыг нь үүсгэнэ. Хоёр сервер зэрэг үүсгэвэл нэг нь 409 авна.
  await call('POST', 'bucket', JSON_BODY, JSON.stringify({ id: BUCKET, name: BUCKET, public: false })).catch(failedWith(409));
  await put();
}

/** Файл байхгүй бол null. Сан түр ажиллахгүй бол алдаа: «байхгүй» гэж андуурахгүй. */
export const getFile = (name: string): Promise<Buffer | null> => call('GET', `object/${BUCKET}/${name}`).catch(failedWith(404));

export async function deleteFiles(names: string[]): Promise<void> {
  await call('DELETE', `object/${BUCKET}`, JSON_BODY, JSON.stringify({ prefixes: names })).catch(failedWith(404));
}
