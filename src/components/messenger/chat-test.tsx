'use client';
import { ArrowUp, ImagePlus, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { OutMessage } from '@/server/messenger/types';
import { Button } from '../ui/button';
import { useToast } from '../ui/toast';
import { why } from '../site/net';

type Line = { me: boolean; body: OutMessage & { photos?: string[] } };
const STORE = 'ylalt:messenger';
const freshId = () => `local:${crypto.randomUUID()}`;
/** Ботын холбоос бүтэн хаягтай: туршилтад энэ сайтын дотор нээнэ. */
const here = (url: string) => { try { const u = new URL(url); return u.pathname + u.search + u.hash; } catch { return url; } };

export function ChatTest() {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const psid = useRef('');
  const files = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    psid.current = localStorage.getItem(STORE) ?? freshId();
    localStorage.setItem(STORE, psid.current);
    fetch(`/api/messenger/local?psid=${encodeURIComponent(psid.current)}`).then((r) => r.json())
      .then((d: { messages?: { fromUser: boolean; body: Line['body'] }[] }) => setLines((now) => (now.length ? now : (d.messages ?? []).map((m) => ({ me: m.fromUser, body: m.body })))))
      .catch(() => {});
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [lines]);

  async function send(o: { text?: string; payload?: string; photos?: File[] }) {
    if (busy) return;
    // Сервер хэт том зургийг чимээгүй хаядаг тул энд хэлнэ.
    const big = o.photos?.some((f) => f.size > 20 * 1024 * 1024);
    if (big) toast('Зураг 20 МБ-аас бага байна.', { bad: true });
    const photos = o.photos?.filter((f) => f.size <= 20 * 1024 * 1024);
    if (big && !photos?.length) return;
    setBusy(true);
    setText('');
    const shown = photos?.map((f) => URL.createObjectURL(f)) ?? [];
    setLines((l) => [...l, { me: true, body: { text: o.text, photos: shown } }]);
    const form = new FormData();
    form.set('psid', psid.current);
    if (o.payload) form.set('payload', o.payload);
    if (o.text) form.set('text', o.text);
    photos?.forEach((f) => form.append('photos', f));
    try {
      const res = await fetch('/api/messenger/local', { method: 'POST', body: form });
      const d = (await res.json()) as { messages?: OutMessage[]; message?: string };
      if (!res.ok) throw new Error(d.message);
      setLines((l) => [...l, ...(d.messages ?? []).map((body) => ({ me: false, body }))]);
    } catch (e) {
      toast(why(e), { bad: true });
      // Бичсэнээ дахин шивүүлэхгүй.
      if (o.text && !o.payload) setText(o.text);
    } finally {
      setBusy(false);
    }
  }

  const quick = lines.at(-1)?.me === false ? lines.at(-1)!.body.replies ?? [] : lines.length ? [] : [{ title: 'Эхлэх', payload: 'START' }];
  return (
    <section aria-label="Туршилтын чат" className="mt-5 flex h-[min(44rem,calc(100dvh-15rem))] min-h-96 flex-col rounded-box border border-line bg-plate">
      <ul aria-live="polite" className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
        {!lines.length && !busy && <li className="m-auto max-w-2xs text-center text-muted">«Эхлэх» товчийг дарах эсвэл машиныхаа зургийг илгээгээд үзээрэй.</li>}
        {lines.map(({ me, body }, i) => (
          <li key={i} className={`max-w-[88%] ${me ? 'self-end' : 'self-start'}`}>
            {!!body.photos?.length && <div className="mb-1 grid grid-cols-3 gap-1">{body.photos.map((src) => (
              <img key={src} src={src.startsWith('blob:') ? src : `/media/${src}-480.webp`} alt="" className="size-20 rounded-plate object-cover" />
            ))}</div>}
            {body.text && <p className={`w-fit rounded-box px-3.5 py-2 wrap-anywhere whitespace-pre-line ${me ? 'ml-auto rounded-br-none bg-ink text-white' : 'rounded-bl-none bg-gravel'}`}>{body.text}</p>}
            {body.buttons && <ul className="mt-1.5 grid gap-1.5">{body.buttons.map((b) => <li key={b.title}>{b.url ? <a href={here(b.url)} className="flex min-h-11 items-center justify-center rounded-plate border border-line px-4 font-semibold hover:border-ink">{b.title}</a> : <button type="button" onClick={() => send({ text: b.title, payload: b.payload })} className="min-h-11 w-full rounded-plate border border-line px-4 font-semibold hover:border-ink">{b.title}</button>}</li>)}</ul>}
            {body.cards && <ul className="no-bar flex gap-2 overflow-x-auto">{body.cards.map((c) => (
              <li key={c.url} className="w-56 shrink-0"><a href={here(c.url)} className="block overflow-hidden rounded-plate border border-line">
                {c.image && <img src={c.image.includes('/media/') ? here(c.image) : c.image} alt="" className="aspect-[4/3] w-full object-cover" />}
                <span className="block p-2.5"><b className="block leading-snug">{c.title}</b><span className="line-clamp-2 text-sm text-muted">{c.subtitle}</span></span>
              </a></li>
            ))}</ul>}
          </li>
        ))}
        {busy && <li role="status" className="self-start text-muted">Бичиж байна</li>}
        <div ref={end} />
      </ul>
      {quick.length > 0 && !busy && <ul className="no-bar flex gap-2 overflow-x-auto px-4 pb-3">{quick.map((r) => <li key={r.payload} className="shrink-0"><button type="button" onClick={() => send({ text: r.title, payload: r.payload })} className="min-h-11 rounded-plate border border-ink px-3.5 font-medium">{r.title}</button></li>)}</ul>}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void send({ text: text.trim() }); }} className="flex items-center gap-1.5 border-t border-line p-2">
        <input ref={files} type="file" accept="image/*" multiple hidden onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; if (list.length) void send({ photos: list }); }} />
        <button type="button" aria-label="Зураг илгээх" onClick={() => files.current?.click()} className="grid size-11 shrink-0 place-items-center rounded-plate hover:bg-gravel"><ImagePlus aria-hidden className="size-6" /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Мессеж" placeholder="Мессеж бичих" maxLength={2000} className="h-11 min-w-0 flex-1 rounded-plate bg-gravel px-3" />
        <Button type="submit" busy={busy} disabled={!text.trim()} aria-label="Илгээх" className="size-11 shrink-0 px-0!">{!busy && <ArrowUp aria-hidden className="size-5" />}</Button>
        <button type="button" aria-label="Шинээр эхлэх" title="Шинээр эхлэх" onClick={() => { psid.current = freshId(); localStorage.setItem(STORE, psid.current); setLines([]); }} className="grid size-11 shrink-0 place-items-center rounded-plate text-muted hover:bg-gravel"><RotateCcw aria-hidden className="size-5" /></button>
      </form>
    </section>
  );
}
