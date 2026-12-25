import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Results, resultTitle } from '@/components/search/results';
import { parseFilters, searchHref, splitCarKey } from '@/domain/filters';
import { searchFilters, understandSearch } from '@/domain/understand';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseFilters(await searchParams);
  const { make, model, series } = f.cars.length === 1 ? splitCarKey(f.cars[0]) : { make: null, model: null, series: null };
  return {
    title: f.cars.length || f.body.length === 1 ? `${resultTitle(f)} зарна` : 'Машин зарна',
    description: 'Марк, он, үнэ, хүрд, дугаараар шүүж машинаа олоорой.',
    alternates: { canonical: ['/mashin', make, model, series].filter(Boolean).join('/') },
  };
}

export default async function SearchPage({ searchParams }: Props) {
  const f = parseFilters(await searchParams);
  // "prius 41 25 саяас доош" гэж бичсэнийг шүүлтүүр болгож, хүн харж, засаж болохоор хаягт нь оруулна.
  if (f.q) {
    const wanted = understandSearch(f.q);
    // Зөвхөн «машин», «зарна» гэх мэт үг бичсэн бол бүх зарыг харуулна.
    if (wanted.understood || (!wanted.rest.length && f.q.length > 2)) {
      const w = Object.entries(searchFilters(wanted)).filter(([k, v]) => k === 'q' || (Array.isArray(v) ? v.length : v !== null && v !== false && k !== 'page' && !(k === 'sort' && v === 'recommended')));
      // «Анхны машин», «өвөл сайн асдаг» гэхийг шүүж болохгүй, зөвлөх сонгож өгнө.
      if (wanted.uses.length && w.length === 1) redirect(`/zuvluh?q=${encodeURIComponent(f.q)}`);
      redirect(searchHref({ ...f, ...Object.fromEntries(w), page: 1 }));
    }
  }
  return <Results filters={f} />;
}
