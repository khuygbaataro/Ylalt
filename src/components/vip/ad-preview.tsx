import { site } from '@/config/site';
import { Photo } from '../ui/photo';

/** Facebook дээр ойролцоогоор ингэж харагдана. Бичвэр нь жинхэнэ илгээх бичвэр. */
export function AdPreview({ text, photo }: { text: { message: string; name: string; description: string }; photo: string | undefined }) {
  return (
    <figure>
      <div className="overflow-hidden rounded-box border border-line bg-plate">
        <div className="flex items-center gap-2.5 p-3">
          <img src="/icon-512.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-full" />
          <span className="leading-tight"><b className="block">{site.name}</b><span className="text-sm text-muted">Зар сурталчилгаа</span></span>
        </div>
        <p className="px-3 pb-3 leading-snug">{text.message}</p>
        <Photo src={photo} alt="" sizes="(min-width: 1024px) 26rem, 92vw" className="aspect-[1.91/1] w-full" />
        <div className="flex items-center gap-3 bg-gravel p-3">
          <span className="min-w-0 flex-1 leading-snug"><b className="block truncate">{text.name}</b><span className="line-clamp-2 text-[.9375rem] text-muted">{text.description}</span></span>
          <span className="shrink-0 rounded-plate bg-line px-3 py-1.5 text-[.9375rem] font-semibold">Дэлгэрэнгүй</span>
        </div>
      </div>
      <figcaption className="mt-2 text-[.9375rem] text-muted">Facebook дээр ойролцоогоор ингэж харагдана. Дарсан хүн таны зарын хуудсанд орно.</figcaption>
    </figure>
  );
}
