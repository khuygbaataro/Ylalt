'use client';
import { House, MessageCircle, Plus, Search, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const on = usePathname().startsWith(href);
  return (
    <Link href={href} aria-current={on ? 'page' : undefined}
      className="relative inline-flex h-16 items-center px-3 text-[.9375rem] font-medium after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] hover:after:bg-line aria-[current]:after:bg-brand">
      {children}
    </Link>
  );
}

const TABS = [
  { href: '/', label: 'Нүүр', icon: House },
  { href: '/mashin', label: 'Хайх', icon: Search },
  { href: '/zar-oruulah', label: 'Зар нэмэх', icon: Plus },
  { href: '/zuvluh', label: 'AI зөвлөх', icon: MessageCircle },
  { href: '/minii', label: 'Миний', icon: UserRound },
] as const;

/** Утасны доод цэс. Өөрийн доод товчтой хуудсанд (машин, зар нэмэх, яриа) давхардуулахгүй. */
export function TabBar() {
  const path = usePathname();
  if (/^\/(?:zar|zar-oruulah|zuvluh|admin|messenger)(?:\/|$)/.test(path)) return null;
  return (
    <nav aria-label="Доод цэс" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-plate pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const on = href === '/' ? path === '/' : path.startsWith(href);
          const add = href === '/zar-oruulah';
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? 'page' : undefined}
                className="flex h-16 flex-col items-center justify-center gap-0.5 text-[.8125rem] font-medium whitespace-nowrap text-muted max-[21.5rem]:text-xs aria-[current]:text-ink aria-[current]:shadow-[inset_0_3px_0_var(--color-brand)]">
                <span className={add ? 'grid h-7 w-11 place-items-center rounded-lg bg-brand text-ink' : 'grid h-7 place-items-center'}>
                  <Icon aria-hidden className="size-5.5" strokeWidth={on || add ? 2.6 : 2} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
