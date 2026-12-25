'use client';
import { ArrowUp, RotateCcw, SendHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { AdvisorEvent, AdvisorMessage } from '@/lib/advisor';
import { CarCard } from '../car/card';
import { Button } from '../ui/button';
import { useToast } from '../ui/toast';
import { Rich } from './rich';
import { why } from '../site/net';

const STORE = 'ylalt:zuvluh';
const EXAMPLES = ['30 саяд багтах гэр бүлийн машин', 'Бензин бага иддэг хотын машин', 'Prius 41 эсвэл Aqua, аль нь дээр вэ?', 'Сард 800 мянга төлж чадна', 'Хөдөө их явна, 4WD хэрэгтэй', 'Машин авахдаа юу шалгах вэ?'];
const ABOUT_CAR = ['Үнэ нь боломжийн юу?', 'Юуг нь шалгах вэ?', 'Сард хэд төлөх вэ?', 'Ижил машин байна уу?'];
const empty = (): AdvisorMessage => ({ role: 'assistant', text: '', cars: [], replies: [] });

export function AdvisorChat({ listing, start, simple }: { listing?: number; start?: string; simple?: boolean }) {
  const store = listing ? `${STORE}:${listing}` : STORE;
  const [messages, setMessages] = useState<AdvisorMessage[]>([]);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const thread = useRef<string | undefined>(undefined);
  const stop = useRef<AbortController | null>(null);
  const started = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastAsked = useRef<HTMLLIElement>(null);
  const toast = useToast();

  async function ask(message: string) {
    const said = message.trim();
    if (!said || stop.current) return;
    const control = (stop.current = new AbortController());
    setText('');
    setBusy(true);
    setStatus('Бодож байна');
    setMessages((m) => [...m, { role: 'user', text: said, cars: [], replies: [] }, empty()]);
    requestAnimationFrame(() => lastAsked.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    const change = (f: (last: AdvisorMessage) => AdvisorMessage) => setMessages((m) => [...m.slice(0, -1), f(m[m.length - 1])]);
    const fail = (why: string) => {
      setMessages((m) => (m[m.length - 1].text || m[m.length - 1].cars.length ? m : m.slice(0, -2)));
      setText((now) => now || said);
      toast(why, { bad: true });
    };
    try {
      const res = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ thread: thread.current, message: said, listing }), signal: control.signal });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.message ?? 'Холбогдож чадсангүй. Дахин оролдоно уу.');
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let left = ''; ;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (left + value).split('\n');
        left = lines.pop() ?? '';
        for (const l of lines) {
          const e = JSON.parse(l) as AdvisorEvent;
          if (e.type === 'thread') { thread.current = e.id; localStorage.setItem(store, e.id); }
          if (e.type === 'status') setStatus(e.text);
          if (e.type === 'text') change((m) => ({ ...m, text: m.text + e.text }));
          if (e.type === 'cars') change((m) => ({ ...m, cars: [...m.cars, e.block] }));
          if (e.type === 'replies') change((m) => ({ ...m, replies: e.items }));
          if (e.type === 'error') fail(e.message);
        }
      }
    } catch (e) {
      if (!control.signal.aborted) fail(why(e));
    } finally {
      if (stop.current === control) { stop.current = null; setBusy(false); setStatus(''); }
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (start) {
      const url = new URL(location.href);
      url.searchParams.delete('q');
      history.replaceState(history.state, '', url);
      void ask(start);
      return;
    }
    const id = localStorage.getItem(store);
    if (!id) return;
    fetch(`/api/ai?thread=${encodeURIComponent(id)}`).then((r) => r.json()).then((d: { messages: AdvisorMessage[] }) => {
      if (!d.messages.length || stop.current) return;
      thread.current = id;
      setMessages(d.messages);
    }).catch(() => {});
    // Зөвхөн хуудас нээгдэхэд нэг удаа.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function restart() {
    stop.current?.abort();
    stop.current = null;
    thread.current = undefined;
    localStorage.removeItem(store);
    setMessages([]);
    setBusy(false);
    setStatus('');
    input.current?.focus();
  }

  const last = messages[messages.length - 1];
  const fresh = !messages.length;
  const quick = busy || fresh ? [] : last.replies;
  const asked = messages.findLastIndex((m) => m.role === 'user');
  return (
    <div className="flex flex-1 flex-col">
      {fresh && (
        <ul className="grid gap-2 pt-5 pb-4 sm:grid-cols-2">
          {(listing ? ABOUT_CAR : EXAMPLES).map((q) => (
            <li key={q}><button type="button" onClick={() => ask(q)} className="flex min-h-13 w-full items-center justify-between gap-3 rounded-box rounded-bl-none bg-gravel px-4 py-2.5 text-left leading-snug hover:bg-line/70">{q}<SendHorizontal aria-hidden className="size-5 shrink-0 opacity-60" /></button></li>
          ))}
        </ul>
      )}
      <ul aria-live="polite" aria-busy={busy} className={fresh ? '' : 'grid gap-5 py-5'}>
        {messages.map((m, i) => (
          <li key={i} ref={i === asked ? lastAsked : undefined} className="scroll-mt-24">
            {m.role === 'user' ? <p className="ml-auto w-fit max-w-[85%] rounded-box rounded-br-none bg-gravel px-4 py-2.5 whitespace-pre-line">{m.text}</p> : (
              <div className="grid gap-4">
                {m.text && <div className="max-w-prose text-[1.0625rem]"><Rich text={m.text} /></div>}
                {m.cars.map((b, j) => (
                  <section key={j} aria-label={b.title}>
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{b.items.map(({ card, note: why }) => <li key={card.id}><CarCard card={card} note={why} /></li>)}</ul>
                    {b.total > b.items.length && <Link href={b.href} className="mt-3 inline-flex min-h-11 items-center link">Бүх {b.total} зарыг харах</Link>}
                  </section>
                ))}
              </div>
            )}
          </li>
        ))}
        {busy && !last?.text && <li role="status" className="flex items-center gap-2.5 text-muted"><span aria-hidden className="size-2.5 animate-pulse rounded-full bg-brand" />{status}</li>}
      </ul>
      <div className={`sticky bottom-0 z-20 bg-plate pt-2 ${fresh ? 'max-sm:mt-auto' : 'mt-auto'} pb-[calc(.625rem+env(safe-area-inset-bottom))]`}>
        {/* Яриа явж байхад нэг мөрөнд багтаж, хариулт уншихад саад болохгүй. */}
        {quick.length > 0 && <ul className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2.5 sm:mx-0 sm:flex-wrap sm:px-0">{quick.map((r) => <li key={r} className="shrink-0"><button type="button" onClick={() => ask(r)} className="min-h-11 rounded-plate border border-line bg-plate px-3.5 text-left font-medium hover:border-ink">{r}</button></li>)}</ul>}
        <form onSubmit={(e) => { e.preventDefault(); void ask(text); }} className="flex items-end gap-2 rounded-[14px] border border-ink/30 bg-plate p-1.5 hover:border-ink/60 has-[textarea:focus-visible]:outline-3 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-ink">
          <label className="min-w-0 flex-1"><span className="sr-only">Асуултаа бичнэ үү</span>
            <textarea ref={input} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={1000} enterKeyHint="send" placeholder={listing ? 'Энэ машины талаар асуугаарай' : 'Ямар машин хайж байна вэ?'} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } }} className="field-sizing-content block max-h-36 min-h-11 w-full resize-none bg-transparent px-2.5 py-2.5 outline-none" />
          </label>
          <Button type="submit" busy={busy} disabled={!text.trim() && !busy} aria-label="Илгээх" className="size-11 shrink-0 px-0!">{!busy && <ArrowUp aria-hidden className="size-5" />}</Button>
        </form>
        <div className="mt-1.5 flex items-start justify-between gap-3 text-sm leading-snug text-muted">
          <p>{simple ? 'Одоо хялбар горимоор хариулж байна.' : 'AI алдаж болно.'} Мэдээллийг зараас нь шалгаарай.</p>
          {messages.length > 0 && <button type="button" onClick={restart} className="-my-1.5 inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-ink hover:underline"><RotateCcw aria-hidden className="size-4" />Шинээр эхлэх</button>}
        </div>
      </div>
    </div>
  );
}
