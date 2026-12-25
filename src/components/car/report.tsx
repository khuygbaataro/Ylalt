'use client';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { REPORT_REASONS } from '@/domain/options';
import { Button } from '../ui/button';
import { Chip, Field, Textarea } from '../ui/field';
import { Sheet } from '../ui/sheet';
import { useToast } from '../ui/toast';

export function ReportButton({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const send = async () => {
    setBusy(true);
    const r = await fetch('/api/report', { method: 'POST', body: JSON.stringify({ listing: id, reason, note }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast('Илгээж чадсангүй. Дахин оролдоно уу.', { bad: true });
    setOpen(false); setReason(''); setNote('');
    toast('Мэдээлэл хүлээж авлаа. Шалгаж үзье.');
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 text-muted underline underline-offset-4 hover:text-ink"><Flag aria-hidden className="size-4.5" />Зарын талаар мэдээлэх</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Юу болсон бэ?" footer={<Button className="w-full" busy={busy} disabled={!reason} onClick={send}>Илгээх</Button>}>
        <div className="grid gap-5">
          <div className="flex flex-wrap gap-2">{REPORT_REASONS.map((r) => <Chip key={r.value} type="radio" name="reason" checked={reason === r.value} onChange={() => setReason(r.value)}>{r.label}</Chip>)}</div>
          <Field id="report-note" label="Нэмэлт тайлбар" hint="Заавал биш"><Textarea id="report-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
      </Sheet>
    </>
  );
}
