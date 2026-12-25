'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type ReactNode } from 'react';
import { changeHook, dropKey, makeHook, makeKey } from '@/app/hugjuulegch/actions';
import type { Result } from '@/lib/result';
import { safe } from '../site/net';
import { Button } from '../ui/button';
import { Check, Field, Input } from '../ui/field';
import { Sheet } from '../ui/sheet';
import { Tag } from '../ui/signs';
import { useToast } from '../ui/toast';
import { CopyButton } from './code';

const ROW = 'flex flex-wrap items-center justify-between gap-3 py-3';

/** Нэг л удаа харагдах нууц. Хаахаас нь өмнө хуулж авахыг сануулна. */
function Once({ title, value, note, onDone }: { title: string; value: string; note: string; onDone: () => void }) {
  return (
    <div role="status" className="rounded-box bg-brand-soft p-4">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{note}</p>
      <code data-secret className="mt-3 block rounded-box border border-line bg-plate p-3 text-[.9375rem] break-all">{value}</code>
      <div className="mt-3 flex gap-2.5"><CopyButton text={value} /><Button kind="quiet" onClick={onDone}>Хадгалсан, хаах</Button></div>
    </div>
  );
}

function useRun() {
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = <T,>(work: () => Promise<Result<T>>, done: string, then?: (r: Result<T>) => void) => start(async () => {
    const r = await safe(work());
    toast(r.ok ? done : r.message, { bad: !r.ok });
    then?.(r);
    if (r.ok) router.refresh();
  });
  return { busy, run };
}

function Ask({ open, title, yes, busy, onYes, onClose, children }: { open: boolean; title: string; yes: string; busy: boolean; onYes: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet open={open} onClose={onClose} title={title} footer={<div className="flex gap-2.5"><Button kind="plain" onClick={onClose}>Болих</Button><Button kind="stop" busy={busy} className="flex-1" onClick={onYes}>{yes}</Button></div>}>
      <p>{children}</p>
    </Sheet>
  );
}

export type KeyRow = { id: number; name: string; prefix: string; write: boolean; calls: string; used: string | null };

export function Keys({ rows }: { rows: KeyRow[] }) {
  const [made, setMade] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [asked, setAsked] = useState<KeyRow | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const { busy, run } = useRun();
  return (
    <div className="grid gap-4 *:min-w-0">
      {made && <Once title="Шинэ түлхүүр" value={made} note="Одоо хуулж аваад аюулгүй газар хадгална уу. Дахин харуулахгүй." onDone={() => setMade('')} />}
      {rows.length > 0 && (
        <div className="divide-y divide-line rounded-box border border-line bg-plate px-4">
          {rows.map((k) => (
            <div key={k.id} className={ROW}>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold break-words">{k.name}<Tag>{k.write ? 'Унших, бичих' : 'Зөвхөн унших'}</Tag></p>
                <p className="text-[.9375rem] text-muted"><code>{k.prefix}…</code> {k.used ? `${k.calls} хүсэлт, сүүлд ${k.used.toLowerCase()}` : 'Ашиглаагүй байна'}</p>
              </div>
              <Button kind="plain" disabled={busy} onClick={() => setAsked(k)}>Цуцлах</Button>
            </div>
          ))}
        </div>
      )}
      <form ref={form} className="grid gap-3 rounded-box border border-line bg-plate p-4" action={(data) => run(() => makeKey(data), 'Түлхүүр бэлэн боллоо.', (r) => {
        setErrors(r.ok ? {} : r.fields);
        if (r.ok) { setMade(r.data.key); form.current?.reset(); }
      })}>
        <Field id="key-name" label="Шинэ түлхүүрийн нэр" error={errors.name} hint="Хаана ашиглахаа бичнэ. Жишээ нь: Манай сайт"><Input id="key-name" name="name" maxLength={60} required error={errors.name} /></Field>
        <Check name="write" value="1">Зар нэмэх, засах эрхтэй</Check>
        <Button type="submit" busy={busy} className="justify-self-start">Түлхүүр үүсгэх</Button>
      </form>
      <Ask open={!!asked} title="Түлхүүрийг цуцлах уу?" yes="Түлхүүрийг цуцлах" busy={busy} onClose={() => setAsked(null)} onYes={() => asked && run(() => dropKey(asked.id), 'Түлхүүрийг цуцаллаа.', (r) => { setAsked(null); if (r.ok && made.startsWith(asked.prefix)) setMade(''); })}>
        «{asked?.name}» түлхүүрээр холбогдсон систем шууд ажиллахаа болино. Буцааж сэргээх боломжгүй.
      </Ask>
    </div>
  );
}

export type HookRow = { id: number; url: string; events: string[]; active: boolean };

export function Hooks({ rows, events }: { rows: HookRow[]; events: { value: string; label: string }[] }) {
  const [made, setMade] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [asked, setAsked] = useState<HookRow | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const { busy, run } = useRun();
  const nameOf = (v: string) => events.find((e) => e.value === v)?.label ?? v;
  return (
    <div className="grid gap-4 *:min-w-0">
      {made && <Once title="Гарын үсгийн нууц" value={made} note="Мэдэгдэл манайхаас ирснийг үүгээр шалгана. Одоо хуулж авна уу, дахин харуулахгүй." onDone={() => setMade('')} />}
      {rows.length > 0 && (
        <div className="divide-y divide-line rounded-box border border-line bg-plate px-4">
          {rows.map((h) => (
            <div key={h.id} className={ROW}>
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold break-all">{h.url}</p>
                <p className="text-[.9375rem] text-muted">{h.events.map(nameOf).join(', ')}</p>
                {!h.active && <p className="mt-1 text-[.9375rem] font-medium text-stop">Олон удаа хариу өгөөгүй тул зогссон. Хаягаа шалгаад дахин асаана уу.</p>}
              </div>
              <div className="flex gap-2">
                {!h.active && <Button kind="plain" disabled={busy} onClick={() => run(() => changeHook(h.id, 'resume'), 'Дахин асаалаа.')}>Асаах</Button>}
                <Button kind="plain" disabled={busy} onClick={() => setAsked(h)}>Устгах</Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <form ref={form} className="grid gap-3 rounded-box border border-line bg-plate p-4" action={(data) => run(() => makeHook(data), 'Хаягийг нэмлээ.', (r) => {
        setErrors(r.ok ? {} : r.fields);
        if (r.ok) { setMade(r.data.secret); form.current?.reset(); }
      })}>
        <Field id="hook-url" label="Мэдэгдэл хүлээн авах хаяг" error={errors.url}><Input id="hook-url" name="url" type="url" inputMode="url" placeholder="https://tanai-sait.mn/ylalt" maxLength={500} required error={errors.url} /></Field>
        <fieldset>
          <legend className="font-semibold">Ямар үед мэдэгдэх вэ?</legend>
          <div className="mt-1 grid sm:grid-cols-2">{events.map((e) => <Check key={e.value} name="events" value={e.value} defaultChecked>{e.label}</Check>)}</div>
          {errors.events && <p role="alert" className="text-[.9375rem] font-medium text-stop">Дор хаяж нэгийг сонгоно уу</p>}
        </fieldset>
        <Button type="submit" busy={busy} className="justify-self-start">Хаяг нэмэх</Button>
      </form>
      <Ask open={!!asked} title="Хаягийг устгах уу?" yes="Хаягийг устгах" busy={busy} onClose={() => setAsked(null)} onYes={() => asked && run(() => changeHook(asked.id, 'delete'), 'Хаягийг устгалаа.', () => setAsked(null))}>
        Энэ хаяг руу мэдэгдэл явахаа болино. Хүлээгдэж байгаа мэдэгдлүүд мөн устана.
      </Ask>
    </div>
  );
}
