import { ImageIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatAgo, formatKm, formatPrice } from '@/domain/format';
import type { Card } from '@/lib/listing';
import { Photo } from '../ui/photo';
import { Plate, Tag, VipSign } from '../ui/signs';
import { FavoriteButton } from './favorite';

/** Утсанд хажуугаараа (нэг дэлгэцэнд 4 машин), том дэлгэцэнд босоо. */
export function CarCard({ card: c, eager, note }: { card: Card; eager?: boolean; note?: string }) {
  const engine = [c.engine, c.fuel.toLowerCase()].filter(Boolean).join(' ');
  const facts = [c.mileage !== null && formatKm(c.mileage), engine].filter(Boolean).join(', ');
  const more = [c.steering && `${c.steering} хүрд`, c.plate, c.drive].filter(Boolean).join(', ');
  return (
    <article className="group relative flex overflow-hidden rounded-box border border-line bg-plate transition-colors hover:border-ink/60 sm:flex-col">
      <div className="relative w-[37%] shrink-0 sm:w-full">
        <Photo src={c.photos[0]} alt="" eager={eager} sizes="(min-width: 1280px) 300px, (min-width: 640px) 33vw, 37vw" className="aspect-[4/3] size-full max-sm:absolute max-sm:inset-0 max-sm:aspect-auto" />
        {c.vip && <span className="absolute top-1.5 left-1.5"><VipSign size={40} label="VIP зар" /></span>}
        {c.status !== 'active' && (
          <span className="absolute inset-x-0 bottom-0 bg-ink text-center font-semibold text-white">
            {c.status === 'sold' && <span aria-hidden className="chequer block h-3" />}
            <span className="block py-1">{c.status === 'sold' ? 'Зарагдсан' : 'Идэвхгүй'}</span>
          </span>
        )}
        {c.status === 'active' && c.photoCount > 1 && (
          <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-plate bg-ink/70 px-1.5 text-[.8125rem] font-medium text-white"><ImageIcon aria-hidden className="size-3.5" />{c.photoCount}</span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-3 sm:px-4 sm:pt-3.5 sm:pb-3">
        <p className="num pr-9 text-[1.375rem] leading-tight">
          {formatPrice(c.price)}
          {c.oldPrice && <s className="ml-2 text-sm font-normal text-muted">{formatPrice(c.oldPrice).replace(' ₮', '')}</s>}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 text-base! leading-snug! font-medium! tracking-normal!">
            <Link href={c.href} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-box focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-ink">{c.title}</Link>
          </h3>
          <Plate>{c.years}</Plate>
        </div>
        <p className="mt-1.5 text-[.875rem] leading-snug">{facts}</p>
        {more && <p className="mt-0.5 text-[.875rem] leading-snug text-muted">{more}</p>}
        {note && <p className="mt-2 border-t border-line pt-2 text-[.9375rem] leading-snug">{note}</p>}
        {(c.rating === 'low' || c.monthly) && (
          <p className="mt-2 flex flex-wrap items-center gap-1.5">
            {c.rating === 'low' && <Tag tone="good">Үнэ боломжийн</Tag>}
            {c.monthly && <Tag>Сард {formatPrice(Math.round(c.monthly.amount / 1000) * 1000)} орчим</Tag>}
          </p>
        )}
        <p className="mt-auto flex justify-between gap-2 pt-2 text-[.8125rem] text-muted">
          <span className="truncate">{c.place}</span>
          {c.publishedAt && <time dateTime={c.publishedAt} className="shrink-0">{formatAgo(c.publishedAt)}</time>}
        </p>
      </div>
      <FavoriteButton id={c.id} className="absolute! top-0.5 right-0.5 size-11 rounded-box sm:top-1.5 sm:right-1.5 sm:size-10 sm:bg-plate/90 sm:hover:bg-plate" />
    </article>
  );
}

export function CardGrid({ cards, eager = 0, cols = 'lg:grid-cols-4', children }: { cards: Card[]; eager?: number; cols?: string; children?: ReactNode }) {
  return (
    <ul className={`grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 ${cols}`}>
      {cards.map((c, i) => <li key={c.id} className="*:h-full"><CarCard card={c} eager={i < eager} /></li>)}
      {children}
    </ul>
  );
}
