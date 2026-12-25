import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import Link from 'next/link';
import { activeChips, carKeyLabel, emptyFilters, searchHref, type Filters } from '@/domain/filters';
import { formatNumber } from '@/domain/format';
import { BODY_GROUPS, labelOf } from '@/domain/options';
import { carFacets, searchListings, type SearchResult } from '@/server/listings/search';
import { CardGrid } from '../car/card';
import { buttonClass, ButtonLink } from '../ui/button';
import { inputClass } from '../ui/field';
import { VipGrid } from '../car/vip-grid';
import { VipSign } from '../ui/signs';
import { FilterAside, FilterSheet } from './filter-panel';
import { SaveSearch, SortSelect } from './toolbar';

export const resultTitle = (f: Filters): string =>
  f.cars.length === 1 ? carKeyLabel(f.cars[0], true) : f.cars.length > 1 ? f.cars.map((c) => carKeyLabel(c)).join(', ')
    : f.body.length === 1 ? `${labelOf(BODY_GROUPS, f.body[0])} машин` : 'Бүх машин';

export async function Results({ filters: f }: { filters: Filters }) {
  const [found, facets] = await Promise.all([searchListings(f), carFacets(f)]);
  const chips = activeChips(f);
  return (
    <div className="wrap grid gap-6 py-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:py-6">
      <aside aria-label="Шүүлтүүр" className="hidden lg:block"><FilterAside filters={f} facets={facets} /></aside>
      <section className="min-w-0">
        <form action="/mashin" role="search" className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-5 text-muted" />
          <input name="q" type="search" enterKeyHint="search" autoComplete="off" aria-label="Марк, загвар, үнэ, он" placeholder="Prius 41, 25 саяас доош" className={`${inputClass()} pl-10`} />
        </form>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 sm:flex sm:flex-wrap">
          <h1 className="sm:mr-auto">{resultTitle(f)} <span className="text-[.6em] font-normal whitespace-nowrap text-muted">{formatNumber(found.total)} зар</span></h1>
          <SaveSearch filters={f} />
          <div className="flex gap-2 max-sm:col-span-full">
            <span className="lg:hidden"><FilterSheet filters={f} facets={facets} total={found.total} /></span>
            <SortSelect filters={f} />
          </div>
        </div>
        {chips.length > 0 && (
          <ul aria-label="Сонгосон шүүлтүүр" className="mt-3 flex flex-wrap gap-2">
            {chips.map((c) => (
              <li key={c.id} className="max-w-full"><Link href={searchHref(c.without)} scroll={false} aria-label={`${c.label}: хасах`} className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg wrap-anywhere bg-ink pr-2 pl-3 font-medium text-white hover:bg-ink/85">{c.label}<X aria-hidden className="size-4 shrink-0" /></Link></li>
            ))}
            {chips.length > 1 && <li><Link href={searchHref({ ...emptyFilters(), sort: f.sort })} scroll={false} className="inline-flex min-h-9 items-center px-2 font-medium underline underline-offset-4">Бүгдийг арилгах</Link></li>}
          </ul>
        )}

        {found.vip.length > 0 && (
          <section aria-label="VIP зарууд" className="mt-5 rounded-board bg-gravel p-3 sm:p-4">
            <div className="mb-3 flex items-center gap-2.5"><VipSign size={36} /><h2>VIP зарууд</h2></div>
            <VipGrid cards={found.vip} per={3} eager={2} />
          </section>
        )}
        {found.cards.length > 0 && <div className="mt-5"><CardGrid cards={found.cards} cols="lg:grid-cols-2 xl:grid-cols-3" eager={found.vip.length ? 0 : 3} /></div>}
        {found.total === 0 && <Nothing filters={f} relax={found.relax} alike={found.alike} />}
        {found.pages > 1 && <Pages filters={f} pages={found.pages} />}
      </section>
    </div>
  );
}

function Nothing({ filters, relax, alike }: { filters: Filters } & Pick<SearchResult, 'relax' | 'alike'>) {
  return (
    <div className="mt-6 rounded-board border border-line bg-plate p-6 sm:p-8">
      <h2>Яг ийм зар одоогоор алга</h2>
      {alike && <p className="mt-3"><Link href={searchHref(alike.filters)} className={buttonClass({ kind: 'main' })}>{alike.kind} машин үзэх ({formatNumber(alike.count)})</Link></p>}
      {relax.length > 0 && (
        <>
          <p className="mt-2">Нэг сонголтоо хасвал:</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {relax.map((r) => <li key={r.label} className="max-w-full"><Link href={searchHref(r.filters)} className={buttonClass({ kind: 'plain' }, 'max-w-full whitespace-normal! wrap-anywhere')}><s className="text-muted">{r.label}</s> {formatNumber(r.count)} зар</Link></li>)}
          </ul>
        </>
      )}
      <div className="mt-6 flex flex-wrap gap-2"><SaveSearch filters={filters} big /><ButtonLink href="/zuvluh" kind="quiet">AI зөвлөхөөс асуух</ButtonLink></div>
    </div>
  );
}

function Pages({ filters: f, pages }: { filters: Filters; pages: number }) {
  const near = [...new Set([1, f.page - 1, f.page, f.page + 1, pages])].filter((p) => p >= 1 && p <= pages);
  const to = (page: number) => searchHref({ ...f, page });
  return (
    <nav aria-label="Хуудас" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {f.page > 1 && <Link href={to(f.page - 1)} rel="prev" className={buttonClass({ kind: 'plain' })}><ChevronLeft aria-hidden className="size-5" />Өмнөх</Link>}
      {near.map((p, i) => (
        <span key={p} className="contents">
          {i > 0 && p - near[i - 1] > 1 && <span aria-hidden>…</span>}
          <Link href={to(p)} aria-current={p === f.page ? 'page' : undefined} className={buttonClass({ kind: p === f.page ? 'main' : 'plain' }, 'min-w-11 px-3!')}>{p}</Link>
        </span>
      ))}
      {f.page < pages && <Link href={to(f.page + 1)} rel="next" className={buttonClass({ kind: 'plain' })}>Дараах<ChevronRight aria-hidden className="size-5" /></Link>}
    </nav>
  );
}
