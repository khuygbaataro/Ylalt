import { Car } from 'lucide-react';
import { photoSrcSet, photoUrl } from '@/lib/listing';

/** Машины зураг. Утсанд жижиг, том дэлгэцэнд томыг нь browser өөрөө сонгоно. */
export function Photo({ src, alt, sizes, eager, className = '' }: {
  src: string | undefined; alt: string; sizes: string; eager?: boolean; className?: string;
}) {
  if (!src) {
    return (
      <span className={`grid place-items-center bg-line/60 text-muted ${className}`}>
        <span className="flex flex-col items-center gap-1 text-sm"><Car aria-hidden className="size-8" strokeWidth={1.5} />Зураггүй</span>
      </span>
    );
  }
  return (
    // Хэмжээг Cloudinary, /media өөрсдөө бэлдэх тул next/image хэрэггүй.
    <img src={photoUrl(src, 960)} srcSet={photoSrcSet(src)} sizes={sizes} alt={alt} loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined} decoding="async" className={`bg-line/60 object-cover ${className}`} />
  );
}
