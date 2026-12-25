import { BadgeCheck, Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CardGrid } from '@/components/car/card';
import { buttonClass, ButtonLink } from '@/components/ui/button';
import { emptyFilters, searchHref } from '@/domain/filters';
import { formatPhone } from '@/domain/format';
import { getDealer } from '@/server/listings/detail';
import { searchListings } from '@/server/listings/search';

type Props = { params: Promise<{ slug: string }> };
const load = cache(async (slug: string) => (await getDealer(slug)) ?? notFound());

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await load((await params).slug);
  return { title: d.name, description: [`${d.name} авто худалдааны машинууд`, d.address, d.hours].filter(Boolean).join('. '), alternates: { canonical: `/hudaldaa/${d.slug}` } };
}

export default async function DealerPage({ params }: Props) {
  const d = await load((await params).slug);
  const filters = { ...emptyFilters(), dealer: d.slug };
  const { cards, vip, total } = await searchListings(filters);
  return (
    <div className="wrap py-6 sm:py-9">
      <header className="rounded-board bg-gravel p-5 sm:p-8">
        <h1 className="flex flex-wrap items-center gap-2">{d.name}{d.verified && <BadgeCheck role="img" aria-label="Баталгаажсан" className="size-7 fill-brand" />}</h1>
        {d.about && <p className="mt-2 max-w-prose">{d.about}</p>}
        <ul className="mt-4 grid gap-1.5">
          {d.address && <li className="flex gap-2.5"><MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />{d.address}</li>}
          {d.hours && <li className="flex gap-2.5"><Clock aria-hidden className="mt-0.5 size-5 shrink-0" />{d.hours}</li>}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {d.phones.map((p) => <a key={p} href={`tel:${p}`} className={buttonClass()}><Phone aria-hidden className="size-5" />{formatPhone(p)}</a>)}
          {d.mapUrl && <a href={d.mapUrl} target="_blank" rel="noopener noreferrer" className={buttonClass({ kind: 'plain' })}><MapPin aria-hidden className="size-5" />Газрын зураг</a>}
          {d.website && <a href={d.website} target="_blank" rel="noopener noreferrer" className={buttonClass({ kind: 'plain' })}><ExternalLink aria-hidden className="size-5" />Сайт</a>}
        </div>
      </header>
      <h2 className="mt-9 mb-4">Зарж байгаа {total} машин</h2>
      <CardGrid cards={[...vip.filter((v) => !cards.some((c) => c.id === v.id)), ...cards]} eager={4} />
      {total > cards.length && <ButtonLink href={searchHref(filters)} kind="plain" size="lg" className="mt-6">Бүх {total} машиныг харах</ButtonLink>}
    </div>
  );
}
