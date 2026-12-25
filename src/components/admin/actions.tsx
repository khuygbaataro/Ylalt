'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type ComponentProps, type ReactNode } from 'react';
import type { Result } from '@/lib/result';
import { Button } from '../ui/button';
import { Check, Field, Input, Select, Textarea } from '../ui/field';
import { Sheet } from '../ui/sheet';
import { useToast } from '../ui/toast';

type Look = Pick<ComponentProps<typeof Button>, 'kind' | 'size'>;
type Action = () => Promise<Result<unknown>>;

/** Үйлдлийг ажиллуулж, хариуг нь мэдэгдээд хуудсаа шинэчилнэ. Сервер бичвэр буцаавал `done`-ы оронд түүнийг харуулна. */
function useRun(done: string, after?: () => void) {
  const [busy, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState('');
  const toast = useToast();
  const router = useRouter();
  const run = (action: Action) => start(async () => {
    try {
      const r = await action();
      setErrors(r.ok ? {} : r.fields);
      setFailed(r.ok ? '' : r.message);
      toast(!r.ok ? r.message : typeof r.data === 'string' ? r.data : done, { bad: !r.ok });
      if (r.ok) { after?.(); router.refresh(); }
    } catch {
      toast('Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.', { bad: true });
    }
  });
  return { busy, errors, failed, run, reset: () => { setErrors({}); setFailed(''); } };
}

/** Нэг товшилтын үйлдэл. `ask` өгвөл эхлээд асууна: мөнгө, хориг, буулгах үйлдэлд заавал. */
export function ActionButton({ label, action, done, ask, kind = 'plain', size = 'md' }: Look & {
  label: string; action: Action; done: string; ask?: { title: string; text: string; yes: string };
}) {
  const [open, setOpen] = useState(false);
  const { busy, run } = useRun(done, () => setOpen(false));
  return (
    <>
      <Button kind={ask && kind === 'stop' ? 'plain' : kind} size={size} className={ask && kind === 'stop' ? 'text-stop!' : ''} busy={busy && !ask} disabled={busy} onClick={() => (ask ? setOpen(true) : run(action))}>{label}</Button>
      {ask && (
        <Sheet open={open} onClose={() => setOpen(false)} title={ask.title} footer={
          <div className="flex gap-2.5">
            <Button kind="plain" onClick={() => setOpen(false)}>Болих</Button>
            <Button kind={kind === 'stop' ? 'stop' : 'main'} busy={busy} className="flex-1" onClick={() => run(action)}>{ask.yes}</Button>
          </div>
        }>
          <p>{ask.text}</p>
        </Sheet>
      )}
    </>
  );
}

export type FieldSpec = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'url' | 'textarea' | 'select' | 'check';
  value?: string | number | boolean | null;
  options?: { value: string; label: string }[];
  hint?: string;
};

type FormProps = {
  action: (form: FormData) => Promise<Result<unknown>>;
  fields: FieldSpec[];
  submit: string;
  done: string;
  /** Нэг хуудсанд ижил нэртэй талбар давтагдах тул id-д нь нэмнэ. */
  id: string;
  kind?: Look['kind'];
  className?: string;
  note?: ReactNode;
};

/** React-ийн `action` алдаатай үед ч маягтыг цэвэрлэдэг тул onSubmit ашиглана. */
export function ActionForm({ action, fields, submit, done, id, kind = 'main', className = '', note, onDone }: FormProps & { onDone?: () => void }) {
  const { busy, errors, failed, run } = useRun(done, onDone);
  const unplaced = failed && !fields.some((f) => errors[f.name]);
  return (
    <form noValidate className={`grid content-start gap-4 ${className}`} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      run(() => action(data));
    }}>
      {note}
      {fields.map((f) => <Control key={f.name} f={f} id={`${id}-${f.name}`} error={errors[f.name]} />)}
      {unplaced && <p role="alert" className="font-medium text-stop">{failed}</p>}
      <Button type="submit" kind={kind} busy={busy} className="justify-self-start">{submit}</Button>
    </form>
  );
}

function Control({ f, id, error }: { f: FieldSpec; id: string; error?: string }) {
  if (f.type === 'check') return <Check name={f.name} defaultChecked={!!f.value}>{f.label}</Check>;
  const common = { id, name: f.name, error, defaultValue: String(f.value ?? '') };
  return (
    <Field id={id} label={f.label} hint={f.hint} error={error}>
      {f.type === 'textarea' ? <Textarea rows={3} {...common} />
        : f.type === 'select' ? <Select {...common}>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
          : <Input {...common} type={f.type === 'url' ? 'url' : 'text'} inputMode={f.type === 'number' ? 'numeric' : undefined} autoComplete="off" />}
    </Field>
  );
}

/** Товч дарахад цонхонд маягт гарна. */
export function FormButton({ label, title, look, ...form }: FormProps & { label: string; title: string; look?: Look }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="plain" {...look} onClick={() => setOpen(true)}>{label}</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <ActionForm {...form} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
