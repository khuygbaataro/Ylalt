'use client';
import { ChevronLeft, ClipboardPaste, PenLine } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { publish, saveListing } from '@/app/zar-oruulah/actions';
import { writeAd } from '@/domain/ad-text';
import { findMake, findModel, MAKES } from '@/domain/cars';
import { formatKm, formatPrice, formatPriceFull, formatPriceRange } from '@/domain/format';
import { MIN_PHOTOS } from '@/domain/listing-input';
import { BODIES, COLORS, DRIVES, FEATURES, FUELS, GEARBOXES, LEASINGS, PLATE_REGIONS, PLATE_STATUSES, STEERINGS } from '@/domain/options';
import { AIMAGS, DISTRICTS, UB } from '@/domain/places';
import { readKm, readPrice } from '@/domain/read-number';
import type { Valuation } from '@/domain/valuation';
import { Button, ButtonLink } from '../ui/button';
import { Check, Chip, Field, Input, Select, Textarea } from '../ui/field';
import { VipSign } from '../ui/signs';
import { useToast } from '../ui/toast';
import { PhotoPicker } from './photos';
import { blank, brandOf, factsOf, fillFrom, modelOf, OTHER, type SellState, toInput, withTypical } from './state';

const STEPS = ['Зураг', 'Машин', 'Үнэ', 'Хаяг, утас'];
/** Серверээс ирсэн алдаа аль алхамд хамаарахыг олно. */
const STEP_OF: Record<string, number> = { photos: 0, price: 2, leasing: 2, downPercent: 2, description: 2, features: 2, aimag: 3, district: 3, phone: 3, contactName: 3, consent: 3 };
const DRAFT = 'ylalt:zar';
const POPULAR = ['toyota', 'lexus', 'nissan', 'honda', 'hyundai', 'kia', 'mitsubishi', 'subaru'];
const THIS_YEAR = new Date().getFullYear();
const years = (from: number) => Array.from({ length: THIS_YEAR - from + 1 }, (_, i) => THIS_YEAR - i);

type Props = { id: number | null; initial: SellState; status: string | null; consented: boolean; ads: boolean };
type Done = { id: number; href: string; status: string };

export function SellForm({ id: firstId, initial, status, consented, ads }: Props) {
  const [s, setS] = useState(initial);
  const [id, setId] = useState(firstId);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [paste, setPaste] = useState('');
  const [market, setMarket] = useState<Valuation | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const live = status === 'active' || status === 'pending';
  const price = readPrice(s.price);
  const km = readKm(s.mileage);

  const set = <K extends keyof SellState>(k: K, v: SellState[K]) => {
    setS((old) => ({ ...old, [k]: v }));
    const field = k === 'make' || k === 'makeText' ? 'brand' : k === 'modelText' ? 'model' : k;
    setErrors(({ [field]: _gone, ...rest }) => rest);
  };
  const flip = (k: 'leasing' | 'features', v: string) => set(k, s[k].includes(v) ? s[k].filter((x) => x !== v) : [...s[k], v]);

  // Ноорог сервер дээр үүсэх хүртэл энэ утсан дээр хадгална: андуураад хаасан ч алдагдахгүй.
  const restored = useRef(false);
  useEffect(() => {
    if (firstId || restored.current) return;
    restored.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Partial<SellState> | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage зөвхөн browser-т байдаг
      if (saved) setS((old) => ({ ...blank, ...old, ...saved, contactName: saved.contactName || old.contactName, phone: saved.phone || old.phone }));
    } catch { /* эвдэрсэн ноорог */ }
  }, [firstId]);
  useEffect(() => {
    if (id || !restored.current) return;
    const t = setTimeout(() => { try { localStorage.setItem(DRAFT, JSON.stringify(s)); } catch { /* хувийн горим */ } }, 400);
    return () => clearTimeout(t);
  }, [s, id]);

  // Үнийн алхамд ижил машинуудын үнийг харуулна.
  const carQuery = useMemo(() => {
    const brand = brandOf(s), model = modelOf(s);
    return brand && model && s.year ? new URLSearchParams({ brand, model, year: s.year, ...(km !== null && { mileage: String(km) }), ...(price && !s.onRequest && { price: String(price) }) }).toString() : '';
  }, [s, km, price]);
  useEffect(() => {
    if (step !== 2 || !carQuery) return;
    const stop = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/value?${carQuery}`, { signal: stop.signal }).then((r) => r.json()).then((d) => setMarket(d.market ?? null)).catch(() => {});
    }, 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [step, carQuery]);

  const show = (n: number) => { setStep(n); requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' })); };
  const fail = (message: string, fields: Record<string, string>) => {
    setErrors(fields);
    const at = Object.keys(fields).map((f) => STEP_OF[f] ?? 1).sort()[0];
    if (at !== undefined && at !== step) show(at);
    toast(Object.values(fields)[0] ?? message, { bad: true });
  };
  const check = (n: number): Record<string, string> => {
    const out: Record<string, string> = {};
    if (n === 1) {
      if (!brandOf(s)) out.brand = 'Маркаа сонгоно уу';
      if (!modelOf(s)) out.model = 'Загвараа сонгоно уу';
      if (!s.year) out.year = 'Үйлдвэрлэсэн оноо сонгоно уу';
      if (km === null) out.mileage = 'Гүйлтээ оруулна уу';
      if (!s.fuel) out.fuel = 'Хөдөлгүүрийн төрлөө сонгоно уу';
      if (!s.gearbox) out.gearbox = 'Хурдны хайрцгаа сонгоно уу';
    }
    if (n === 2 && !s.onRequest && !price) out.price = 'Үнээ оруулна уу';
    if (n === 3) {
      if (s.aimag === UB && !s.district) out.district = 'Дүүргээ сонгоно уу';
      if (!s.phone.trim()) out.phone = 'Утасны дугаараа оруулна уу';
      if (!consented && !consent && !live) out.consent = 'Зөвшөөрлөө тэмдэглэнэ үү';
    }
    return out;
  };
  const save = async (): Promise<Done | null> => {
    const r = await saveListing(id, toInput(s));
    if (!r.ok) { fail(r.message, r.fields); return null; }
    if (!id) {
      setId(r.data.id);
      window.history.replaceState(null, '', `/zar-oruulah?id=${r.data.id}`);
      try { localStorage.removeItem(DRAFT); } catch { /* хувийн горим */ }
    }
    return r.data;
  };
  const next = async () => {
    const wrong = check(step);
    if (Object.keys(wrong).length) return fail('', wrong);
    if (step === 0 && !live) return show(1);
    setBusy(true);
    try {
      const saved = await save();
      if (!saved) return;
      if (live) { toast(saved.status === 'pending' ? 'Хадгаллаа. Зарыг шалгаж байгаа, зөвшөөрмөгц харагдана.' : 'Өөрчлөлтийг хадгаллаа.', { action: { label: 'Зараа харах', href: saved.href } }); return; }
      if (step < 3) return show(step + 1);
      const r = await publish(saved.id, consent);
      if (r.ok) { setDone(r.data); window.scrollTo(0, 0); } else fail(r.message, r.fields);
    } catch { toast('Интернэт холболтоо шалгаад дахин оролдоно уу.', { bad: true }); } finally { setBusy(false); }
  };

  if (done) return <Published done={done} title={`${brandOf(s)} ${modelOf(s)}`} ads={ads} />;
  const make = findMake(s.make);
  const model = findModel(s.make, s.model);
  const radios = (k: 'fuel' | 'gearbox' | 'drive' | 'steering' | 'plate' | 'plateRegion' | 'body', label: string, options: readonly { value: string; label: string; short?: string; hint?: string }[]) => (
    <Group label={label} error={errors[k]} hint={options.find((o) => o.value === s[k])?.hint}>
      {options.map((o) => <Chip key={o.value} type="radio" name={k} checked={s[k] === o.value} onChange={() => set(k, o.value)} onClick={() => s[k] === o.value && set(k, '')}>{o.short ?? o.label}</Chip>)}
    </Group>
  );
  const colors = (k: 'color' | 'interior', label: string) => (
    <Group label={label}>
      {COLORS.map((c) => (
        <Chip key={c.value} type="radio" name={k} checked={s[k] === c.value} onChange={() => set(k, c.value)} onClick={() => s[k] === c.value && set(k, '')}>
          <span aria-hidden className="mr-2 size-5 rounded-full border border-ink/25" style={{ background: c.hex }} />{c.label}
        </Chip>
      ))}
    </Group>
  );

  return (
    <div ref={top} className="scroll-mt-20">
      <h1>{live ? 'Зараа засах' : 'Зар нэмэх'}</h1>
      <ol className="mt-4 grid grid-cols-4 gap-1.5 sm:gap-2">
        {STEPS.map((name, i) => {
          const open = live || i < step || !!id;
          return (
            <li key={name}>
              <button type="button" disabled={!open && i !== step} aria-current={i === step ? 'step' : undefined} onClick={() => show(i)} className="group flex min-h-11 w-full flex-col items-stretch justify-start text-left">
                <span className={`block h-1.5 rounded-full ${i <= step ? 'bg-brand' : 'bg-line'}`} />
                <span className={`mt-1.5 block text-[.9375rem] leading-tight ${i === step ? 'font-semibold' : 'text-muted'}`}>{name}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-7 grid gap-7">
        {step === 0 && (
          <>
            <PhotoPicker value={s.photos} onChange={(f) => setS((old) => ({ ...old, photos: f(old.photos) }))} error={errors.photos} />
            {!live && (
              <details className="rounded-box border border-line bg-plate p-4">
                <summary className="flex min-h-7 cursor-pointer items-center gap-2 font-semibold"><ClipboardPaste aria-hidden className="size-5" />Бичсэн зар байгаа бол хуулаад бөглүүлэх</summary>
                <Textarea aria-label="Зарын бичвэр" rows={5} className="mt-3" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Приус 41, 2012/2023 он, 185 мянга гүйсэн, цагаан, 23.8 сая, 9911…" />
                <Button kind="plain" className="mt-2" disabled={paste.trim().length < 5} onClick={() => { setS(fillFrom(paste, s)); toast('Бөглөлөө. Дараагийн алхмуудад зөв эсэхийг шалгаарай.'); show(1); }}>Маягтыг бөглүүлэх</Button>
              </details>
            )}
          </>
        )}

        {step === 1 && (
          <>
            <Group label="Марк" error={errors.brand}>
              {POPULAR.map((m) => <Chip key={m} type="radio" name="make" checked={s.make === m} onChange={() => setS({ ...s, make: m, model: '', series: '' })}>{findMake(m)!.name}</Chip>)}
              <Select aria-label="Бусад марк" className="w-auto! min-w-40" value={POPULAR.includes(s.make) ? '' : s.make} onChange={(e) => setS({ ...s, make: e.target.value, model: e.target.value === OTHER ? OTHER : '', series: '' })}>
                <option value="">Бусад марк</option>
                {MAKES.filter((m) => !POPULAR.includes(m.slug) && m.slug !== OTHER).sort((a, b) => a.name.localeCompare(b.name)).map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
                <option value={OTHER}>Жагсаалтад алга</option>
              </Select>
            </Group>
            {s.make === OTHER && <Field id="makeText" label="Маркийн нэр" error={errors.brand}><Input id="makeText" value={s.makeText} onChange={(e) => set('makeText', e.target.value)} /></Field>}
            {s.make && (
              <div className="grid gap-5 sm:grid-cols-2">
                {s.make !== OTHER && (
                  <Field id="model" label="Загвар" error={errors.model}>
                    <Select id="model" error={errors.model} value={s.model} onChange={(e) => { setS(withTypical({ ...s, model: e.target.value, series: '' })); setErrors(({ model: _m, fuel: _f, gearbox: _g, ...rest }) => rest); }}>
                      <option value="">Сонгох</option>
                      {make?.models.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
                      <option value={OTHER}>Жагсаалтад алга</option>
                    </Select>
                  </Field>
                )}
                {s.model === OTHER && <Field id="modelText" label="Загварын нэр" error={errors.model}><Input id="modelText" value={s.modelText} onChange={(e) => set('modelText', e.target.value)} /></Field>}
                {model && <Field id="trim" label="Хувилбар" hint="Мэдэхгүй бол хоосон орхиорой"><Input id="trim" value={s.trim} onChange={(e) => set('trim', e.target.value)} placeholder="S, G, Touring" maxLength={30} /></Field>}
              </div>
            )}
            {!!model?.series.length && (
              <Group label={`${model.name} хэд вэ?`}>
                {model.series.map((x) => <Chip key={x.slug} type="radio" name="series" checked={s.series === x.slug} onChange={() => setS(withTypical({ ...s, series: x.slug }))}>{x.value}</Chip>)}
              </Group>
            )}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field id="year" label="Үйлдвэрлэсэн он" error={errors.year}><Select id="year" error={errors.year} value={s.year} onChange={(e) => set('year', e.target.value)}><option value="">Сонгох</option>{years(1980).map((y) => <option key={y}>{y}</option>)}</Select></Field>
              <Field id="importYear" label="Орж ирсэн он"><Select id="importYear" value={s.importYear} onChange={(e) => set('importYear', e.target.value)}><option value="">Мэдэхгүй</option>{years(1995).map((y) => <option key={y}>{y}</option>)}</Select></Field>
              <Field id="mileage" label="Гүйлт, км" error={errors.mileage} hint={km === null ? 'Жишээ нь 185000' : formatKm(km) === `${s.mileage} км` ? undefined : formatKm(km)} className="max-sm:col-span-2"><Input id="mileage" inputMode="decimal" error={errors.mileage} value={s.mileage} onChange={(e) => set('mileage', e.target.value)} /></Field>
            </div>
            {model && s.fuel && <p className="-mb-2 text-muted">Доорхыг загвараас нь урьдчилж сонголоо. Өөр бол солиорой.</p>}
            {radios('fuel', 'Хөдөлгүүр', FUELS)}
            {s.fuel !== 'electric' && <Field id="engine" label="Мотор, литр" className="max-w-44"><Input id="engine" inputMode="decimal" value={s.engine} onChange={(e) => set('engine', e.target.value)} placeholder="1.8" /></Field>}
            {radios('gearbox', 'Хурдны хайрцаг', GEARBOXES)}
            {radios('drive', 'Хөтлөгч', DRIVES)}
            {radios('steering', 'Хүрд', STEERINGS)}
            {radios('plate', 'Улсын дугаар', PLATE_STATUSES)}
            {s.plate === 'with_plate' && radios('plateRegion', 'Аль газрын дугаар вэ?', PLATE_REGIONS)}
            {colors('color', 'Өнгө')}
            {(!model || s.body !== model.body) && radios('body', 'Төрөл', BODIES)}
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <Field id="price" label="Үнэ" error={errors.price} hint={s.onRequest ? undefined : price ? <b className="text-ink">{s.price.replace(/\D/g, '').length > 5 ? formatPrice(price) : formatPriceFull(price)}</b> : 'Саяар бичиж болно. Жишээ нь 23.8'} className="max-w-sm">
                <Input id="price" inputMode="decimal" error={errors.price} disabled={s.onRequest} value={s.onRequest ? '' : s.price} onChange={(e) => set('price', e.target.value)} className="num min-h-14 text-xl" />
              </Field>
              <div className="mt-2 flex flex-wrap gap-x-6"><Check checked={s.negotiable} onChange={(e) => set('negotiable', e.target.checked)}>Үнэ тохиролцоно</Check><Check checked={s.barter} onChange={(e) => set('barter', e.target.checked)}>Бартер авна</Check><Check checked={s.onRequest} onChange={(e) => set('onRequest', e.target.checked)}>Үнээ бичихгүй</Check></div>
              {market && (
                <div className="mt-3 max-w-lg rounded-box bg-gravel p-4">
                  <p>Ижил {market.count} зарын дундаж үнэ <b className="whitespace-nowrap">{formatPrice(market.median)}</b>. Ихэнх нь <b className="whitespace-nowrap">{formatPriceRange(market.low, market.high)}</b>.</p>
                  <button type="button" className="mt-1 min-h-9 link" onClick={() => setS({ ...s, onRequest: false, price: String(Math.round(market.median / 100_000) / 10) })}>Дундаж үнийг тавих</button>
                </div>
              )}
            </div>
            <Group label="Лизинг">{LEASINGS.map((o) => <Chip key={o.value} type="checkbox" checked={s.leasing.includes(o.value)} onChange={() => flip('leasing', o.value)}>{o.label}</Chip>)}</Group>
            {s.leasing.length > 0 && <Field id="down" label="Урьдчилгаа хэдэн хувиас" error={errors.downPercent} className="max-w-44"><Input id="down" inputMode="numeric" value={s.downPercent} onChange={(e) => set('downPercent', e.target.value)} placeholder="30" /></Field>}
            <Field id="description" label="Тайлбар" error={errors.description} hint="Зассан, сольсон зүйл, согог байвал үнэнээр нь бичээрэй. Хүмүүс итгэж залгана.">
              <Textarea id="description" rows={7} maxLength={5000} value={s.description} onChange={(e) => set('description', e.target.value)} />
            </Field>
            <Button kind="plain" className="-mt-3 justify-self-start" onClick={() => set('description', writeAd(factsOf(s)))}><PenLine aria-hidden className="size-5" />{s.description ? 'Ноорогоор солих' : 'Ноорог бичүүлэх'}</Button>
            <Group label="Нэмэлт тоноглол">{FEATURES.map((o) => <Chip key={o.value} type="checkbox" checked={s.features.includes(o.value)} onChange={() => flip('features', o.value)}>{o.label}</Chip>)}</Group>
            {colors('interior', 'Салоны өнгө')}
          </>
        )}

        {step === 3 && (
          <>
            <div className="grid max-w-2xl gap-5 sm:grid-cols-2">
              <Field id="aimag" label="Хаана байгаа вэ?" error={errors.aimag}><Select id="aimag" value={s.aimag} onChange={(e) => setS({ ...s, aimag: e.target.value, district: '' })}>{AIMAGS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</Select></Field>
              {s.aimag === UB && <Field id="district" label="Дүүрэг" error={errors.district}><Select id="district" error={errors.district} value={s.district} onChange={(e) => set('district', e.target.value)}><option value="">Сонгох</option>{DISTRICTS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</Select></Field>}
              <Field id="phone" label="Утас" error={errors.phone} hint="«Утас харах» товч дарсан хүнд л харагдана"><Input id="phone" type="tel" autoComplete="tel-national" inputMode="tel" error={errors.phone} value={s.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
              <Field id="name" label="Нэр" error={errors.contactName} hint="Зар дээр харагдах нэр"><Input id="name" autoComplete="given-name" value={s.contactName} onChange={(e) => set('contactName', e.target.value)} /></Field>
            </div>
            {!live && !consented && (
              <div className={`max-w-2xl rounded-box border bg-plate p-4 ${errors.consent ? 'border-stop' : 'border-line'}`}>
                <Check checked={consent} onChange={(e) => { setConsent(e.target.checked); setErrors(({ consent: _c, ...rest }) => rest); }}>Нэр, утас, байршлаа энэ зар дээр нийтэд харуулахыг зөвшөөрч байна. Зараа буулгахад харагдахаа болино. <Link href="/nuutslal" target="_blank" className="link">Нууцлалын бодлого</Link></Check>
                {errors.consent && <p role="alert" className="font-medium text-stop">{errors.consent}</p>}
              </div>
            )}
            {!live && s.photos.length < MIN_PHOTOS && <p className="font-semibold text-stop">Нийтлэхэд дор хаяж {MIN_PHOTOS} зураг хэрэгтэй. <button type="button" className="underline underline-offset-4" onClick={() => show(0)}>Зураг нэмэх</button></p>}
            {id && <Link href={`/zar/${id}`} target="_blank" className="justify-self-start link">Зараа урьдчилж харах</Link>}
          </>
        )}
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 mt-9 flex gap-2.5 border-t border-line bg-plate px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:mx-0 sm:px-0">
        {step > 0 && <Button kind="plain" size="lg" onClick={() => show(step - 1)}><ChevronLeft aria-hidden className="size-5" />Буцах</Button>}
        <Button size="lg" busy={busy} onClick={next} className="flex-1 sm:flex-none sm:px-12">{live ? 'Хадгалах' : step === 3 ? 'Үнэгүй нийтлэх' : 'Үргэлжлүүлэх'}</Button>
      </div>
    </div>
  );
}

function Group({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      {hint && !error && <p className="mt-1.5 text-[.9375rem] text-muted">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 font-medium text-stop">{error}</p>}
    </fieldset>
  );
}

function Published({ done, title, ads }: { done: Done; title: string; ads: boolean }) {
  const live = done.status === 'active';
  return (
    <div className="mx-auto max-w-xl py-6">
      <div className={live ? 'overflow-hidden rounded-board bg-gravel' : ''}>
        {live && <div aria-hidden className="chequer h-4.5" />}
        <div className={live ? 'p-6' : ''}>
          <h1>{live ? 'Зар нийтлэгдлээ' : 'Зарыг шалгаж байна'}</h1>
          <p className="mt-2 text-lg">{live ? `${title} одоо бүх хүнд харагдаж байна.` : 'Зарим мэдээллийг манай ажилтан нягталж байна. Зөвшөөрмөгц «Миний зарууд» хэсэгт мэдэгдэл ирнэ.'}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2.5"><ButtonLink href={done.href}>Зараа харах</ButtonLink><ButtonLink href="/minii" kind="plain">Миний зарууд</ButtonLink></div>
      {live && (
        <div className="mt-8 flex gap-4 rounded-box border border-line bg-plate p-5">
          <VipSign size={56} />
          <div>
            <h2 className="text-xl!">Илүү олон хүнд харуулах уу?</h2>
            <p className="mt-1">{ads ? 'VIP болговол Facebook дээр зар болгон түгээж, дарсан хүнийг шууд таны зарын хуудас руу оруулна.' : 'VIP болговол хайлтын дээд талд, тусдаа хэсэгт гарна.'}</p>
            <ButtonLink href={`/vip/${done.id}`} kind="vip" className="mt-3">Үнэ, нөхцөлийг харах</ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}
