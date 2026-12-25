import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/button';
import { Photo } from '@/components/ui/photo';
import { formatKm, formatPrice, formatPriceFull } from '@/domain/format';
import { engineText, isId, type Card } from '@/lib/listing';
import { cardsByIds } from '@/server/listings/search';

export const metadata: Metadata = { title: 'Машин харьцуулах', robots: { index: false } };

const AVERAGE = 'Ижил машины дундаж';
/** Утсан дээр хажуу тийш гүйлгэхэд мөрийн нэр байрандаа үлдэнэ. */
const SIDE = 'sticky left-0 z-10 bg-plate pr-2 max-sm:pl-4';

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = ((await searchParams).ids ?? '').split(',').map(Number).filter(isId).slice(0, 4);
  const cards = await cardsByIds(ids);
  if (cards.length < 2) {
    return <div className="wrap grid justify-items-start gap-4 py-10"><h1>Машин харьцуулах</h1><p>Харьцуулахын тулд хоёроос дөрвөн машин сонгоно.</p><ButtonLink href="/hadgalsan">Хадгалсан машинаас сонгох</ButtonLink></div>;
  }
  /** Зөвхөн энд байгаа машинуудын хооронд. Бүгд ижил бол тэмдэглэхгүй. */
  const best = (of: (c: Card) => number | null, pick: (...n: number[]) => number) => {
    const all = cards.map(of).filter((n): n is number => !!n);
    const top = pick(...all);
    return all.length > 1 && all.some((n) => n !== top) ? top : null;
  };
  const cheap = best((c) => c.price, Math.min), low = best((c) => c.mileage, Math.min), fresh = best((c) => Number(c.years.slice(0, 4)), Math.max);
  const mark = (on: boolean, text: string) => on && <>{' '}<span className="rounded-plate bg-good-soft px-1.5 text-sm font-semibold whitespace-nowrap text-good">{text}</span></>;
  const rows: [string, (c: Card) => ReactNode][] = [
    ['Он', (c) => <>{c.years}{mark(Number(c.years.slice(0, 4)) === fresh, 'Шинэ')}</>],
    ['Явсан', (c) => (c.mileage === null ? '' : <>{formatKm(c.mileage)}{mark(c.mileage === low, 'Бага')}</>)],
    [AVERAGE, (c) => (c.market ? `${formatPrice(c.market.median)} (${c.market.count} зар)` : '')],
    ['Сард төлөх', (c) => (c.monthly ? `${formatPriceFull(Math.round(c.monthly.amount / 1000) * 1000)} орчим, ${c.monthly.downPercent}% урьдчилгаа` : '')],
    ['Хөдөлгүүр', engineText], ['Хурдны хайрцаг', (c) => c.gearbox], ['Хөтлөгч', (c) => c.drive], ['Хүрд', (c) => c.steering],
    ['Дугаар', (c) => c.plate], ['Байршил', (c) => c.place], ['Зарагч', (c) => c.seller.name],
  ];
  return (
    <div className="wrap py-6 sm:py-9">
      <h1>{cards.length} машины харьцуулалт</h1>
      <div className="-mx-4 mt-5 overflow-x-auto sm:mx-0">
        <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: `${8 + cards.length * 11}rem` }}>
          <thead>
            <tr>
              <td className={`${SIDE} w-32`} />
              {cards.map((c) => (
                <th key={c.id} scope="col" className="p-2 text-left align-top font-normal">
                  <Link href={c.href} className="block hover:underline">
                    {c.photos[0] && <Photo src={c.photos[0]} alt="" sizes="16rem" className="aspect-4/3 w-full rounded-box object-cover" />}
                    <span className="mt-2 block font-semibold">{c.title}</span>
                  </Link>
                  <span className="num text-xl whitespace-nowrap">{formatPrice(c.price)}</span>{mark(!!c.price && c.price === cheap, 'Хямд')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.filter(([, v]) => cards.some((c) => v(c))).map(([name, v]) => (
              <tr key={name}>
                <th scope="row" className={`${SIDE} border-t border-line py-2 text-left align-top text-[.9375rem] font-normal text-muted`}>{name}</th>
                {cards.map((c) => <td key={c.id} className="border-t border-line p-2 align-top font-medium">{v(c) || <span className="font-normal text-muted">{name === AVERAGE ? 'Ижил зар цөөн' : 'Бичээгүй'}</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-7 flex flex-wrap gap-2.5">
        <ButtonLink href={`/zuvluh?q=${encodeURIComponent(`Дараах заруудыг харьцуулаад аль нь надад тохирохыг хэлээч: ${cards.map((c) => `№${c.id}`).join(', ')}`)}`}>AI зөвлөхөөр харьцуулуулах</ButtonLink>
        <ButtonLink href="/hadgalsan" kind="plain">Өөр машин сонгох</ButtonLink>
      </div>
    </div>
  );
}
