'use client';
import { useEffect, useState } from 'react';
import { useLocalList } from '@/lib/local-list';
import type { Card } from '@/lib/listing';
import { CarCard } from '../car/card';
import { FAVORITES } from '../car/favorite';
import { ButtonLink } from '../ui/button';
import { Check } from '../ui/field';

const MAX = 4;

export function SavedList() {
  const [ids] = useLocalList(FAVORITES);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const key = ids.join(',');
  useEffect(() => {
    const stop = new AbortController();
    const load = key ? fetch(`/api/cards?ids=${key}`, { signal: stop.signal }).then((r) => r.json()).then((d) => d.cards as Card[]) : Promise.resolve([]);
    load.then(setCards).catch(() => { if (!stop.signal.aborted) setCards([]); });
    return () => stop.abort();
  }, [key]);

  if (!cards) return <p className="mt-6 text-muted" role="status">Уншиж байна.</p>;
  const shown = cards.filter((c) => ids.includes(c.id));
  if (!shown.length) {
    return <div className="mt-6 grid justify-items-start gap-4"><p>Машины зурган дээрх зүрхийг дарахад энд хадгалагдана. Дараа нь хооронд нь харьцуулж болно.</p><ButtonLink href="/mashin">Машин хайх</ButtonLink></div>;
  }
  const chosen = picked.filter((id) => shown.some((c) => c.id === id));
  return (
    <>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {shown.map((c) => (
          <li key={c.id} className="flex flex-col">
            <CarCard card={c} />
            <Check checked={chosen.includes(c.id)} disabled={!chosen.includes(c.id) && chosen.length >= MAX} onChange={(e) => setPicked(e.target.checked ? [...chosen, c.id] : chosen.filter((x) => x !== c.id))}>Харьцуулах</Check>
          </li>
        ))}
      </ul>
      {shown.length > 1 && (
        <div className="above-tabs sticky z-20 mt-6 flex justify-center pb-3">
          {chosen.length > 1
            ? <ButtonLink href={`/haritsuulah?ids=${chosen.join(',')}`} size="lg" className="shadow-lg">{chosen.length} машиныг харьцуулах</ButtonLink>
            : <p className="rounded-box border border-line bg-plate px-4 py-2.5">Харьцуулах {chosen.length ? 'дахиад нэг' : 'хоёроос дөрвөн'} машинаа сонгоорой.</p>}
        </div>
      )}
    </>
  );
}
