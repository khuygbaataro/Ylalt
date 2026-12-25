import 'server-only';
import { eq } from 'drizzle-orm';
import { blank, brandOf, fillFrom, modelOf, OTHER, type SellState, toInput } from '@/components/sell/state';
import { absoluteUrl, site } from '@/config/site';
import { db } from '@/db';
import { aiThreads, messengerMessages, messengerThreads, type Listing, type Photo } from '@/db/schema';
import { topicOf } from '@/domain/advisor';
import { formatKm, formatNumber, formatPhone, formatPrice, normalizePhone } from '@/domain/format';
import { COLORS, DRIVES, FUELS, GEARBOXES, labelOf, shortOf, STEERINGS } from '@/domain/options';
import { fieldErrors, listingPatch, MAX_PHOTOS, MIN_PHOTOS } from '@/domain/listing-input';
import { readKm, readPrice } from '@/domain/read-number';
import { understandAd } from '@/domain/understand';
import type { AdvisorCars } from '@/lib/advisor';
import { shareImage } from '@/lib/listing';
import { answer, prepare } from '../ai';
import { makeToken } from '../env';
import { AppError } from '../errors';
import { hit } from '../limits';
import { createListing, dropDraft } from '../listings/service';
import { storeRemotePhotos } from '../remote-photos';
import type { InEvent, OutMessage } from './types';

type Field = 'car' | 'year' | 'price' | 'mileage' | 'photos' | 'phone';
type State = {
  mode: 'idle' | 'sell' | 'find';
  sell?: Omit<SellState, 'photos'>;
  photos: Photo[];
  said: string[];
  asked: Field[];
  askedAt: number;
  /** AI зөвлөхийн яриа. */
  ai?: string;
  /** Зарах, хайх нь тодорхойгүй үед түр хадгалсан бичвэр. */
  last?: string;
  /** Хүн хариулж байх хугацаанд бот дуугүй байна. */
  pausedUntil?: number;
};
type Send = (m: OutMessage) => Promise<void> | void;

const WEEK = 7 * 86_400;
const HOUR = 3_600_000;
const start = (): State => ({ mode: 'idle', photos: [], said: [], asked: [], askedAt: 0 });

const MENU: OutMessage['replies'] = [{ title: 'Зар нэмэх', payload: 'SELL' }, { title: 'Машин хайх', payload: 'FIND' }, { title: 'Хүнтэй ярих', payload: 'HUMAN' }];
const CANCEL = { title: 'Болих', payload: 'CANCEL' };
const WELCOME: OutMessage = { text: `Сайн байна уу? Би ${site.nameOf} автомат туслах. Машинаа зарах бол зураг, мэдээллээ энд илгээгээрэй. Машин хайж байвал төсөв, загвараа бичээрэй.`, replies: MENU };
const HOW_TO_SELL = `Машиныхаа ${MIN_PHOTOS}-аас дээш зургийг илгээгээд, марк, он, гүйлт, үнэ, утсаа бичээрэй. Дараалал хамаагүй.\n\nЖишээ нь: Приус 41, 2013/2023 он, 150 мянган км, 23.8 сая, утас 99xxxxxx`;

const QUESTION: Record<Field, (left: number) => string> = {
  car: () => 'Ямар марк, загвар вэ? Жишээ нь: Toyota Prius 41',
  year: () => 'Хэдэн онд үйлдвэрлэсэн бэ?',
  price: () => 'Хэдэн төгрөгөөр зарах вэ? Үнээ тохирох бол «тохирно» гэж бичээрэй.',
  mileage: () => 'Хэдэн км явсан бэ?',
  photos: (left) => `Дахиад ${left} зураг илгээгээрэй. Урд, хойд, салоны зураг байвал сайн.`,
  phone: () => 'Худалдан авагч залгах утасны дугаараа бичээрэй.',
};
const NAMES: Record<Field, (left: number) => string> = {
  car: () => 'марк, загвар', year: () => 'үйлдвэрлэсэн он', price: () => 'үнэ', mileage: () => 'гүйлт', photos: (left) => `${left} зураг`, phone: () => 'утасны дугаар',
};

/** Нэг хүний мессежүүдийг дарааллаар нь боловсруулна: зэрэг ирсэн хоёр мессеж бие биеийнхээ санах ойг дарахгүй. */
const queue = new Map<string, Promise<void>>();
export function handleEvent(e: InEvent, send: Send): Promise<void> {
  const next = (queue.get(e.psid) ?? Promise.resolve()).then(() => handle(e, send));
  const settled = next.catch(() => {}).finally(() => { if (queue.get(e.psid) === settled) queue.delete(e.psid); });
  queue.set(e.psid, settled);
  return next;
}

async function handle(e: InEvent, send: Send): Promise<void> {
  await db.insert(messengerThreads).values({ psid: e.psid }).onConflictDoNothing();
  const seen = await db.insert(messengerMessages)
    .values({ psid: e.psid, mid: e.mid ?? null, fromUser: true, body: { text: e.text ?? '', photos: e.photos?.map((p) => p.src) ?? [], images: e.images?.length ?? 0 } })
    .onConflictDoNothing().returning({ id: messengerMessages.id });
  if (!seen.length) return;
  if (commandOf(e.text ?? '') === 'FORGET') return forget(e.psid, send);
  const say: Send = async (m) => {
    await db.insert(messengerMessages).values({ psid: e.psid, fromUser: false, body: m });
    await send(m);
  };
  const quota = await hit(`messenger:${e.psid}`, 60, 600);
  if (!quota.ok) return void (quota.left === 0 && (await hit(`messenger:said:${e.psid}`, 1, 600)).ok && await say({ text: 'Хэт олон мессеж ирлээ. 10 минутын дараа үргэлжлүүлээрэй.' }));
  const [row] = await db.select().from(messengerThreads).where(eq(messengerThreads.psid, e.psid));
  const state = { ...start(), ...(row.state as Partial<State>) };
  const out: OutMessage[] = [];
  const listingId = await decide(state, e, (m) => { out.push(m); });
  await db.update(messengerThreads).set({ state, ...(listingId && { listingId }) }).where(eq(messengerThreads.psid, e.psid));
  for (const m of out) await say(m);
}

/** Хүн хүсвэл чатын түүх, ноорог, AI яриаг нь тэр дор нь устгана. Нийтэлсэн зар нь сайтын бүртгэлд үлдэнэ. */
async function forget(psid: string, send: Send): Promise<void> {
  const [row] = await db.delete(messengerThreads).where(eq(messengerThreads.psid, psid)).returning();
  if (row?.listingId) await dropDraft(row.listingId);
  const ai = (row?.state as Partial<State> | undefined)?.ai;
  if (ai) await db.delete(aiThreads).where(eq(aiThreads.id, ai));
  await send({ text: 'Таны чатын түүх, нийтлээгүй ноорог устлаа. Сайтад нийтэлсэн зар, бүртгэлээ сайтын «Миний зарууд» хэсгийн тохиргооноос устгаарай.', buttons: [{ title: 'Тохиргоо нээх', url: absoluteUrl('/minii?tab=tohirgoo') }] });
}

/** Санах ойг өөрчилж, хариуг `say`-д өгнө. Ноорог зар үүсвэл дугаарыг нь буцаана. */
async function decide(st: State, e: InEvent, say: (m: OutMessage) => void): Promise<number | void> {
  let text = (e.payload?.startsWith('Q:') ? e.payload.slice(2) : e.payload ? '' : e.text ?? '').trim().slice(0, 4000);
  let command = e.payload && !e.payload.startsWith('Q:') ? e.payload : commandOf(text);

  if (st.pausedUntil && st.pausedUntil > Date.now()) {
    if (!command || command === 'HUMAN') return;
    st.pausedUntil = undefined;
  }
  if (command === 'HUMAN') {
    st.pausedUntil = Date.now() + 12 * HOUR;
    return say({ text: 'За, бот түр чимээгүй байна. Хуудасны ажилтан энд хариулна. Ботоор үргэлжлүүлэх бол доорхыг дараарай.', replies: MENU!.slice(0, 2) });
  }
  if (command === 'START') { Object.assign(st, start(), { ai: undefined, sell: undefined, last: undefined }); return say(WELCOME); }
  if (command === 'CANCEL') { reset(st); return say({ text: 'За, болилоо. Илгээсэн зураг, мэдээллийг тань зар болгохгүй.', replies: MENU }); }
  if (command === 'SELL_LAST' || command === 'FIND_LAST') { text = st.last ?? ''; st.last = undefined; st.mode = command === 'SELL_LAST' ? 'sell' : 'find'; command = undefined; }
  if (command === 'SELL') { if (st.mode !== 'sell') reset(st); st.mode = 'sell'; return say({ text: HOW_TO_SELL, replies: [CANCEL] }); }
  if (command === 'FIND') { reset(st); st.mode = 'find'; return say({ text: 'Төсөв, юунд унах, загвараа бичээрэй. Жишээ нь: 25 сая хүртэл, гэр бүлээрээ унах машин', replies: ['20 сая хүртэл', '20–30 сая', 'Prius 41', 'Жийп'].map(asReply) }); }
  if (command === 'OK' && st.sell && !missing(st).length) return finish(st, say);
  if (command === 'EDIT') { st.mode = 'sell'; return say({ text: 'Юуг засах вэ? Зөвөөр нь бичээрэй. Жишээ нь: үнэ 22 сая. Зураг нэмж илгээж ч болно.', replies: [CANCEL] }); }

  const photos = [...(e.photos ?? []), ...(e.images?.length ? await storeRemotePhotos(e.images.slice(0, MAX_PHOTOS)) : [])];
  const failed = (e.images?.length ?? 0) > 0 && photos.length === 0;
  if (st.mode !== 'sell' && photos.length) { if (st.mode === 'find') reset(st); st.mode = 'sell'; }
  if (st.mode !== 'sell' && text) {
    const want = intentOf(text);
    if (want === 'sell') { if (st.mode === 'find') reset(st); st.mode = 'sell'; }
    if (want === 'unsure') {
      st.last = text;
      return say({ text: 'Энэ машиныг зарах гэж байна уу, эсвэл ийм машин хайж байна уу?', replies: [{ title: 'Зарна', payload: 'SELL_LAST' }, { title: 'Хайж байна', payload: 'FIND_LAST' }] });
    }
    if (want === 'find') st.mode = 'find';
    if (want === 'hello') return say(WELCOME);
  }
  if (st.mode === 'sell') return sell(st, text, photos, failed, say);
  if (!text) return say(e.other ? { text: 'Одоогоор бичвэр, зургийг л ойлгоно. Юу хийхээ сонгоорой.', replies: MENU } : WELCOME);
  return find(st, text, e.psid, say);
}

const asReply = (t: string) => ({ title: t.length > 20 ? `${t.slice(0, 19)}…` : t, payload: `Q:${t}` });
const reset = (st: State) => { Object.assign(st, { mode: 'idle', photos: [], said: [], asked: [], askedAt: 0 }); st.sell = undefined; st.last = undefined; };

function commandOf(text: string): string | undefined {
  const t = text.toLowerCase().replace(/[.!?\s]+$/, '');
  if (/^(?:болих|болъё|болилоо|цуцлах|цуцал|bolih|boliy|tsutslah|cancel)$/.test(t)) return 'CANCEL';
  if (/^(?:зар нэмэх|зар оруулах|зар оруулъя|зар нэмье|машинаа зарах|машин зарах|zar nemeh|zar oruulah|zar oruulya)$/.test(t)) return 'SELL';
  if (/^(?:машин хайх|хайх|mashin haih)$/.test(t)) return 'FIND';
  if (/^(?:зөв|зөв байна|тийм|болж байна|ok|ок|zuv|tiim)$/.test(t)) return 'OK';
  if (/^(?:засах|zasah)$/.test(t)) return 'EDIT';
  if (/^(?:хүнтэй ярих|оператор|ажилтан)$/.test(t)) return 'HUMAN';
  if (/^(?:бот|цэс|эхлэх|menu|start|bot)$/.test(t)) return 'START';
  if (/^(?:(?:миний )?(?:мэдээллийг?|мэдээллээ|өгөгдлөө) (?:минь |маань )?устга(?:х|аач|арай|на уу|ж өгөөч|ж өгнө үү)?|medeellee ustgah?)$/.test(t)) return 'FORGET';
}

/** Зарах уу, хайх уу: утас, «зарна» гэсэн үг бол зарах; «хайж байна», «хүртэл» бол хайх. */
function intentOf(text: string): 'sell' | 'find' | 'unsure' | 'hello' {
  const t = text.toLowerCase();
  if (topicOf(text) === 'hello') return 'hello';
  if (/хайж|хайна|авна|авъя|авмаар|авах гэ|байна уу|бна уу|бга юу|хэд вэ|хүртэл|доош|доогуур|дээш|сонго|санал|haij|avna|avya|baina uu|bnu|bgaa yu|hurtel|doosh|deesh/.test(t)) return 'find';
  if (/(?<!\p{L})(?:зарна|зарах|зарж|зарлаа|zarna|zarah|zarj)(?!\p{L})/u.test(t) || understandAd(text).phone) return topicOf(text) === 'sell' ? 'find' : 'sell';
  const ad = understandAd(text);
  const facts = [ad.car?.model, ad.price, ad.year, ad.mileage, ad.color, ad.importYear].filter(Boolean).length;
  // «20-30 сая», «2012-2015 он» гэсэн завсар бол хайлт.
  return ad.car && ad.price && facts >= 3 && !/\d\s*[-–]\s*\d+\s*(?:сая|say|он|on)/i.test(text) ? 'unsure' : 'find';
}

async function find(st: State, text: string, psid: string, say: (m: OutMessage) => void) {
  let words = '';
  let replies: string[] = [];
  const blocks: AdvisorCars[] = [];
  try {
    const ask = () => prepare({ thread: st.ai, message: text, userId: null, who: `messenger:${psid}` });
    const turn = await ask().catch((e: unknown) => {
      // Чатад «шинэ яриа» товч байхгүй: уртассан яриаг өөрөө шинээр эхлүүлнэ.
      if (!(e instanceof AppError) || e.status !== 409) throw e;
      st.ai = undefined;
      return ask();
    });
    st.ai = turn.thread.id;
    await answer(turn, (e) => {
      if (e.type === 'text') words += e.text;
      if (e.type === 'cars') blocks.push(e.block);
      if (e.type === 'replies') replies = e.items;
      if (e.type === 'error') words = e.message;
    });
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    words = e.message;
  }
  const plain = words.replace(/\[([^\]]+)\]\((\/[^)]*)\)/g, (_, t: string, to: string) => `${t}: ${absoluteUrl(to)}`).replace(/\*\*([^*]+)\*\*/g, '$1').trim();
  const quick = replies.map(asReply);
  if (!blocks.length) return say({ text: plain, replies: quick });
  if (plain) say({ text: plain });
  for (const [i, b] of blocks.entries()) {
    say({ cards: b.items.map(({ card: c, note }) => ({
      title: `${c.title} ${c.years}, ${formatPrice(c.price)}`, subtitle: note || [c.mileage !== null && formatKm(c.mileage), c.engine, c.steering && `${c.steering.toLowerCase()} хүрд`].filter(Boolean).join(', '),
      image: c.photos[0] && absoluteUrl(shareImage(c.photos[0])), url: tagged(c.href),
    })) });
    if (b.total > b.items.length) say({ text: `Нийт ${b.total} зар таарсан.`, buttons: [{ title: 'Бүгдийг харах', url: tagged(b.href) }], ...(i === blocks.length - 1 && { replies: quick }) });
    else if (i === blocks.length - 1 && quick.length) say({ text: 'Өөр юу мэдэх вэ?', replies: quick });
  }
}
const tagged = (href: string) => absoluteUrl(`${href}${href.includes('?') ? '&' : '?'}utm_source=messenger`);

const full = (st: State): SellState => ({ ...blank, ...st.sell, photos: st.photos as SellState['photos'] });

function missing(st: State): Field[] {
  const s = full(st);
  const out: Field[] = [];
  if (!brandOf(s) || !modelOf(s)) out.push('car');
  if (!s.year) out.push('year');
  if (!s.onRequest && !readPrice(s.price)) out.push('price');
  if (readKm(s.mileage) === null) out.push('mileage');
  if (st.photos.length < MIN_PHOTOS) out.push('photos');
  if (!normalizePhone(s.phone)) out.push('phone');
  return out;
}

function sell(st: State, text: string, photos: Photo[], failed: boolean, say: (m: OutMessage) => void) {
  const before = JSON.stringify(st.sell ?? {});
  const known = new Set(st.photos.map((p) => p.src));
  st.photos = [...st.photos, ...photos.filter((p) => !known.has(p.src))].slice(0, MAX_PHOTOS);
  if (text) {
    const next = answerTo(st, text);
    st.said = [...st.said, text].slice(-20);
    const { photos: _, ...rest } = next;
    void _;
    st.sell = rest;
  }
  const understood = JSON.stringify({ ...st.sell, description: '' }) !== JSON.stringify({ ...(JSON.parse(before) as object), description: '' });
  const need = missing(st);
  const left = MIN_PHOTOS - st.photos.length;
  // Зураг нэг нэгээрээ ирэхэд ижил асуултыг дахин дахин илгээхгүй.
  if (photos.length && !text && need.join() === st.asked.join() && Date.now() - st.askedAt < 20_000 && need.length) return;
  st.asked = need;
  st.askedAt = Date.now();
  if (!need.length) return say(review(st));
  const got = [
    failed && 'Зургийг авч чадсангүй. Дахин илгээгээрэй.',
    photos.length > 0 && `${st.photos.length} зураг авлаа.`,
    text && !understood && photos.length === 0 && 'Уучлаарай, сайн ойлгосонгүй.',
    text && understood && summary(full(st)) && `${summary(full(st))}.`,
  ].filter(Boolean).join(' ');
  const ask = need.length === 1 ? QUESTION[need[0]](left) : `Одоо дутуу: ${need.map((f) => NAMES[f](left)).join('; ')}. Нэг мессежээр бичиж болно.`;
  say({ text: `${got}${got ? '\n\n' : ''}${ask}`, replies: [CANCEL] });
}

/** Асуусан талбарт «2013», «25», «150 мянга» гэж ганц тоогоор хариулсныг ойлгоно. */
function answerTo(st: State, text: string): SellState {
  const s = full(st);
  const next = fillFrom(text, s);
  const same = (k: keyof SellState) => next[k] === s[k];
  const bare = /^[\d\s.,'’]+(?:сая|мянга|мянган|км|say|myanga|km|₮|төг\S*|он)?\.?$/i.test(text.trim());
  if (bare || !understandAd(text).car) {
    const n = text.replace(/[\s,'’]/g, '');
    const ask = (f: Field) => st.asked.includes(f);
    if (ask('phone') && normalizePhone(n) && !/сая|мянга|км/i.test(text)) return { ...next, phone: normalizePhone(n)! };
    if (ask('year') && same('year') && /^(?:19[5-9]\d|20\d\d)(?:он)?$/i.test(n)) return { ...next, year: n.slice(0, 4), mileage: s.mileage, price: s.price };
    if (bare && ask('price') && same('price') && !/км|km|мянга|myanga/i.test(text)) {
      const price = readPrice(text);
      if (price && price >= 500_000) return { ...next, price: formatNumber(price), mileage: s.mileage, year: s.year };
    }
    if (bare && ask('mileage') && same('mileage') && !/сая|say/i.test(text)) {
      const km = readKm(text);
      if (km !== null) return { ...next, mileage: formatNumber(km), price: s.price, year: s.year };
    }
  }
  if (st.asked.includes('price') && same('price') && next.negotiable) return { ...next, onRequest: true };
  if (st.asked.length === 1 && st.asked[0] === 'car' && !next.make && /^\p{L}[\p{L}\d-]*\s+[\p{L}\d][\p{L}\d\s-]{0,40}$/u.test(text.trim())) {
    const [brand, ...rest] = text.trim().split(/\s+/);
    return { ...next, make: OTHER, makeText: brand, model: OTHER, modelText: rest.join(' ') };
  }
  if (next.price !== s.price) next.onRequest = false;
  return next;
}

const summary = (s: SellState) => [
  [brandOf(s), modelOf(s)].filter(Boolean).join(' '), [s.year, s.importYear].filter(Boolean).join('/'), s.onRequest ? 'үнэ тохирно' : readPrice(s.price) && formatPrice(readPrice(s.price)!),
  readKm(s.mileage) !== null && formatKm(readKm(s.mileage)!),
].filter(Boolean).join(', ');

function review(st: State): OutMessage {
  const s = full(st);
  const more = [s.fuel && labelOf(FUELS, s.fuel), s.engine && `${s.engine} л`, s.gearbox && labelOf(GEARBOXES, s.gearbox), s.drive && shortOf(DRIVES, s.drive), s.steering && `${labelOf(STEERINGS, s.steering)} хүрд`, s.color && labelOf(COLORS, s.color)].filter(Boolean).join(', ');
  return {
    text: ['Шалгаарай.', `${brandOf(s)} ${modelOf(s)}, ${[s.year, s.importYear].filter(Boolean).join('/')} он`, `Үнэ: ${s.onRequest ? 'тохирно' : formatPrice(readPrice(s.price)!)}`, `Гүйлт: ${formatKm(readKm(s.mileage)!)}`, more, `Утас: ${formatPhone(s.phone)}`, `Зураг: ${st.photos.length}`].filter(Boolean).join('\n'),
    buttons: [{ title: 'Зөв байна', payload: 'OK' }, { title: 'Засах', payload: 'EDIT' }, CANCEL],
  };
}

/** Чатаас шууд нийтлэхгүй: зөвшөөрөл, эзэмшлийг сайт дээр нэвтэрч баталгаажуулна. */
async function finish(st: State, say: (m: OutMessage) => void): Promise<number | void> {
  const s = full(st);
  const description = st.said.map((t) => fillFrom(t, blank).description).filter((t) => t.length > 12 && commandOf(t) === undefined).join('\n');
  const input = listingPatch.safeParse({ ...toInput({ ...s, description }), photos: st.photos.map(({ src, w, h }) => ({ src, w, h })) });
  if (!input.success) {
    const why = Object.values(fieldErrors(input.error));
    return say({ text: `${why.join('. ')}. Зөвөөр нь бичээрэй.`, replies: [CANCEL] });
  }
  const { brand, model, year } = input.data;
  let l: Listing;
  try {
    l = await createListing({ userId: null }, { ...input.data, brand: brand!, model: model!, year: year! }, 'messenger');
  } catch (e) {
    if (!(e instanceof AppError) || !e.fields.photos) throw e;
    st.photos = [];
    return say({ text: 'Зургууд тань хадгалагдаагүй байна. Дахин илгээнэ үү.', replies: [CANCEL] });
  }
  reset(st);
  say({
    text: `Ноорог бэлэн боллоо. Доорх товчоор орж, Google-ээр нэвтрээд нийтлээрэй. Холбоос 7 хоног хүчинтэй.`,
    buttons: [{ title: 'Нийтлэх', url: absoluteUrl(`/messenger/zar?t=${encodeURIComponent(makeToken('claim', String(l.id), WEEK))}`) }],
  });
  return l.id;
}

export async function historyOf(psid: string) {
  return db.select({ id: messengerMessages.id, fromUser: messengerMessages.fromUser, body: messengerMessages.body }).from(messengerMessages).where(eq(messengerMessages.psid, psid)).orderBy(messengerMessages.id).limit(200);
}
