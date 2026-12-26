import sharp from 'sharp';
import { readLocalPhoto } from '@/server/photos';

export const dynamic = 'force-dynamic';

/** Өөрсдөө хадгалсан зураг: /media/2026/12/ab12…-960.webp. Facebook WebP уншдаггүй тул .jpg-ээр ч өгнө. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const name = (await params).file.join('/');
  const jpg = name.endsWith('.jpg');
  const file = await readLocalPhoto(jpg ? name.replace(/\.jpg$/, '.webp') : name);
  if (!file) return new Response('Зураг олдсонгүй', { status: 404 });
  const body = jpg ? await sharp(file).jpeg({ quality: 82 }).toBuffer() : file;
  return new Response(new Uint8Array(body), {
    headers: {
      'content-type': jpg ? 'image/jpeg' : 'image/webp',
      // Нэг нэртэй файл хэзээ ч өөрчлөгдөхгүй. s-maxage байвал Vercel өөрөө хадгалж, сан руу дахин хандахгүй.
      // Устгасан зураг тэнд удаан үлдэхгүйн тулд нэг хоног.
      'cache-control': 'public, max-age=31536000, s-maxage=86400, immutable',
    },
  });
}
