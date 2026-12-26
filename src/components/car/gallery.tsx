'use client';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Photo } from '../ui/photo';

/** Гараар гүйлгэдэг зургийн цомог. Дарахад бүтэн дэлгэцээр нээгдэнэ. */
export function Gallery({ photos, title }: { photos: string[]; title: string }) {
  const [at, setAt] = useState(0);
  const [full, setFull] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (full) dialog.current?.showModal();
  }, [full]);
  if (!photos.length) return <div className="grid aspect-4/3 place-items-center rounded-box border border-line bg-plate text-muted">Зураг оруулаагүй байна</div>;
  return (
    <div>
      <div className="overflow-hidden bg-ink max-sm:-mx-4 sm:rounded-box">
        <Track photos={photos} title={title} at={at} onAt={setAt} onOpen={() => setFull(true)} />
      </div>
      <ul className="no-bar mt-2 hidden gap-2 overflow-x-auto p-1 sm:flex">
        {photos.map((src, i) => (
          <li key={src} className="shrink-0">
            <button type="button" onClick={() => setAt(i)} aria-label={`${i + 1}-р зураг`} aria-current={i === at}
              className={`block h-16 w-22 overflow-hidden rounded-plate border-2 ${i === at ? 'border-ink' : 'border-transparent opacity-75 hover:opacity-100'}`}>
              <Photo src={src} alt="" sizes="88px" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {full && (
        <dialog ref={dialog} aria-label="Зургууд" onClose={() => setFull(false)} className="on-dark m-0 h-dvh max-h-none w-screen max-w-none bg-ink text-white backdrop:bg-ink">
          <Track photos={photos} title={title} at={at} onAt={setAt} full />
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Хаах" className="absolute top-3 right-3 grid size-12 place-items-center rounded-box bg-ink/75 hover:bg-white hover:text-ink"><X aria-hidden /></button>
        </dialog>
      )}
    </div>
  );
}

/** Утсанд 1600 биш, 960 цэгийн зураг хангалттай тод: хоёр дахин бага дата зарцуулна. Томоор үзэхэд 1600-г нь авна. */
const SIZES = '(min-width: 1024px) 52rem, (min-width: 640px) 100vw, 66vw';

function Track({ photos, title, at, onAt, onOpen, full }: {
  photos: string[]; title: string; at: number; onAt: (i: number) => void; onOpen?: () => void; full?: boolean;
}) {
  const box = useRef<HTMLUListElement>(null);
  const first = useRef(true);
  const mine = useRef(at);
  useEffect(() => {
    const el = box.current;
    if (!el || (!first.current && mine.current === at)) return;
    mine.current = at;
    el.scrollTo({ left: el.clientWidth * at, behavior: first.current ? 'instant' : 'smooth' });
    first.current = false;
  }, [at]);
  // Гүйлгэж дуусахад л аль зураг дээр зогссоныг тэмдэглэнэ. Эс бөгөөс товчны хөдөлгөөнтэй зөрчилдөнө.
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onScroll = () => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => {
      const el = box.current;
      if (!el) return;
      const i = Math.round(el.scrollLeft / el.clientWidth);
      mine.current = i;
      onAt(i);
    }, 90);
  };
  const go = (step: number) => onAt(Math.min(photos.length - 1, Math.max(0, at + step)));
  const arrow = 'absolute top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-box bg-white/90 text-ink hover:bg-white sm:grid disabled:hidden';
  return (
    <div className="group relative" onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
      <ul ref={box} onScroll={onScroll} className="no-bar flex snap-x snap-mandatory overflow-x-auto">
        {photos.map((src, i) => (
          <li key={src} className={`w-full shrink-0 snap-center ${full ? 'h-dvh' : 'aspect-4/3 lg:aspect-3/2'}`}>
            {full
              ? <Photo src={src} alt={`${title}, ${i + 1}-р зураг`} sizes="100vw" eager={i === at} className="size-full object-contain" />
              : <button type="button" onClick={onOpen} aria-label={`${i + 1}-р зургийг томоор үзэх`} className="block size-full cursor-zoom-in"><Photo src={src} alt={`${title}, ${i + 1}-р зураг`} sizes={SIZES} eager={i === 0} className="size-full object-contain" /></button>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => go(-1)} disabled={at === 0} aria-label="Өмнөх зураг" className={`${arrow} left-3`}><ChevronLeft aria-hidden /></button>
      <button type="button" onClick={() => go(1)} disabled={at === photos.length - 1} aria-label="Дараагийн зураг" className={`${arrow} right-3`}><ChevronRight aria-hidden /></button>
      <span className="num pointer-events-none absolute right-3 bottom-3 rounded-plate bg-ink/75 px-2 text-white">{at + 1}/{photos.length}</span>
    </div>
  );
}
