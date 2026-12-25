'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Утсанд дээр хөндлөн гүйнэ, том дэлгэцэнд зүүн талд. */
export function AdminNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const list = useRef<HTMLUListElement>(null);
  // Утсанд одоогийн хуудасны нэр нь дэлгэцийн гадна үлдэхгүй.
  useEffect(() => {
    const box = list.current;
    const on = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && on) box.scrollLeft = on.offsetLeft - 16;
  }, [path]);
  return (
    <nav aria-label="Админ цэс">
      <ul ref={list} className="no-bar relative flex gap-1 overflow-x-auto px-4 py-2 lg:grid lg:overflow-visible lg:px-0 lg:py-0">
        {links.map((l) => {
          const on = l.href === '/admin' ? path === l.href : path.startsWith(l.href);
          return (
            <li key={l.href} className="shrink-0">
              <Link href={l.href} aria-current={on ? 'page' : undefined}
                className="flex min-h-11 items-center rounded-box px-3.5 font-semibold whitespace-nowrap hover:bg-ink/6 aria-[current]:bg-ink aria-[current]:text-white">
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
