import type { Metadata } from 'next';
import Link from 'next/link';
import { AdvisorChat } from '@/components/advisor/chat';
import { Photo } from '@/components/ui/photo';
import { formatPrice } from '@/domain/format';
import { connected } from '@/server/env';
import { getDetail } from '@/server/listings/detail';
import { countListings } from '@/server/listings/search';

export const metadata: Metadata = {
  title: 'AI зөвлөхтэй машин сонгох', description: 'Төсөв, юунд унахаа энгийнээр бичихэд сайтад зарагдаж байгаа машинаас тохирохыг нь олж өгнө.', alternates: { canonical: '/zuvluh' },
};

export default async function AdvisorPage({ searchParams }: { searchParams: Promise<{ q?: string; listing?: string }> }) {
  const { q, listing } = await searchParams;
  const id = Number(listing);
  const [d, total] = await Promise.all([Number.isInteger(id) && id > 0 ? getDetail(id) : null, countListings({})]);
  const car = d?.listing.status === 'active' ? d.card : null;
  return (
    <div className="wrap flex min-h-[calc(100dvh-8.5rem)] max-w-5xl! flex-col pt-6 sm:pt-9">
      <h1>AI зөвлөх</h1>
      {car ? (
        <Link href={car.href} className="mt-3 flex w-fit max-w-full items-center gap-3 rounded-box border border-line bg-plate p-2 pr-4 hover:border-ink">
          {car.photos[0] && <Photo src={car.photos[0]} alt="" sizes="6rem" className="h-15 w-20 shrink-0 rounded-plate object-cover" />}
          <span className="min-w-0"><span className="block truncate font-semibold">{car.title}, {car.years}</span><span className="num text-xl">{formatPrice(car.price)}</span></span>
        </Link>
      ) : <p className="mt-1.5 max-w-prose">{listing && <b className="font-semibold">Энэ зар идэвхгүй болсон байна. </b>}Төсөв, юунд унахаа энгийнээр бичээрэй. Одоо зарагдаж байгаа {total} машинаас тохирохыг нь олж, яагаад гэдгийг нь хэлнэ.</p>}
      <AdvisorChat key={car?.id ?? 0} listing={car?.id} start={q?.slice(0, 1000)} simple={!connected.claude()} />
    </div>
  );
}
