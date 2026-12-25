'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ComponentProps } from 'react';
import { emptyFilters, filtersToParams, searchHref } from '@/domain/filters';
import { formatNumber } from '@/domain/format';
import type { MakeFacet } from '@/server/listings/search';
import { Button } from '../ui/button';
import { Select } from '../ui/field';

const YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: YEAR - 1999 }, (_, i) => YEAR - i);
const PRICES = [10, 15, 20, 25, 30, 40, 50, 70, 100, 150];

/** Нүүрний дөрвөн сонголт: марк, загвар, он, үнэ. Хэдэн машин тохирохыг товч дээрээ хэлнэ. */
export function QuickFilter({ facets, total }: { facets: MakeFacet[]; total: number }) {
  const router = useRouter();
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [price, setPrice] = useState('');
  const [found, setFound] = useState<number | null>(total);
  const car = model || make;
  const filters = { ...emptyFilters(), cars: car ? [car] : [], yearMin: Number(year) || null, priceMax: Number(price) || null };
  const query = filtersToParams(filters).toString();

  useEffect(() => {
    if (!query) return;
    const stop = new AbortController();
    fetch(`/api/count?${query}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : { count: null }))
      .then((d: { count: number | null }) => setFound(d.count))
      .catch(() => { if (!stop.signal.aborted) setFound(null); });
    return () => stop.abort();
  }, [query]);

  const n = query ? found : total;
  const makes = make ? facets.filter((m) => m.key === make) : facets;
  return (
    <form className="grid grid-cols-2 gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]" onSubmit={(e) => { e.preventDefault(); router.push(searchHref(filters)); }}>
      <Pick aria-label="Марк" value={make} onChange={(e) => { setMake(e.target.value); setModel(''); }}>
        <option value="">Марк</option>
        {facets.map((m) => <option key={m.key} value={m.key}>{m.name} ({formatNumber(m.count)})</option>)}
      </Pick>
      <Pick aria-label="Загвар" value={model} onChange={(e) => setModel(e.target.value)}>
        <option value="">Загвар</option>
        {makes.map((m) => (
          <optgroup key={m.key} label={m.name}>
            {m.models.flatMap((x) => [
              <option key={x.key} value={x.key}>{x.name} ({formatNumber(x.count)})</option>,
              ...(x.series.length > 1 ? x.series.map((s) => <option key={s.key} value={s.key}>{x.name} {s.name} ({formatNumber(s.count)})</option>) : []),
            ])}
          </optgroup>
        ))}
      </Pick>
      <Pick aria-label="Үйлдвэрлэсэн он" value={year} onChange={(e) => setYear(e.target.value)}>
        <option value="">Он</option>
        {YEARS.map((y) => <option key={y} value={y}>{y} оноос</option>)}
      </Pick>
      <Pick aria-label="Үнэ" value={price} onChange={(e) => setPrice(e.target.value)}>
        <option value="">Үнэ</option>
        {PRICES.map((p) => <option key={p} value={p * 1_000_000}>{p} сая хүртэл</option>)}
      </Pick>
      <Button type="submit" kind="dark" className="col-span-2 min-h-12! lg:col-span-1">
        <span aria-live="polite">{n ? `${formatNumber(n)} машин үзэх` : n === 0 ? 'Тохирох зар алга' : 'Хайх'}</span>
      </Button>
    </form>
  );
}

const Pick = (props: ComponentProps<'select'>) => <Select className="min-h-12! border-transparent! bg-gravel! font-medium" {...props} />;
