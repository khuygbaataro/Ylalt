import { Heart, Plus, UserRound } from 'lucide-react';
import Link from 'next/link';
import { getUser, isStaff } from '@/server/session';
import { buttonClass } from '../ui/button';
import { FavoriteSync } from '../car/favorite';
import { Logo } from './logo';
import { NavLink } from './nav-link';

export const LINKS = [
  { href: '/mashin', label: 'Машин хайх' },
  { href: '/zuvluh', label: 'AI зөвлөх' },
  { href: '/unelgee', label: 'Үнийн лавлах' },
  { href: '/hudaldaa', label: 'Авто худалдаа' },
];

export async function Header() {
  const user = await getUser();
  const icon = 'inline-flex min-h-11 items-center gap-2 rounded-box px-2.5 text-[.9375rem] font-medium hover:bg-gravel';
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-plate">
      <div className="wrap flex h-16 items-center gap-1">
        <Link href="/" className="mr-4 py-2"><Logo className="h-6 sm:h-6.5" /></Link>
        <nav aria-label="Үндсэн цэс" className="hidden items-center lg:flex">
          {LINKS.map((l) => <NavLink key={l.href} href={l.href}>{l.label}</NavLink>)}
          {isStaff(user) && <NavLink href="/admin">Админ</NavLink>}
        </nav>
        <span className="flex-1" />
        <Link href="/hadgalsan" className={icon} aria-label="Хадгалсан"><Heart aria-hidden className="size-5.5" /><span className="hidden xl:inline">Хадгалсан</span></Link>
        <Link href={user ? '/minii' : '/nevtreh'} className={icon}>
          <UserRound aria-hidden className="size-5.5" />
          <span className="max-w-32 truncate max-sm:sr-only">{user ? user.name.split(' ')[0] : 'Нэвтрэх'}</span>
        </Link>
        <Link href="/zar-oruulah" className={buttonClass({}, 'ml-1 max-lg:hidden')}><Plus aria-hidden className="size-5" />Зар нэмэх</Link>
      </div>
      {user && <FavoriteSync userId={user.id} />}
    </header>
  );
}
