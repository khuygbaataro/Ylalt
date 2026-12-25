/** Хүн тоог янз бүрээр бичдэг: "23.8", "23,800,000", "23.8 сая", "28с". Ойлгосноо маягт дээр буцааж харуулна. */
function plain(text: string): { value: number; unit: string } | null {
  const t = text.toLowerCase().replace(/[\s₮']|төгрөг|төг|км|km/g, '');
  const m = /^(\d[\d.,]*)(сая|с|m|мянга|мян|мянган|к|k|л|l)?$/.exec(t);
  if (!m) return null;
  const digits = /^\d{1,3}([.,]\d{3})+$/.test(m[1]) ? m[1].replace(/[.,]/g, '') : m[1].replace(',', '.');
  const value = Number(digits);
  return Number.isFinite(value) ? { value, unit: m[2] ?? '' } : null;
}
const isMillion = (u: string) => u === 'сая' || u === 'с' || u === 'm';
const isThousand = (u: string) => u.startsWith('мян') || u === 'к' || u === 'k';

/** 23.8 → 23,800,000. 23800 → 23,800,000 (мянгаар бичсэн). 23800000 → хэвээр. */
export function readPrice(text: string): number | null {
  const n = plain(text);
  if (!n) return null;
  const by = isMillion(n.unit) ? 1e6 : isThousand(n.unit) ? 1e3 : n.value < 5000 ? 1e6 : n.value < 500_000 ? 1e3 : 1;
  return Math.round(n.value * by);
}

/** 185 → 185,000 км. 185000 → хэвээр. */
export function readKm(text: string): number | null {
  const n = plain(text);
  if (!n || isMillion(n.unit)) return null;
  return Math.round(n.value * (isThousand(n.unit) || n.value < 1000 ? 1000 : 1));
}

/** 1.8 → 1800 см³. */
export function readEngine(text: string): number | null {
  const n = plain(text);
  return n ? Math.round(n.value <= 20 ? n.value * 1000 : n.value) : null;
}
