'use client';
import { ImagePlus, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { MAX_PHOTOS, MIN_PHOTOS } from '@/domain/listing-input';
import { Photo } from '../ui/photo';
import { useToast } from '../ui/toast';
import { why } from '../site/net';

export type Shot = { src: string; w?: number; h?: number };

/** Утасны 5–10 МБ зургийг явуулахаас өмнө багасгана: гар утасны интернэтээр хэдэн секундэд орно. */
async function shrink(file: File): Promise<Blob> {
  if (file.size < 900_000) return file;
  try {
    const image = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * k);
    canvas.height = Math.round(image.height * k);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return (await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.86))) ?? file;
  } catch {
    return file;
  }
}

export function PhotoPicker({ value, onChange, error }: { value: Shot[]; onChange: (next: (old: Shot[]) => Shot[]) => void; error?: string }) {
  const [waiting, setWaiting] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const add = async (files: File[]) => {
    const list = files.slice(0, MAX_PHOTOS - value.length);
    if (files.length > list.length) toast(`Нийт ${MAX_PHOTOS} хүртэл зураг орно.`, { bad: true });
    setWaiting((n) => n + list.length);
    // Гурав гурваар нь зэрэг явуулна, сонгосон дарааллыг нь хадгална.
    const done: (Shot | null)[] = Array(list.length).fill(null);
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const i = next++;
        try {
          const body = new FormData();
          body.append('photo', await shrink(list[i]), 'photo.jpg');
          const r = await fetch('/api/photos', { method: 'POST', body });
          const d = await r.json().catch(() => null);
          // Vercel 4.5 МБ-аас том хүсэлтийг сайтад хүргэлгүй, тайлбаргүй буцаадаг.
          if (!r.ok || !d) throw new Error(d?.message ?? (r.status === 413 ? 'Зураг хэт том байна. Өөр зураг сонгоно уу.' : 'Зураг орсонгүй. Дахин оролдоно уу.'));
          done[i] = d;
        } catch (e) {
          toast(why(e), { bad: true });
        }
        setWaiting((n) => n - 1);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    onChange((old) => [...old, ...done.filter((x): x is Shot => !!x && !old.some((o) => o.src === x.src))]);
  };
  const small = 'grid size-11 place-items-center rounded-plate bg-white/92 text-ink shadow-sm hover:bg-white';
  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
        {value.map((p, i) => (
          <li key={p.src} className={`relative overflow-hidden rounded-box border border-line bg-gravel ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
            <Photo src={p.src} alt={`${i + 1}-р зураг`} sizes={i === 0 ? '50vw' : '30vw'} className="aspect-4/3 size-full object-cover" />
            {i === 0 && <span className="absolute bottom-2 left-2 rounded-plate bg-ink/80 px-2 py-0.5 text-sm font-semibold text-white">Нүүр зураг</span>}
            <span className="absolute top-1 right-1 flex gap-1">
              {i > 0 && <button type="button" className={small} aria-label={`${i + 1}-р зургийг нүүр болгох`} onClick={() => onChange((old) => [old[i], ...old.filter((_, k) => k !== i)])}><Star aria-hidden className="size-4.5" /></button>}
              <button type="button" className={small} aria-label={`${i + 1}-р зургийг устгах`} onClick={() => onChange((old) => old.filter((_, k) => k !== i))}><Trash2 aria-hidden className="size-4.5" /></button>
            </span>
          </li>
        ))}
        {Array.from({ length: waiting }, (_, i) => <li key={i} className="aspect-4/3 animate-pulse rounded-box bg-line"><span className="sr-only">Зураг орж байна</span></li>)}
        {value.length + waiting < MAX_PHOTOS && (
          <li className={value.length ? '' : 'col-span-full'}>
            <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); void add([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))); }}
              className={`flex size-full flex-col items-center justify-center gap-1.5 rounded-box border-2 border-dashed p-3 text-center font-semibold hover:border-ink hover:bg-gravel ${value.length ? 'aspect-4/3' : 'min-h-40'} ${error ? 'border-stop' : 'border-muted/50'}`}>
              <ImagePlus aria-hidden className="size-7" />{value.length ? 'Нэмэх' : 'Зураг сонгох'}
              {!value.length && <span className="max-w-sm text-[.9375rem] font-normal text-muted">Дор хаяж {MIN_PHOTOS} зураг. Урд, хойд, хажуу тал, салон, самбар, моторыг нь аваарай.</span>}
            </button>
          </li>
        )}
      </ul>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {error && <p role="alert" className="mt-2 font-semibold text-stop">{error}</p>}
    </div>
  );
}
