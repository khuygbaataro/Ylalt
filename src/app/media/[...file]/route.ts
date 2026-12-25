import sharp from 'sharp';
import { readLocalPhoto } from '@/server/photos';

export const dynamic = 'force-dynamic';

/** Локал хадгалсан зураг: /media/2026/12/ab12…-960.webp. Facebook WebP уншдаггүй тул .jpg-ээр ч өгнө. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const name = (await params).file.join('/');
  const jpg = name.endsWith('.jpg');
  const file = await readLocalPhoto(jpg ? name.replace(/\.jpg$/, '.webp') : name);
  if (!file) return new Response('Зураг олдсонгүй', { status: 404 });
  const body = jpg ? await sharp(file).jpeg({ quality: 82 }).toBuffer() : file;
  return new Response(new Uint8Array(body), {
    headers: {
      'content-type': jpg ? 'image/jpeg' : 'image/webp',
      // Файлын нэр нь агуулгаас нь гардаг тул хэзээ ч өөрчлөгдөхгүй.
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}
