'use client';
import { Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { safe } from '../site/net';
import { saveSearch } from '@/app/mashin/actions';
import { filtersToParams, searchHref, type Filters } from '@/domain/filters';
import { SORTS, type Sort } from '@/domain/options';
import { Button } from '../ui/button';
import { Select } from '../ui/field';
import { useToast } from '../ui/toast';

export function SortSelect({ filters }: { filters: Filters }) {
  const router = useRouter();
  return (
    <Select aria-label="Эрэмбэ" className="w-auto! max-sm:min-w-0 max-sm:flex-1 max-sm:pl-2.5" value={filters.sort} onChange={(e) => router.push(searchHref({ ...filters, sort: e.target.value as Sort, page: 1 }))}>
      {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
    </Select>
  );
}

/** Хайлтаа хадгалж, шинэ зар гарахад мэдэгдэл авна. */
export function SaveSearch({ filters, big }: { filters: Filters; big?: boolean }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const save = () => start(async () => {
    const r = await safe(saveSearch(filtersToParams({ ...filters, page: 1 }).toString()));
    if (r.ok) toast('Ийм зар гарвал мэдэгдэнэ.', { action: { label: 'Харах', href: '/minii?tab=hailt' } });
    else if (r.fields.login) router.push(`/nevtreh?next=${encodeURIComponent(searchHref(filters))}`);
    else toast(r.message, { bad: true });
  });
  return <Button kind="plain" busy={busy} onClick={save} className={big ? '' : 'max-sm:px-3!'} aria-label="Ийм зар гарвал мэдэгдэх"><Bell aria-hidden className="size-5" /><span className={big ? '' : 'max-sm:hidden'}>Ийм зар гарвал мэдэгдэх</span></Button>;
}
