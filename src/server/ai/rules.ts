import 'server-only';
import { gather, hasBudget, hasNeed, isComparing, nothing, topicOf, type Topic, USE_NEEDS } from '@/domain/advisor';
import { typicalOf } from '@/domain/cars';
import { activeChips, emptyFilters, type Filters, sameKind } from '@/domain/filters';
import { formatKm, formatPrice, formatPriceFull, formatPriceRange } from '@/domain/format';
import { BODIES, DRIVES, FEATURES, FUELS, labelOf, PLATE_REGIONS, PLATE_STATUSES, shortOf, STEERINGS } from '@/domain/options';
import { PLATE_AGE_LIMIT, plateNotice } from '@/domain/plate';
import { understandSearch, USE_LABELS, wantedFilters, type Use } from '@/domain/understand';
import { getDetail, similarCars } from '../listings/detail';
import { searchListings } from '../listings/search';
import { candidates, type Found, foundByIds, queryOf, type Stored } from './shared';

/** Claude холбоогүй, эсвэл өдрийн хязгаар дууссан үеийн зөвлөх. Бүх өгүүлбэрээ сангийн тооноос гаргана. */
export type Reply = Omit<Stored, 'role'> & { replies: string[] };
const YEAR = new Date().getFullYear();
const AFTER = ['Илүү хямд нь', 'Бага гүйсэн нь', 'Дугаартай нь', 'Лизингтэй нь', 'Юу шалгаж авах вэ?'];

const ANSWERS: Record<Topic, () => Reply> = {
  hello: () => ({ ...ask('budget'), text: `Сайн байна уу? Төсөв, юунд унахаа хэлээрэй, сайтад байгаа зараас тохирохыг нь олъё.\n\n${QUESTIONS.budget.text}` }),
  thanks: () => ({ text: 'Зүгээр ээ. Өөр машин хайх, эсвэл асуух зүйл байвал бичээрэй.', replies: ['Өөр машин хайх', 'Юу шалгаж авах вэ?'] }),
  check: () => ({ text: 'Авахаасаа өмнө эдгээрийг шалгаарай.\n- Арлын дугаар гэрчилгээтэйгээ таарч байгаа эсэх\n- Гэрчилгээн дээрх нэр зарж байгаа хүнийх мөн эсэх\n- Торгууль, татвар, барьцаа байгаа эсэх\n- Хүйтэн асаалт, хайбрид бол батарейны байдал\n- Засварчны үзлэг\n\nБиечлэн үзэхээсээ өмнө урьдчилгаа бүү шилжүүлээрэй. [Дэлгэрэнгүй заавар](/tuslamj#ayulgui)', replies: ['Луйвраас яаж сэргийлэх вэ?', 'Өөр машин хайх'] }),
  scam: () => ({ text: 'Машинаа үзэхээс өмнө мөнгө бүү шилжүүлээрэй. «Өөр хүн авах гэж байна» гэж яаруулбал болгоомжтой байгаарай. Гэрчилгээн дээрх нэрийг иргэний үнэмлэхтэй нь тулгаж, бичгээр гэрээ хийгээд, эзэмшигч солигдсоны дараа үлдэгдлээ төлөөрэй.\n\nСэжигтэй зар харвал зарын доод талд «Зарын талаар мэдээлэх» гэж бий.', replies: ['Юу шалгаж авах вэ?'] }),
  plate: () => ({ text: `2025 оны 6 сарын 1-ээс Улаанбаатарт ${PLATE_AGE_LIMIT}-аас дээш жилийн настай машинд шинээр дугаар олгохоо больсон. Хуучин машин авах бол дугаартай нь хамт авахаа зарагчтай тохироорой. Журам өөрчлөгдөж болох тул Авто тээврийн үндэсний төвөөс лавлаарай.`, replies: ['Дугаартай машин харуул', `${YEAR - 10} оноос дээш`] }),
  tax: () => ({ text: 'Импортын татвар машины үнэ, мотор, нас, түлшнээс хамаарна. Монголд орж ирсэн машины хувьд ихэвчлэн төлөгдсөн байдаг ч баримтыг нь зарагчаас үзээрэй. Яг дүнг Гаалийн газраас лавлах нь найдвартай.', replies: ['Шинэ орж ирсэн машин', 'Юу шалгаж авах вэ?'] }),
  loan: () => ({ text: 'Банк, банк бус, зарагчийн өөрийн лизинг гэж байдаг. Урьдчилгаа, хүү нь өөр өөр. Зарын хуудас бүрд урьдчилгаа, хугацаагаа сольж сард төлөх дүнгээ тооцож болно. Энэ нь баримжаа, эцсийн нөхцөлийг зээлдүүлэгч тогтооно.', replies: ['Лизингтэй машин харуул', 'Сард 700 мянга төлж чадна'] }),
  sell: () => ({ text: 'Зар нэмэх үнэгүй. Зургаа оруулаад, марк, он, үнээ бичихэд болно. Өөр газар бичсэн зар байвал хуулж тавихад маягт өөрөө бөглөгдөнө. [Зар нэмэх](/zar-oruulah)', replies: ['Миний машин хэд хүрэх вэ?', 'VIP гэж юу вэ?'] }),
  vip: () => ({ text: 'VIP бол төлбөртэй сурталчилгаа. Хайлтын дээд талд, тусдаа хэсэгт гарна. Миний санал болгох дараалалд нөлөөлөхгүй. [Үнэ, нөхцөл](/tuslamj#vip)', replies: ['Өөр машин хайх'] }),
};

const QUESTIONS = {
  budget: { text: 'Төсөв тань хэд орчим вэ?', replies: ['20 сая хүртэл', '20–30 сая', '30–50 сая', 'Сард 700 мянга төлж чадна'] },
  use: { text: 'Голдуу юунд унах вэ?', replies: ['Хот дотор, ажилдаа', 'Гэр бүлээрээ', 'Хөдөө их явна', 'Такси, хүргэлтэд'] },
};
const ask = (q: keyof typeof QUESTIONS, before = ''): Reply => ({ text: `${before}${QUESTIONS[q].text}`, replies: QUESTIONS[q].replies, ask: q });

export async function adviseByRules(message: string, history: Stored[], listingId: number | null): Promise<Reply> {
  const ids = [...message.matchAll(/№\s?(\d{4,9})/g)].map((m) => Number(m[1]));
  if (ids.length > 1) return compare(ids);
  const now = understandSearch(message);
  if (now.filters.cars.length > 1 && isComparing(message)) return compareModels({ ...wantedFilters(now), q: '' }, now.uses);
  const searching = now.filters.cars.length > 0 || hasBudget(now) || now.uses.length > 0;
  if (listingId && !searching) {
    const about = await aboutCar(listingId, message);
    if (about) return about;
  }
  const topic = topicOf(message);
  if (topic && !(topic === 'check' ? false : searching)) return ANSWERS[topic]();

  const said = history.filter((m) => m.role === 'user').map((m) => m.text);
  const w = gather([...said, message]);
  const asked = new Set(history.map((m) => m.ask));
  if (nothing(w) && !asked.has('budget')) return ask('budget', 'Сайтад байгаа зараас танд тохирохыг олъё. ');
  const known = [summary(w.uses, w.filters), w.monthlyMax && `сард ${formatPriceFull(w.monthlyMax)} хүртэл`]
    .filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
  if (!w.filters.cars.length && !hasBudget(w) && !asked.has('budget')) return ask('budget', known && `${known}. Ойлголоо. `);
  if (!w.filters.cars.length && !hasNeed(w) && !asked.has('use')) return ask('use', known && `${known}. Ойлголоо. `);
  return recommend({ ...wantedFilters(w), q: '' }, w.uses, w.monthlyMax);
}

/** «Гэр бүлдээ, буруу хүрд, 30 сая ₮ хүртэл»: нэг өгүүлбэр тул зөвхөн эхнийх нь том үсгээр. Машин, газрын нэр хэвээр. */
const summary = (uses: Use[], f: Filters, starts = true) =>
  [...uses.map((u) => ({ id: 'use', label: USE_LABELS[u] })), ...activeChips({ ...f, q: '' })].slice(0, 6)
    .map(({ id, label }, i) => (i === 0 && starts) || /^(?:car|place)\./.test(id) ? label : label.charAt(0).toLowerCase() + label.slice(1)).join(', ');

async function recommend(wanted: Filters, uses: Use[], monthly: number | null): Promise<Reply> {
  let f = wanted;
  let { found, total } = await candidates(f);
  let dropped = '';
  // Загвар нь алга бол ижил төрлийг нь, тэр нь ч алга бол төсвөөс бусад шаардлагыг орхиж хайна.
  const same = found.length ? null : sameKind(f);
  const near = same ? [same.filters, { ...emptyFilters(), body: same.filters.body, priceMin: f.priceMin, priceMax: f.priceMax }] : [];
  for (const other of near) {
    if (found.length) break;
    const like = await candidates(other);
    if (!like.found.length) continue;
    ({ found, total } = like);
    f = other;
    dropped = `${same!.name} одоогоор алга. Ижил төрлийн машин (${summary([], f, false)}): ${total} байна.`;
  }
  if (!found.length) {
    const other = (await searchListings({ ...f, page: 1 }, 1)).relax[0];
    if (!other) return { text: `${summary(uses, f)}. Ийм машин одоогоор алга байна. [Хайлтаа хадгалбал](/mashin?${queryOf(f)}) шинэ зар гармагц мэдэгдэнэ.`, replies: ['Өөр машин хайх', 'Үнэ хамаагүй', 'Марк хамаагүй'] };
    f = other.filters;
    ({ found, total } = await candidates(f));
    dropped = `Яг хэлсэн шиг зар одоо алга. «${other.label}» гэдгийг хасахад ${total} машин олдлоо.`;
  }
  const picks = choose(found, f, uses, found.length === total);
  const intro = [
    dropped || `${summary(uses, f) || 'Бүх зар'}: ${total} машин байна.`,
    monthly ? `Сард ${formatPriceFull(monthly)} гэдгийг 15% урьдчилгаа, 48 сараар бодоход ${formatPrice(f.priceMax)} хүртэл үнэтэй машин таарна. Энэ бол баримжаа.` : '',
    uses.includes('reliable') ? 'Эвдрэлийн түүхийг зар дээр бичдэггүй тул гүйлт багатайг нь түрүүлж тавилаа. Засварчинд үзүүлээрэй.' : '',
    total > picks.length ? 'Эндээс эхлээд үзээрэй.' : '',
  ].filter(Boolean).join(' ');
  const replies = AFTER.filter((r) => !(r.startsWith('Лизинг') && f.leasing.length) && !(r.startsWith('Дугаар') && (f.plate.length || f.plateRegion.length)) && !(r.startsWith('Илүү') && f.sort === 'price_asc') && !(r.startsWith('Бага') && f.sort === 'mileage_asc'));
  return { text: intro, replies: replies.slice(0, 4), cars: [{ title: 'Танд таарах машин', query: queryOf(f), items: picks }] };
}

/** Зориулалт, үнийн харьцуулалт, гүйлт, оноор эрэмбэлж, нэг загвараас хоёроос илүүг авахгүй. */
function choose(found: Found[], f: Filters, uses: Use[], whole: boolean): { id: number; note: string }[] {
  const place = (of: (x: Found) => number | null, up: boolean) => {
    const all = found.map(of).filter((n): n is number => n !== null).sort((a, b) => (up ? a - b : b - a));
    return (x: Found) => { const v = of(x); return v === null || all.length < 2 ? 0 : 1 - all.indexOf(v) / (all.length - 1); };
  };
  const km = place((x) => x.l.mileage, true), year = place((x) => x.l.year, false), cheap = place((x) => x.l.price || null, true);
  const score = (x: Found) => {
    if (f.sort === 'price_asc') return 100 * cheap(x);
    if (f.sort === 'mileage_asc') return x.l.mileage === null ? -1 : 100 * km(x);
    if (f.sort === 'year_desc') return 100 * year(x) + km(x);
    return fits(x, uses).length * 2 + (x.card.rating === 'low' ? 2 : x.card.rating === 'fair' ? 1 : 0) + km(x) * (uses.includes('reliable') ? 4 : 1.5) + year(x) + (uses.includes('first') ? cheap(x) * 2 : 0);
  };
  const used = new Map<string, number>();
  const ranked = found.map((x) => ({ x, s: score(x) })).sort((a, b) => b.s - a.s).map(({ x }) => x);
  const varied = ranked.filter((x) => {
    const key = `${x.l.make}.${x.l.model}`;
    used.set(key, (used.get(key) ?? 0) + 1);
    return f.cars.length > 0 || f.sort !== 'recommended' || used.get(key)! <= 2;
  }).slice(0, 5);
  // Сонголт цөөн бол ижил загвараас нь нөхнө.
  const picks = varied.length >= 4 ? varied : [...varied, ...ranked.filter((x) => !varied.includes(x))].slice(0, 4);
  return picks.map((x) => ({ id: x.l.id, note: noteOf(x, whole ? found : [], uses) }));
}

function fits({ l }: Found, uses: Use[]): string[] {
  const out = new Set<string>();
  for (const u of uses) {
    const n = USE_NEEDS[u];
    if (l.fuel && n.fuel?.includes(l.fuel)) out.add(labelOf(FUELS, l.fuel).toLowerCase());
    if (l.drive && n.drive?.includes(l.drive)) out.add(shortOf(DRIVES, l.drive));
    if (l.body && n.body?.includes(l.body)) out.add(labelOf(BODIES, l.body).toLowerCase());
    if (n.seats && l.seats && l.seats >= n.seats) out.add(`${l.seats} суудалтай`);
    if (n.maxCc && l.engineCc && l.engineCc <= n.maxCc) out.add(`${(l.engineCc / 1000).toFixed(1)} л мотор`);
    for (const x of n.features ?? []) if ((l.features as string[]).includes(x)) out.add(labelOf(FEATURES, x).toLowerCase());
  }
  return [...out];
}

const upper = (s: string) => s && s[0].toUpperCase() + s.slice(1);

/** all: таарсан бүх зар. Дутуу ачаалсан бол хоосон ирнэ, тэгвэл «хамгийн хямд» гэх мэт үг бичихгүй. */
function noteOf(x: Found, all: Found[], uses: Use[]): string {
  const { l, card } = x;
  const least = (v: number | null, of: (y: Found) => number | null) => v !== null && all.length > 2 && all.every((y) => y === x || of(y) === null || of(y)! > v);
  const good: string[] = [];
  const fit = fits(x, uses).slice(0, 3).join(', ');
  if (fit) good.push(upper(fit));
  if (card.market && card.rating === 'low') good.push(`Ижил ${card.market.count} зарын дундаж үнээс ${formatPrice(card.market.median - l.price)} доогуур`);
  if (least(l.mileage, (y) => y.l.mileage)) good.push(`Энэ ${all.length} машинаас хамгийн бага гүйсэн`);
  else if (least(l.price, (y) => y.l.price)) good.push(`Энэ ${all.length} машинаас хамгийн хямд`);
  else if (least(-l.year, (y) => -y.l.year)) good.push(`Энэ ${all.length} машинаас он нь хамгийн дээгүүр`);
  if (good.length < 2 && card.market && card.rating !== 'low') good.push(`Ижил ${card.market.count} зарын дундаж ${formatPrice(card.market.median)}`);
  const bad = plateNotice(l) ? `Дугаар аваагүй, ${YEAR - l.year} настай. Дугаар авч болох эсэхийг лавлаарай`
    : card.rating === 'too_low' ? 'Ижил машинаас хэт хямд тул шалтгааныг нь асуугаарай'
    : l.mileage === null ? 'Гүйлтийг зар дээр бичээгүй' : l.mileage >= 200_000 ? `Их гүйсэн: ${formatKm(l.mileage)}` : '';
  return [...good.slice(0, 2), bad].filter(Boolean).map((s) => `${s}.`).join(' ');
}

async function compare(ids: number[]): Promise<Reply> {
  const found = await foundByIds([...new Set(ids)].slice(0, 5));
  if (found.length < 2) return { text: 'Эдгээр зарын зарим нь идэвхгүй болсон байна. Өөр машин сонгоод дахин асуугаарай.', replies: ['Өөр машин хайх'] };
  const name = (x: Found) => `${x.card.title} ${x.l.year}`;
  const min = (of: (x: Found) => number | null) => found.filter((x) => of(x) !== null).sort((a, b) => of(a)! - of(b)!)[0];
  const [cheap, low, young] = [min((x) => x.l.price || null), min((x) => x.l.mileage), min((x) => -x.l.year)];
  const lines = [
    cheap && `- Үнэ: ${name(cheap)} хамгийн хямд, ${formatPrice(cheap.l.price)}.`,
    low && `- Гүйлт: ${name(low)} хамгийн бага, ${formatKm(low.l.mileage!)}.`,
    young && `- Он: ${name(young)} хамгийн дээгүүр.`,
    ...found.filter((x) => plateNotice(x.l)).map((x) => `- Дугаар: ${name(x)} дугаар аваагүй, ${YEAR - x.l.year} настай. Дугаар авч болох эсэхийг лавлаарай.`),
  ].filter(Boolean);
  return { text: `${found.length} машиныг зар дээрх мэдээллээр нь харьцууллаа.\n${lines.join('\n')}\n\nБайдлыг нь зар харуулдаггүй тул ${found.length > 2 ? 'бүгдийг' : 'хоёуланг'} нь биечлэн үзэж, засварчинд шалгуулаарай.`, replies: ['Юу шалгаж авах вэ?', 'Өөр машин хайх'] };
}

/** «Prius 41, Aqua хоёрын аль нь дээр вэ». Загварын ердийн үзүүлэлт, сайтад яг одоо байгаа зараар нь зэрэгцүүлнэ. */
async function compareModels(wanted: Filters, uses: Use[]): Promise<Reply> {
  const cars = wanted.cars.slice(0, 3);
  const all = await Promise.all(cars.map(async (car) => {
    const f = { ...wanted, cars: [car] };
    const [make, model, series] = car.split('.');
    return { f, name: activeChips({ ...emptyFilters(), cars: [car] })[0].label, usual: typicalOf(make, model, series), ...(await candidates(f)) };
  }));
  const lines = all.map(({ name, usual: { body, cc, fuel, drive }, found, total }) => {
    const prices = found.map((x) => x.l.price).filter(Boolean);
    const about = [
      body && labelOf(BODIES, body).toLowerCase(), cc && `${(cc / 1000).toFixed(1)} л`, fuel && labelOf(FUELS, fuel).toLowerCase(), drive === 'awd' && '4WD',
    ].filter(Boolean).join(', ');
    const now = !total ? 'Одоогоор зар алга' : [`${total} зар`, prices.length && formatPriceRange(Math.min(...prices), Math.max(...prices))].filter(Boolean).join(', ');
    return `- ${name}${about && `: ${about}`}. ${now}.`;
  });
  // Зөвхөн үзүүлэлтээс нь шууд гарах ялгааг хэлнэ. Эвдрэл, чанарын тухай зар дээр байхгүй тул таахгүй.
  const only = (is: (x: (typeof all)[number]) => boolean) => { const one = all.filter(is); return one.length === 1 && all.length > 1 ? one[0].name : ''; };
  const sizes = all.map((x) => x.usual.cc ?? 0), least = Math.min(...sizes);
  const small = least && new Set(all.map((x) => x.usual.fuel)).size === 1 ? only((x) => x.usual.cc === least) : '';
  const roomy = only((x) => ['wagon', 'suv', 'minivan'].includes(x.usual.body ?? ''));
  const awd = only((x) => x.usual.drive === 'awd');
  const differ = [
    small && `${small} мотор багатай тул хотод хэмнэлттэй.`, roomy && `${roomy} гэр бүл, ачаанд зайтай.`, awd && `${awd} ихэвчлэн 4WD тул хөдөө, цастай замд дөхөм.`,
  ].filter(Boolean).join(' ');
  const rest = activeChips({ ...wanted, cars: [] }).map((c) => c.label).join(', ');
  const items = all.flatMap((x) => choose(x.found, x.f, uses, x.found.length === x.total).slice(0, all.length > 2 ? 1 : 2));
  return {
    text: [
      `${rest ? `${rest}. ` : ''}Загварын ердийн үзүүлэлт, сайтад байгаа зараар нь харьцууллаа.\n${lines.join('\n')}`,
      [differ, uses.length ? '' : QUESTIONS.use.text].filter(Boolean).join(' '),
    ].filter(Boolean).join('\n\n'),
    ...(uses.length ? { replies: AFTER.slice(0, 4) } : { replies: QUESTIONS.use.replies, ask: 'use' as const }),
    ...(items.length ? { cars: [{ title: 'Эдгээр загварын зар', query: queryOf({ ...wanted, cars }), items }] } : {}),
  };
}

/** Нэг зарын тухай асуулт. Хариулт бүр тухайн зарын талбараас. */
async function aboutCar(id: number, message: string): Promise<Reply | null> {
  const d = await getDetail(id);
  if (!d || d.listing.status !== 'active') return { text: 'Энэ зар идэвхгүй болсон байна. Төстэй машин хайж өгөх үү?', replies: ['Өөр машин хайх'] };
  const { listing: l, card } = d;
  const t = message.toLowerCase();
  const all = ['Үнэ нь боломжийн юу?', 'Юуг нь шалгах вэ?', 'Сард хэд төлөх вэ?', 'Дугаартай юу?', 'Ижил машин байна уу?'];
  const reply = (text: string, skip: number): Reply => ({ text, replies: all.filter((_, i) => i !== skip).slice(0, 4) });
  const m = card.market;
  if (/ижил|төстэй|өөр|ijil|tustei/.test(t)) {
    const same = await similarCars(l, 5);
    if (!same.length) return reply('Одоогоор төстэй зар алга.', 4);
    const items = same.map((c) => ({ id: c.id, note: [c.price && l.price && c.price !== l.price && `Энэ машинаас ${formatPrice(Math.abs(c.price - l.price))} ${c.price < l.price ? 'хямд' : 'үнэтэй'}`, c.mileage !== null && l.mileage !== null && c.mileage !== l.mileage && `${formatKm(Math.abs(c.mileage - l.mileage))} ${c.mileage < l.mileage ? 'бага' : 'илүү'} гүйсэн`].filter(Boolean).join(', ') }));
    return { ...reply(`${card.title} ${l.year} машинтай төстэй зарууд.`, 4), cars: [{ title: 'Төстэй машин', items, query: queryOf({ ...understandSearch('').filters, cars: [`${l.make}.${l.model}`] }) }] };
  }
  if (/лизинг|зээл|сард|урьдчилгаа|lizing|zeel|sard/.test(t)) {
    return reply(card.monthly ? `Зарагчийн лизингээр ${card.monthly.downPercent}% урьдчилгаа, ${card.monthly.months} сараар сард ойролцоогоор ${formatPriceFull(Math.round(card.monthly.amount / 1000) * 1000)} төлнө. Урьдчилгаа, хугацаагаа зарын хуудас дээр сольж үзээрэй. Эцсийн нөхцөлийг зарагч хэлнэ.` : 'Лизингтэй эсэхийг зар дээр бичээгүй. Зарагчаас асуугаарай. Зарын хуудас дээр сарын төлбөрийг баримжаалж тооцож болно.', 2);
  }
  if (/дугаар|dugaar/.test(t)) return reply(plateNotice(l) ?? (l.plate ? `Зар дээр «${[shortOf(PLATE_STATUSES, l.plate), shortOf(PLATE_REGIONS, l.plateRegion)].filter(Boolean).join(', ')}» гэж бичсэн.` : 'Дугаартай эсэхийг зар дээр бичээгүй. Зарагчаас асуугаарай.'), 3);
  if (/бартер|солил|barter/.test(t)) return reply(l.barter ? 'Зар дээр бартер авна гэж бичсэн. Юугаар солихыг зарагчтай ярилцаарай.' : 'Бартер авах эсэхийг зар дээр бичээгүй. Зарагчаас асуугаарай.', 9);
  if (/шалга|анхаар|асуу|shalga/.test(t)) {
    const own = [
      ['hybrid', 'plugin'].includes(l.fuel ?? '') && 'Хайбрид батарейны байдлыг оношилгоогоор үзүүл',
      l.mileage === null ? 'Гүйлтийг зар дээр бичээгүй, самбараас нь хар' : l.mileage > 150_000 && `${formatKm(l.mileage)} гүйсэн тул явах эд анги, хурдны хайрцгийг сайн үзүүл`,
      plateNotice(l) && 'Дугаар аваагүй, дугаар авч болох эсэхийг урьдчилж лавла',
      !l.steering && 'Хүрдийн талыг зар дээр бичээгүй',
      'Арлын дугаар, эзний нэрийг гэрчилгээтэй нь тулга', 'Торгууль, татвар, барьцаа байгаа эсэхийг асуу',
    ].filter(Boolean);
    return reply(`Энэ машины хувьд:\n${own.map((s) => `- ${s}`).join('\n')}\n\nБиечлэн үзэхээсээ өмнө урьдчилгаа бүү шилжүүлээрэй. [Бүтэн заавар](/tuslamj#ayulgui)`, 1);
  }
  if (/үнэ|хямд|боломж|дундаж|une|hyamd/.test(t)) {
    if (!l.price) return reply('Зар дээр үнээ бичээгүй. Зарагчаас асуугаарай.', 0);
    if (!m) return reply(`Зарын үнэ ${formatPrice(l.price)}. Харьцуулах хангалттай ижил зар алга тул өндөр, намыг нь хэлж чадахгүй.`, 0);
    const diff = l.price - m.median;
    const where = Math.abs(diff) < m.median * 0.02 ? 'дундажтай ойролцоо' : `дунджаас ${formatPrice(Math.abs(diff))} ${diff < 0 ? 'доогуур' : 'дээгүүр'}`;
    return reply(`Зарын үнэ ${formatPrice(l.price)}. Ойролцоо он, гүйлттэй ${m.count} зарын дундаж ${formatPrice(m.median)}, тэгэхээр ${where}. ${m.sellers === 1 ? 'Эдгээр нь нэг худалдаачны зарууд. ' : ''}Зарын үнэ зарагдсан үнэ биш, байдлаас нь хамаарна.`, 0);
  }
  if (/хаана|хаяг|утас|холбогд|үзэж|үзэх|haana|utas/.test(t)) return reply(`${card.place || 'Байршлыг зар дээр бичээгүй'}. Зарын хуудас дээрх «Утас харах» товчоор зарагчтай холбогдоорой.`, 9);
  if (/гүйлт|км|явсан|guilt/.test(t)) return reply(l.mileage === null ? 'Гүйлтийг зар дээр бичээгүй. Зарагчаас асуугаарай.' : `Зар дээр ${formatKm(l.mileage)} явсан гэж бичсэн. Самбарын заалт, үйлчилгээний түүхийг нь үзэж тулгаарай.`, 9);
  if (/хүрд|руль|hurd/.test(t)) return reply(l.steering ? `${labelOf(STEERINGS, l.steering)} хүрдтэй.` : 'Хүрдийн талыг зар дээр бичээгүй.', 9);
  if (topicOf(message)) return null;
  return reply(`${card.title} ${card.years}, ${[formatPrice(l.price), l.mileage !== null && formatKm(l.mileage), card.engine, card.fuel.toLowerCase(), card.steering && `${card.steering.toLowerCase()} хүрд`].filter(Boolean).join(', ')}. Энэ машины юуг мэдэхийг хүсэж байна вэ?`, 9);
}
