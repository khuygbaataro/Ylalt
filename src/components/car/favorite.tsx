'use client';
import { Heart } from 'lucide-react';
import { useEffect } from 'react';
import { useLocalList } from '@/lib/local-list';
import { useToast } from '../ui/toast';

export const FAVORITES = 'ylalt:hadgalsan';
/** Нэвтрээгүй үед серверт явуулахгүй: 401 гараад console дүүрнэ. */
let signedIn = false;

/** Нэвтрээгүй ч хадгална (энэ төхөөрөмж дээр). Нэвтэрсэн бол бүртгэлд нь давхар үлдэнэ. */
export function FavoriteButton({ id, label, className = '' }: { id: number; label?: boolean; className?: string }) {
  const [list, save] = useLocalList(FAVORITES);
  const toast = useToast();
  const on = list.includes(id);
  const toggle = () => {
    save(on ? list.filter((x) => x !== id) : [id, ...list].slice(0, 200));
    if (!on) toast('Хадгаллаа.', { action: { label: 'Үзэх', href: '/hadgalsan' } });
    if (signedIn) void fetch('/api/favorites', { method: 'POST', body: JSON.stringify({ listing: id, on: !on }) }).catch(() => {});
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={on} aria-label={label ? undefined : on ? 'Хадгалснаас хасах' : 'Хадгалах'}
      className={`z-10 inline-flex items-center justify-center gap-2 transition-colors ${className}`}>
      <Heart aria-hidden className={`size-5.5 ${on ? 'fill-stop text-stop' : ''}`} />
      {label && (on ? 'Хадгалсан' : 'Хадгалах')}
    </button>
  );
}

/** Нэвтэрсний дараа нэг удаа: төхөөрөмж дээрхийг бүртгэлтэй нь нэгтгэнэ. */
export function FavoriteSync({ userId }: { userId: string }) {
  const [list, save] = useLocalList(FAVORITES);
  useEffect(() => {
    signedIn = true;
    return () => { signedIn = false; };
  }, []);
  useEffect(() => {
    const key = `ylalt:sync:${userId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    fetch('/api/favorites', { method: 'PUT', body: JSON.stringify({ ids: list }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ids: number[] } | null) => { if (d) save(d.ids); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- нэг л удаа
  }, [userId]);
  return null;
}
