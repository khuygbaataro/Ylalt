const KEY = 'ylalt:source';

/** Энэ зар руу хаанаас орж ирснийг олно. Зөвхөн хамгийн түрүүнд нээсэн зард нь тооцно, дараагийн заруудад тооцохгүй. */
export function sourceOf(id: number): string {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { id: number; source: string } | null;
    if (kept?.id === id) return kept.source;
    const p = new URLSearchParams(location.search);
    let source = p.get('utm_source') ?? p.get('src') ?? (p.has('fbclid') ? 'facebook' : '');
    const [first] = performance.getEntriesByType('navigation');
    if (!source && document.referrer && first && new URL(first.name).pathname === location.pathname) {
      const host = new URL(document.referrer).hostname;
      if (host !== location.hostname) source = /facebook|fb\.|instagram/.test(host) ? 'facebook' : /messenger/.test(host) ? 'messenger' : /google/.test(host) ? 'google' : 'other';
    }
    if (!source) return 'direct';
    sessionStorage.setItem(KEY, JSON.stringify({ id, source }));
    return source;
  } catch {
    return 'direct';
  }
}
