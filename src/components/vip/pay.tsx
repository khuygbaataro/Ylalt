'use client';
import { Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { cancelPay, checkPay, payTestOrder } from '@/app/tolbor/actions';
import { Button } from '../ui/button';
import { Sheet } from '../ui/sheet';
import { useToast } from '../ui/toast';

export function CheckPayButton({ orderId }: { orderId: number }) {
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Button size="lg" busy={busy} className="w-full" onClick={() => start(async () => {
      const r = await checkPay(orderId);
      if (!r.ok) toast(r.message, { bad: true });
      else if (r.data) router.refresh();
      else toast('Төлбөр хараахан ороогүй байна. Төлсөн бол нэг минутын дараа дахин шалгаарай.');
    })}>Төлбөр шалгах</Button>
  );
}

export function TestPayButton({ orderId }: { orderId: number }) {
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Button size="lg" busy={busy} className="w-full" onClick={() => start(async () => {
      const r = await payTestOrder(orderId);
      if (!r.ok) toast(r.message, { bad: true });
      router.refresh();
    })}>Туршилтын төлбөр төлөх</Button>
  );
}

export function CancelPayButton({ orderId }: { orderId: number }) {
  const [asked, setAsked] = useState(false);
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = () => start(async () => {
    const r = await cancelPay(orderId);
    setAsked(false);
    toast(r.ok ? 'Захиалгыг цуцаллаа.' : r.message, { bad: !r.ok });
    router.refresh();
  });
  return (
    <>
      <Button kind="quiet" onClick={() => setAsked(true)}>Захиалгыг цуцлах</Button>
      <Sheet open={asked} onClose={() => setAsked(false)} title="Захиалгыг цуцлах уу?" footer={<div className="flex gap-2.5"><Button kind="plain" onClick={() => setAsked(false)}>Болих</Button><Button kind="stop" busy={busy} className="flex-1" onClick={run}>Цуцлах</Button></div>}>
        <p>Мөнгө шилжүүлсэн бол бүү цуцлаарай. Дараа нь дахин VIP захиалж болно.</p>
      </Sheet>
    </>
  );
}

export function CopyRow({ label, value, copy = value }: { label: string; value: string; copy?: string }) {
  const toast = useToast();
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-0">
      <div className="min-w-0"><dt className="text-[.9375rem] text-muted">{label}</dt><dd className="num text-xl leading-snug break-words">{value}</dd></div>
      <Button kind="plain" aria-label={`${label} хуулах`} onClick={() => navigator.clipboard.writeText(copy).then(() => toast('Хууллаа.'), () => toast('Хуулж чадсангүй. Гараар хуулна уу.', { bad: true }))}><Copy aria-hidden className="size-4.5" />Хуулах</Button>
    </div>
  );
}

/** Төлбөр орсныг QPay өөрөө мэдэгдэнэ. Энд зөвхөн манай захиалгын төлвийг шинэчилнэ, QPay-ээс асуухгүй. */
export function PaidWatcher() {
  const router = useRouter();
  useEffect(() => {
    let left = 120;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      router.refresh();
      if (--left <= 0) clearInterval(timer);
    }, 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
