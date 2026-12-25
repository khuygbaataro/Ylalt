'use client';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Цонх. Утсанд доороос гарч ирнэ, том дэлгэцэнд голд. Esc, гадна талд дарахад хаагдана. */
export function Sheet({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`slide sm:rise m-0 mt-auto max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-board bg-plate p-0 backdrop:bg-ink/55 open:flex sm:m-auto sm:max-h-[86dvh] sm:rounded-board ${wide ? 'sm:w-[52rem]' : 'sm:w-[32rem]'}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-line py-2 pr-2 pl-5">
        <h2 className="text-xl!">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Хаах" className="grid size-11 place-items-center rounded-box hover:bg-ink/6"><X aria-hidden /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{open && children}</div>
      {footer && <footer className="shrink-0 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</footer>}
    </dialog>
  );
}
