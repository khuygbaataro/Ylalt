'use client';
import { Phone, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { sourceOf } from '@/lib/source';
import { buttonClass, Button } from '../ui/button';
import { useToast } from '../ui/toast';
import { why } from '../site/net';

/** Дугаарыг дарахад нь л серверээс авна. Утсан дээр шууд залгах цонх нээнэ. */
export function PhoneButton({ id, className = '' }: { id: number; className?: string }) {
  const [phones, setPhones] = useState<{ tel: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const show = async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/listings/${id}/phone`, { method: 'POST', body: JSON.stringify({ source: sourceOf(id) }) });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d) throw new Error(d?.message ?? 'Дугаарыг авч чадсангүй. Дахин дарна уу.');
      setPhones(d.phones);
      if (d.phones.length === 1 && matchMedia('(pointer: coarse)').matches) location.href = `tel:${d.phones[0].tel}`;
    } catch (e) {
      toast(why(e), { bad: true });
    } finally {
      setBusy(false);
    }
  };
  if (!phones.length) return <Button size="lg" busy={busy} onClick={show} className={className}>{!busy && <Phone aria-hidden className="size-5" />}Утас харах</Button>;
  return <>{phones.map((p) => <a key={p.tel} href={`tel:${p.tel}`} className={buttonClass({ size: 'lg' }, className)}><Phone aria-hidden className="size-5" /><span className="num text-2xl tracking-wide">{p.label}</span></a>)}</>;
}

/** Хуудсыг жинхэнэ хүн нээсэн үед л үзэлт тооцно. */
export function ViewBeacon({ id }: { id: number }) {
  useEffect(() => {
    const wait = setTimeout(() => {
      void fetch('/api/track', { method: 'POST', keepalive: true, body: JSON.stringify({ id, source: sourceOf(id) }) }).catch(() => {});
    }, 1200);
    return () => clearTimeout(wait);
  }, [id]);
  return null;
}

export function ShareButton({ title, path }: { title: string; path: string }) {
  const toast = useToast();
  const share = async () => {
    const url = new URL(path, location.origin).href;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); toast('Холбоосыг хууллаа.'); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Хуулж чадсангүй. Хаягийн мөрөөс хуулна уу.', { bad: true });
    }
  };
  return <Button kind="plain" className="flex-1" onClick={share}><Share2 aria-hidden className="size-5" />Хуваалцах</Button>;
}
