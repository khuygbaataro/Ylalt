/**
 * Монгол бичвэрийг нэг хэлбэрт оруулах хэрэгсэл.
 *
 * Хүмүүс "цагаан", "tsagaan", "cagaan", "tsagan" гэж янз бүрээр бичдэг.
 * Бүгдийг нэг "араг яс" болгож байж хайлт, AI, Messenger бот зөв ойлгоно.
 */

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ү: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e',
  ю: 'yu', я: 'ya',
};

const isCyrillic = (s: string) => /[\u0400-\u04ff]/.test(s);

function fromCyrillic(word: string): string {
  let out = '';
  for (const ch of word) out += CYRILLIC[ch] ?? ch;
  return out;
}

function fromLatin(word: string): string {
  return (
    word
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/kh/g, 'h')
      .replace(/x/g, 'h')
      .replace(/zh/g, 'j')
      .replace(/ck/g, 'k')
      .replace(/c(?!h)/g, 'ts')
      .replace(/w/g, 'v')
      // Галигаар ү-г "v" гэж бичих нь элбэг: hvn = хүн, vne = үнэ.
      .replace(/vv/g, 'u')
      .replace(/(^|[^aeiouy0-9\s])v(?=[^aeiouyv0-9\s])/g, '$1u')
      // "yne" = үнэ. Үгийн дундах "y" бол и/й/ы.
      .replace(/^y(?=[^aeiou])/g, 'u')
      .replace(/y(?![aou])/g, 'i')
      .replace(/ye/g, 'e')
  );
}

const collapse = (s: string) => s.replace(/([a-z])\1+/g, '$1');

/** Нэг үгийн араг яс. o/u-г ялгана. */
export function strictKey(word: string): string {
  const w = word.toLowerCase();
  if (w === 'wv') return 'vw';
  if (w === 'vw' || w === 'byd') return w; // "vv" = "ү", "byd" = "бид" болж хувирахаас сэргийлнэ
  return collapse(isCyrillic(w) ? fromCyrillic(w) : fromLatin(w));
}

/** o, u хоёрыг нэг болгосон араг яс: галигаар ө-г "o" ч, "u" ч гэж бичдэг. */
export function looseKey(word: string): string {
  return collapse(strictKey(word).replace(/o/g, 'u'));
}

/** Араг яс + эх бичвэрийн аль хэсгээс гарсныг нь заах байрлал. */
export type Loose = {
  text: string;
  /** Араг ясны [from, to) хэсэг нь эх бичвэрийн [start, end) байсан. */
  parts: { from: number; to: number; start: number; end: number }[];
};

export function looseParts(text: string): Loose {
  const out: Loose = { text: '', parts: [] };
  // "приус41" → "приус", "41". Тусгаар тэмдэг бүрийг нэг зай болгоно.
  for (const m of text.toLowerCase().matchAll(/\d+|[^\d\P{L}]+|[^\p{L}\d]+/gu)) {
    const raw = m[0];
    if (!/[\p{L}\d]/u.test(raw)) {
      if (out.text && !out.text.endsWith(' ')) out.text += ' ';
      continue;
    }
    const from = out.text.length;
    out.text += looseKey(raw);
    out.parts.push({ from, to: out.text.length, start: m.index, end: m.index + raw.length });
  }
  out.text = out.text.trimEnd();
  return out;
}

/** Бүтэн өгүүлбэрийг араг ястай болгоно. */
export const looseText = (text: string): string => looseParts(text).text;

const number = (raw: string, start: number): Token => ({
  raw, strict: raw, loose: raw, cyrillic: false, num: Number(raw), start, end: start + raw.length,
});

export type Token = {
  /** Хүний бичсэн хэвээр (жижиг үсгээр). */
  raw: string;
  strict: string;
  loose: string;
  cyrillic: boolean;
  /** Тоо бол тоон утга. */
  num: number | null;
  start: number;
  end: number;
};

/**
 * Үг, тоогоор нь салгана. "30сая" → 30 + сая, "25-30" → 25, 30.
 * 23.8 ба 23,8 нь нэг тоо; 23 800 000 ба 23,800,000 нь мөн нэг тоо.
 */
export function tokenize(text: string): Token[] {
  const src = text.toLowerCase();
  const out: Token[] = [];
  const re = /\d{1,3}(?:[ ,.'’]\d{3})+(?!\d)|\d+(?:[.,]\d+)?|[\p{L}]+/gu;
  for (const m of src.matchAll(re)) {
    const raw = m[0];
    const start = m.index;
    if (/^\d/.test(raw)) {
      const grouped = /^\d{1,3}(?:[ ,.'’]\d{3})+$/.test(raw);
      // "570 150 сая" бол хоёр тусдаа тоо, "185 000 км" бол нэг тоо.
      const pair = raw.match(/^(\d{1,3}) (\d{3})$/);
      if (pair && pair[2] !== '000' && !/^\s*(?:км|km|₮|төг)/.test(src.slice(start + raw.length))) {
        const second = start + pair[1].length + 1;
        out.push(number(pair[1], start), number(pair[2], second));
        continue;
      }
      const num = grouped ? Number(raw.replace(/\D/g, '')) : Number(raw.replace(',', '.'));
      out.push({ raw, strict: raw, loose: raw, cyrillic: false, num, start, end: start + raw.length });
    } else {
      out.push({
        raw,
        strict: strictKey(raw),
        loose: looseKey(raw),
        cyrillic: isCyrillic(raw),
        num: null,
        start,
        end: start + raw.length,
      });
    }
  }
  return out;
}

/** Тийн ялгал, хамаатуулах нөхцөл: жийп-ний, хайбрид-тай, саяа-аас … */
const SUFFIX =
  /^(?:i|in|ig|n|ni|nig|gin|gig|tai|toi|tei|tui|taig|teig|toig|tuig|s|as|es|os|us|gas|ges|gos|r|ar|er|or|ur|gar|ger|gor|ru|lu|d|t|dag|deg|dog|dug|g|a|e|o|u|gu|gui|h|iha|ihe|iho|ihu|tan|ten|chu)$/;

export type Keyword = {
  strict: string;
  loose: string;
  /** Яг таарах ёстой: нөхцөл, өөр бичлэгийг тооцохгүй. */
  exact?: boolean;
};

/** Төгсгөлд нь "!" тавибал яг таарах ёстой гэсэн үг. */
export function keyword(word: string): Keyword {
  const exact = word.endsWith('!');
  const w = exact ? word.slice(0, -1) : word;
  return { strict: strictKey(w), loose: looseKey(w), ...(exact && { exact }) };
}

/**
 * Үг түлхүүр үгтэй таарч байна уу. Кирилл үгийг чанд, галигийг сул тулгана.
 * Нөхцөл залгасан үгийг ч танина: "хайбридтай", "жийпний".
 */
export function matches(token: Token, kw: Keyword): boolean {
  if (token.num !== null) return token.raw === kw.strict;
  if (kw.exact) return token.strict === kw.strict;
  const [word, key] = token.cyrillic ? [token.strict, kw.strict] : [token.loose, kw.loose];
  if (word === key) return true;
  if (key.length < 3 || !word.startsWith(key)) return false;
  return SUFFIX.test(word.slice(key.length));
}

/** URL-д ашиглах нэр: "Land Cruiser Prado" → "land-cruiser-prado". */
export function slugify(text: string): string {
  const latin = text
    .toLowerCase()
    .split(/([\u0400-\u04ff]+)/)
    .map((p) => (isCyrillic(p) ? fromCyrillic(p) : p))
    .join('');
  return (
    latin
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'x'
  );
}

/** Олон зай, далд тэмдэгтийг цэвэрлэнэ. */
export function cleanLine(text: unknown, max = 200): string {
  return String(text ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Тайлбар: мөр шилжилтийг хадгална, 2-оос олон хоосон мөрийг нэгтгэнэ. */
export function cleanText(text: unknown, max = 4000): string {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}
