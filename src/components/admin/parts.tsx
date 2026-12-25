import Link from 'next/link';
import type { ReactNode } from 'react';
import { ButtonLink } from '../ui/button';

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1>{title}</h1>
      {children && <p className="mt-1.5 max-w-prose text-muted">{children}</p>}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) =>
  <p className="rounded-box border border-dashed border-line p-5">{children}</p>;

export const Box = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <div className={`min-w-0 rounded-box border border-line bg-plate p-3 sm:p-4 ${className}`}>{children}</div>;

/** Шүүлтүүрийн холбоосууд. */
export function Filter({ label, items }: { label: string; items: { href: string; label: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="no-bar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.on ? 'page' : undefined}
          className="flex min-h-11 shrink-0 items-center rounded-box border border-line bg-plate px-3.5 font-medium whitespace-nowrap hover:border-ink/60 aria-[current]:border-ink aria-[current]:bg-ink aria-[current]:text-white">
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Pager({ page, pages, total, href }: { page: number; pages: number; total: number; href: (page: number) => string }) {
  if (pages <= 1 && page <= 1) return null;
  return (
    <nav aria-label="Хуудаслалт" className="mt-5 flex flex-wrap items-center justify-between gap-3">
      {page > 1 ? <ButtonLink href={href(Math.min(page - 1, pages))} kind="plain">Өмнөх</ButtonLink> : <span />}
      <span className="text-muted">{page}-р хуудас, нийт {pages}. {total} мөр</span>
      {page < pages ? <ButtonLink href={href(page + 1)} kind="plain">Дараах</ButtonLink> : <span />}
    </nav>
  );
}

/** Хаягийн мөр угсарна: хоосон утгыг орхино. */
export function query(path: string, params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && !(k === 'page' && v === 1)) q.set(k, String(v));
  return q.size ? `${path}?${q}` : path;
}
