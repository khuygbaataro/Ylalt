'use client';
import { useCallback, useSyncExternalStore } from 'react';

const NONE: number[] = [];
const cache = new Map<string, { raw: string | null; list: number[] }>();
const EVENT = 'ylalt:list';

function read(key: string): number[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(key); } catch { return NONE; }
  const known = cache.get(key);
  if (known && known.raw === raw) return known.list;
  let list = NONE;
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (Array.isArray(parsed)) list = parsed.filter((x): x is number => Number.isInteger(x));
  } catch { /* эвдэрсэн бичлэгийг хоосон гэж үзнэ */ }
  cache.set(key, { raw, list });
  return list;
}

/** Энэ төхөөрөмж дээрх зарын дугаарууд: хадгалсан, харьцуулах, саяхан үзсэн. */
export function useLocalList(key: string): [number[], (next: number[]) => void] {
  const subscribe = useCallback((run: () => void) => {
    window.addEventListener('storage', run);
    window.addEventListener(EVENT, run);
    return () => { window.removeEventListener('storage', run); window.removeEventListener(EVENT, run); };
  }, []);
  const list = useSyncExternalStore(subscribe, () => read(key), () => NONE);
  const save = useCallback((next: number[]) => {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* хувийн горим */ }
    window.dispatchEvent(new Event(EVENT));
  }, [key]);
  return [list, save];
}
