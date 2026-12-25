'use client';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { carKeyLabel, countActive, emptyFilters, filtersToParams, LEASING_FILTERS, searchHref, type Filters } from '@/domain/filters';
import { formatNumber } from '@/domain/format';
import { BODY_GROUPS, COLORS, DRIVES, FEATURES, FUELS, GEARBOXES, PLATE_REGIONS, PLATE_STATUSES, STEERINGS, type Option } from '@/domain/options';
import { AIMAGS, DISTRICTS } from '@/domain/places';
import type { MakeFacet } from '@/server/listings/search';
import { Button } from '../ui/button';
import { Check, Chip, Input, Select } from '../ui/field';
import { Sheet } from '../ui/sheet';

type Change = (patch: Partial<Filters>) => void;
const MILLION = 1_000_000;
const YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: YEAR - 1989 }, (_, i) => YEAR - i);

/** Том дэлгэцийн зүүн талд: сонголт бүр шууд үйлчилнэ. */
export function FilterAside({ filters, facets }: { filters: Filters; facets: MakeFacet[] }) {
  const { draft, set } = useDraft(filters);
  const router = useRouter();
  const [busy, start] = useTransition();
  const change: Change = (patch) => {
    const next = { ...draft, ...patch, page: 1 };
    set(next);
    start(() => router.push(searchHref(next), { scroll: false }));
  };
  return (
    <div aria-busy={busy} className="rounded-box border border-line bg-plate px-4">
      {busy && <span className="fixed inset-x-0 top-0 z-50 h-1 animate-pulse bg-ink" />}
      <Groups f={draft} change={change} facets={facets} />
    </div>
  );
}

/** Утсанд: бүх сонголтоо хийгээд "N зар харуулах" дарна. */
export function FilterSheet({ filters, facets, total }: { filters: Filters; facets: MakeFacet[]; total: number }) {
  const { draft, set } = useDraft(filters);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<number | null>(total);
  const router = useRouter();
  const n = countActive(filters);
  const query = filtersToParams({ ...draft, page: 1 }).toString();
  useEffect(() => {
    if (!open) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      fetch(`/api/count?${query}`, { signal: stop.signal })
        .then((r) => (r.ok ? r.json() : { count: null }))
        .then((d: { count: number | null }) => setFound(d.count))
        .catch(() => {});
    }, 200);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [open, query]);
  return (
    <>
      <Button kind="plain" onClick={() => { set(filters); setFound(total); setOpen(true); }}>
        <SlidersHorizontal aria-hidden className={`size-5 ${n > 0 ? 'max-sm:hidden' : ''}`} />Шүүлтүүр{n > 0 && <span className="num grid size-6 place-items-center rounded-full bg-brand">{n}</span>}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Шүүлтүүр" footer={
        <div className="flex gap-3">
          <Button kind="plain" onClick={() => set({ ...emptyFilters(), sort: draft.sort, dealer: draft.dealer })}>Арилгах</Button>
          <Button className="flex-1" onClick={() => { setOpen(false); router.push(searchHref({ ...draft, page: 1 })); }}>
            {found === null ? 'Харуулах' : found ? `${formatNumber(found)} зар харуулах` : 'Тохирох зар алга'}
          </Button>
        </div>
      }>
        <div className="-mt-5"><Groups f={draft} change={(patch) => set({ ...draft, ...patch, page: 1 })} facets={facets} /></div>
      </Sheet>
    </>
  );
}

/** Гаднаас URL өөрчлөгдвөл (буцах товч, хассан сонголт) дагаж шинэчлэгдэнэ. */
function useDraft(filters: Filters) {
  const key = searchHref(filters);
  const [state, setState] = useState({ key, draft: filters });
  if (state.key !== key) setState({ key, draft: filters });
  return { draft: state.key === key ? state.draft : filters, set: (draft: Filters) => setState({ key, draft }) };
}

/** Дугааргүй машинд аль газрын дугаар гэдэг асуулт утгагүй. */
const regionFits = (plate: readonly string[]) => !plate.length || plate.includes('with_plate');

function Groups({ f, change, facets }: { f: Filters; change: Change; facets: MakeFacet[] }) {
  const many = <K extends 'body' | 'fuel' | 'gearbox' | 'drive' | 'steering' | 'plate' | 'plateRegion' | 'leasing'>(field: K, options: readonly Option[]) => (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Chip key={o.value} type="checkbox" className="min-h-10! px-3!" checked={(f[field] as string[]).includes(o.value)}
          onChange={() => change({ [field]: flip(f[field] as string[], o.value) })}>{o.short ?? o.label}</Chip>
      ))}
    </div>
  );
  return (
    <>
      <Group title="Марк, загвар" open n={f.cars.length}><CarTree f={f} change={change} facets={facets} /></Group>
      <Group title="Үнэ, сая ₮" open n={f.priceMin || f.priceMax ? 1 : 0}>
        <Numbers lo={f.priceMin} hi={f.priceMax} unit={MILLION} label="Үнэ" onChange={(priceMin, priceMax) => change({ priceMin, priceMax })} />
        <div className="mt-2.5 flex flex-wrap gap-2">
          {([[null, 15], [15, 25], [25, 40], [40, null]] as const).map(([a, b]) => {
            const on = f.priceMin === (a && a * MILLION) && f.priceMax === (b && b * MILLION);
            return <Chip key={`${a}${b}`} type="checkbox" className="min-h-10! px-3!" checked={on} onChange={() => change(on ? { priceMin: null, priceMax: null } : { priceMin: a && a * MILLION, priceMax: b && b * MILLION })}>{!a ? `${b} хүртэл` : !b ? `${a}-өөс дээш` : `${a}–${b}`}</Chip>;
          })}
        </div>
      </Group>
      <Group title="Үйлдвэрлэсэн он" open n={f.yearMin || f.yearMax ? 1 : 0}>
        <Years lo={f.yearMin} hi={f.yearMax} label="Үйлдвэрлэсэн он" onChange={(yearMin, yearMax) => change({ yearMin, yearMax })} />
      </Group>
      <Group title="Дугаар" open n={f.plate.length + f.plateRegion.length}>
        {PLATE_STATUSES.map((o) => <Check key={o.value} checked={f.plate.includes(o.value)} onChange={() => { const plate = flip(f.plate, o.value); change({ plate, ...(!regionFits(plate) && { plateRegion: [] }) }); }}>{o.label}<span className="block text-[.875rem] leading-tight text-muted">{o.hint}</span></Check>)}
        {regionFits(f.plate) && <><p className="mt-3 mb-1.5 text-[.9375rem] text-muted">Аль газрын дугаар</p>{many('plateRegion', PLATE_REGIONS)}</>}
      </Group>
      <Group title="Хүрд" open n={f.steering.length}>{many('steering', STEERINGS)}</Group>
      <Group title="Явсан км" open n={f.mileageMax ? 1 : 0}>
        <Select aria-label="Явсан км" value={f.mileageMax ?? ''} onChange={(e) => change({ mileageMin: null, mileageMax: Number(e.target.value) || null })}>
          <option value="">Хамаагүй</option>
          {[...new Set([30, 50, 80, 100, 120, 150, 200, 250, (f.mileageMax ?? 0) / 1000])].filter(Boolean).sort((a, b) => a - b).map((k) => <option key={k} value={k * 1000}>{formatNumber(k * 1000)} км хүртэл</option>)}
        </Select>
      </Group>
      <Group title="Төрөл" open n={f.body.length}>{many('body', BODY_GROUPS)}</Group>
      <Group title="Хөдөлгүүр" n={f.fuel.length}>{many('fuel', FUELS)}</Group>
      <Group title="Хөтлөгч" n={f.drive.length}>{many('drive', DRIVES)}</Group>
      <Group title="Хурдны хайрцаг" n={f.gearbox.length}>{many('gearbox', GEARBOXES)}</Group>
      <Group title="Лизинг" n={f.leasing.length}>{many('leasing', LEASING_FILTERS)}</Group>
      <Group title="Орж ирсэн он" n={f.importMin || f.importMax ? 1 : 0}>
        <Years lo={f.importMin} hi={f.importMax} label="Орж ирсэн он" onChange={(importMin, importMax) => change({ importMin, importMax })} />
      </Group>
      <Group title="Мотор багтаамж, л" n={f.engineMin || f.engineMax ? 1 : 0}>
        <Numbers lo={f.engineMin} hi={f.engineMax} unit={1000} label="Мотор" onChange={(engineMin, engineMax) => change({ engineMin, engineMax })} />
      </Group>
      <Group title="Байршил" n={f.place.length}>
        <Select aria-label="Байршил" value={f.place[0] ?? ''} onChange={(e) => change({ place: e.target.value ? [e.target.value] : [] })}>
          <option value="">Бүх газар</option>
          <option value="ub">Улаанбаатар</option>
          <optgroup label="Дүүрэг">{DISTRICTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</optgroup>
          <optgroup label="Аймаг">{AIMAGS.filter((p) => p.value !== 'ub').map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</optgroup>
        </Select>
      </Group>
      <Group title="Өнгө" n={f.color.length}>
        <div className="grid grid-cols-2 gap-x-3">
          {COLORS.map((o) => <Check key={o.value} checked={f.color.includes(o.value)} onChange={() => change({ color: flip(f.color, o.value) })}><span className="flex items-center gap-2 leading-tight"><span aria-hidden className="size-4 shrink-0 rounded-full border border-ink/30" style={{ background: o.hex }} />{o.label}</span></Check>)}
        </div>
      </Group>
      <Group title="Зарагч" n={f.seller ? 1 : 0}>
        <div className="flex flex-wrap gap-2">
          {([[null, 'Бүгд'], ['private', 'Хувь хүн'], ['dealer', 'Авто худалдаа']] as const).map(([v, label]) => <Chip key={label} type="checkbox" className="min-h-10! px-3!" checked={f.seller === v} onChange={() => change({ seller: v })}>{label}</Chip>)}
        </div>
      </Group>
      <Group title="Нэмэлт тоноглол" n={f.features.length}>
        {FEATURES.map((o) => <Check key={o.value} checked={f.features.includes(o.value)} onChange={() => change({ features: flip(f.features, o.value) })}>{o.label}</Check>)}
      </Group>
      <Check className="border-t border-line py-3!" checked={f.goodDeal} onChange={(e) => change({ goodDeal: e.target.checked })}>Зах зээлээс хямд нь</Check>
      <Check className="border-t border-line py-3!" checked={f.barter} onChange={(e) => change({ barter: e.target.checked })}>Бартер авна</Check>
    </>
  );
}

function Group({ title, open, n, children }: { title: string; open?: boolean; n: number; children: ReactNode }) {
  return (
    <details open={open || n > 0} className="group/g border-t border-line first:border-t-0">
      <summary className="flex min-h-12 list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
        <span>{title}{n > 0 && <span className="ml-2 inline-block size-2 rounded-full bg-brand align-middle" />}</span>
        <ChevronDown aria-hidden className="size-5 text-muted transition-transform group-open/g:rotate-180" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

const flip = <T extends string>(list: T[], value: string): T[] =>
  list.includes(value as T) ? list.filter((x) => x !== value) : [...list, value as T];

/** Марк → загвар → цуврал. Доод түвшнийг сонгоход дээд нь нарийсна, буцааж болиход өргөснө. */
function CarTree({ f, change, facets }: { f: Filters; change: Change; facets: MakeFacet[] }) {
  const [all, setAll] = useState(false);
  const has = (key: string) => f.cars.some((c) => c === key || c.startsWith(`${key}.`));
  const toggle = (key: string) => {
    const parent = key.includes('.') ? key.slice(0, key.lastIndexOf('.')) : null;
    let next = f.cars.filter((c) => c !== key && !c.startsWith(`${key}.`));
    if (has(key)) {
      if (parent && !next.some((c) => c.startsWith(parent))) next = [...next, parent];
    } else next = [...next.filter((c) => !key.startsWith(`${c}.`)), key];
    change({ cars: next });
  };
  const known = new Set(facets.flatMap((m) => [m.key, ...m.models.flatMap((x) => [x.key, ...x.series.map((s) => s.key)])]));
  const missing = f.cars.filter((c) => !known.has(c));
  const makes = all ? facets : facets.filter((m, i) => i < 8 || has(m.key));
  if (!makes.length && !missing.length) return <p className="text-muted">Энэ сонголтод тохирох марк алга.</p>;
  return (
    <>
      <ul>
        {missing.map((key) => <Row key={key} label={carKeyLabel(key, true)} n={0} on onChange={() => toggle(key)} />)}
        {makes.map((make) => (
          <Row key={make.key} label={make.name} n={make.count} on={has(make.key)} onChange={() => toggle(make.key)}>
            {has(make.key) && make.models.map((model) => (
              <Row key={model.key} label={model.name} n={model.count} on={has(model.key)} onChange={() => toggle(model.key)}>
                {has(model.key) && model.series.length > 1 && model.series.map((s) => <Row key={s.key} label={`${model.name} ${s.name}`} n={s.count} on={has(s.key)} onChange={() => toggle(s.key)} />)}
              </Row>
            ))}
          </Row>
        ))}
      </ul>
      {!all && facets.length > makes.length && <button type="button" onClick={() => setAll(true)} className="mt-1 py-1.5 link">Бүх {facets.length} марк</button>}
    </>
  );
}

function Row({ label, n, on, onChange, children }: { label: string; n: number; on: boolean; onChange: () => void; children?: ReactNode }) {
  return (
    <li>
      <label className="flex min-h-10 items-center gap-2.5">
        <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={on} onChange={onChange} />
        <span className={`flex-1 ${on ? 'font-semibold' : ''}`}>{label}</span>
        <span className="text-[.875rem] text-muted">{formatNumber(n)}</span>
      </label>
      {children && <ul className="ml-2.5 border-l-2 border-line pl-4">{children}</ul>}
    </li>
  );
}

/** "20" гэж бичвэл 20 сая. Бичиж дуусахад нь л шүүнэ. */
function Numbers({ lo, hi, unit, label, onChange }: { lo: number | null; hi: number | null; unit: number; label: string; onChange: (lo: number | null, hi: number | null) => void }) {
  const show = (v: number | null) => (v ? String(v / unit) : '');
  const [text, setText] = useState([show(lo), show(hi)]);
  const [seen, setSeen] = useState([lo, hi]);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (seen[0] !== lo || seen[1] !== hi) { setSeen([lo, hi]); setText([show(lo), show(hi)]); }
  const read = (t: string) => { const n = Number(t.replace(',', '.').replace(/[^\d.]/g, '')); return n > 0 ? Math.round(n * unit) : null; };
  const type = (i: number, value: string) => {
    const next = text.map((t, k) => (k === i ? value : t));
    setText(next);
    clearTimeout(wait.current);
    wait.current = setTimeout(() => onChange(read(next[0]), read(next[1])), 700);
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      {['доод', 'дээд'].map((word, i) => <Input key={word} inputMode="decimal" aria-label={`${label}, ${word}`} placeholder={i ? 'хүртэл' : '-аас'} value={text[i]} onChange={(e) => type(i, e.target.value)} />)}
    </div>
  );
}

function Years({ lo, hi, label, onChange }: { lo: number | null; hi: number | null; label: string; onChange: (lo: number | null, hi: number | null) => void }) {
  const id = useId();
  return (
    <div className="grid grid-cols-2 gap-2">
      <Select id={`${id}a`} aria-label={`${label}, -аас`} value={lo ?? ''} onChange={(e) => onChange(Number(e.target.value) || null, hi)}><option value="">-аас</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</Select>
      <Select id={`${id}b`} aria-label={`${label}, хүртэл`} value={hi ?? ''} onChange={(e) => onChange(lo, Number(e.target.value) || null)}><option value="">хүртэл</option>{YEARS.map((y) => <option key={y}>{y}</option>)}</Select>
    </div>
  );
}
