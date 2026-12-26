import Anthropic from '@anthropic-ai/sdk';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, db, useMemoryDb } from '@/db';
import { aiThreads, listings, usageLimits } from '@/db/schema';
import { gather, hidePrivate, topicOf } from '@/domain/advisor';
import { emptyFilters } from '@/domain/filters';
import type { ListingInput } from '@/domain/listing-input';
import type { AdvisorEvent } from '@/lib/advisor';
import { answer, prepare, readThread } from '@/server/ai';
import { adviseByClaude } from '@/server/ai/claude';
import { candidates, foundByIds } from '@/server/ai/shared';
import { hit } from '@/server/limits';
import { createListing, publishListing } from '@/server/listings/service';
import { car, makePhotos, makeUser } from './helpers';

const ids: Record<string, number> = {};
let n = 0;

beforeAll(async () => {
  await useMemoryDb();
  const add = async (name: string, values: Partial<ListingInput>) => {
    const u = await makeUser();
    const l = await createListing({ userId: u.id }, car({ photos: await makePhotos(u.id), phone: `9911224${Object.keys(ids).length}`, ...values }));
    expect((await publishListing(u, l.id, { consent: true })).status).toBe('active');
    ids[name] = l.id;
  };
  await add('prius', { model: 'Prius 41', year: 2013, price: 23_800_000, mileage: 150_000, leasing: ['bank'], plate: 'with_plate' });
  await add('aqua', { model: 'Aqua', year: 2014, price: 17_800_000, mileage: 90_000, body: 'hatchback', engineCc: 1500 });
  await add('vitz', { model: 'Vitz', year: 2012, price: 12_500_000, mileage: 120_000, body: 'hatchback', fuel: 'petrol', engineCc: 1300 });
  await add('alphard', { model: 'Alphard', year: 2012, price: 29_000_000, mileage: 210_000, body: 'minivan', fuel: 'petrol', engineCc: 2400, seats: 8 });
  await add('rx', { brand: 'Lexus', model: 'RX 450h', year: 2016, price: 48_000_000, mileage: 80_000, body: 'suv', drive: 'awd', engineCc: 3500, steering: 'left' });
});
afterAll(closeDb);

async function say(message: string, o: { thread?: string; listing?: number; userId?: string | null; who?: string; network?: string } = {}) {
  const turn = await prepare({ message, userId: null, who: `w${++n}`, network: 'ger', ...o });
  const events: AdvisorEvent[] = [];
  await answer(turn, (e) => events.push(e));
  const text = events.flatMap((e) => (e.type === 'text' ? [e.text] : [])).join('');
  const blocks = events.flatMap((e) => (e.type === 'cars' ? [e.block] : []));
  const replies = events.flatMap((e) => (e.type === 'replies' ? e.items : []));
  return { thread: turn.thread.id, text, blocks, replies, found: blocks.flatMap((b) => b.items.map((i) => i.card.id)) };
}

describe('дүрмийн зөвлөх', () => {
  it('төсөв, хэрэгцээг нэг нэгээр нь асуугаад зөвхөн тохирохыг санал болгоно', async () => {
    const a = await say('Сайн уу');
    expect(a.text).toContain('Төсөв');
    expect(a.blocks).toHaveLength(0);
    const b = await say('30 сая хүртэл', { thread: a.thread });
    expect(b.text).toContain('юунд унах');
    const c = await say('Гэр бүлээрээ', { thread: a.thread });
    expect(c.found).toHaveLength(4);
    expect(c.found[0]).toBe(ids.alphard);
    expect(c.found).not.toContain(ids.rx);
    expect(c.blocks[0].items[0].note).toMatch(/8 суудалтай.*Дугаар аваагүй/);
    expect(c.blocks[0].href).toContain('price_max=30000000');
    const d = await say('Илүү хямд нь', { thread: a.thread });
    expect(d.found[0]).toBe(ids.vitz);
    expect(d.replies).not.toContain('Илүү хямд нь');
  });
  it('латин, зориулалтаас шууд санал болгож, шалтгааныг өгөгдлөөс хэлнэ', async () => {
    const r = await say('benzin baga iddeg hot dotor unah mashin 25 say hurtel');
    expect(r.found[0]).toBe(ids.aqua);
    expect(r.blocks[0].items[0].note).toContain('Хайбрид');
    expect(r.text).toMatch(/\d+ машин байна/);
  });
  it('загвар нэрлэвэл асуулгүй хайна, дараагийн нөхцөл нэмэгдэнэ', async () => {
    const a = await say('Prius 41 эсвэл Aqua');
    expect(new Set(a.found)).toEqual(new Set([ids.prius, ids.aqua]));
    const b = await say('Лизингтэй нь', { thread: a.thread });
    expect(b.found).toEqual([ids.prius]);
  });
  it('сарын төлбөрөө хэлсэн бол ойлгосноо хэлээд, юунд унахыг асууна', async () => {
    const r = await say('Сард 800 мянга төлж чадна');
    expect(r.text).toMatch(/^Сард 800,000 ₮ хүртэл\. Ойлголоо\. .*юунд унах/);
  });
  it('сарын төлбөрийг үнэ болгож, тооцоогоо хэлнэ', async () => {
    const r = await say('сард 700 мянга төлж чадна, хот дотор унана');
    expect(r.text).toContain('48 сар');
    expect(r.found).not.toContain(ids.rx);
  });
  it('олдохгүй бол хоосон үлдээхгүй, юуг хассанаа хэлнэ', async () => {
    const r = await say('Lexus RX 20 сая хүртэл, гэр бүлээрээ');
    expect(r.text).toMatch(/хасахад \d+ машин олдлоо/);
    expect(r.found.length).toBeGreaterThan(0);
  });
  it('хүний сонголтыг «хамаагүй» гэж цуцалж болно', () => {
    const w = gather(['зүүн хүрдтэй Prius 20 сая хүртэл', 'хүрд хамаагүй', '25 сая хүртэл']);
    expect(w.filters).toMatchObject({ steering: [], priceMax: 25_000_000, cars: ['toyota.prius'] });
  });
  it('нэг зарын тухай зөвхөн зарын мэдээллээр хариулна', async () => {
    expect((await say('Дугаартай юу?', { listing: ids.prius })).text).toMatch(/«Дугаартай/);
    expect((await say('Хүрд нь аль талдаа вэ?', { listing: ids.rx })).text).toMatch(/зөв/i);
    expect((await say('Үнэ нь боломжийн юу?', { listing: ids.prius })).text).toContain('Харьцуулах хангалттай ижил зар алга');
    expect((await say('Юуг нь шалгах вэ?', { listing: ids.alphard })).text).toContain('210,000 км');
  });
  it('загвар алга бол ижил төрлийнхийг нь, юуг нь орхисноо хэлж санал болгоно', async () => {
    const a = await say('Harrier 50 сая хүртэл');
    expect(a.text).toContain('Toyota Harrier одоогоор алга. Ижил төрлийн машин (жийп, 50 сая ₮ хүртэл): 1 байна.');
    expect(a.found).toEqual([ids.rx]);
    const b = await say('Harrier 2010');
    expect(b.text).toContain('(жийп): 1 байна.');
    expect(b.found).toEqual([ids.rx]);
  });
  it('хоёр загварын ялгааг мэдэгдэж байгаа үзүүлэлтээр нь л хэлнэ', async () => {
    const a = await say('Prius 41 эсвэл Vitz аль нь дээр вэ?');
    expect(a.text).toMatch(/Toyota Prius 41.*1 зар, 23\.8 сая ₮/);
    expect(a.text).toMatch(/Toyota Vitz.*1 зар, 12\.5 сая ₮/);
    expect(new Set(a.found)).toEqual(new Set([ids.prius, ids.vitz]));
    expect(a.replies).toContain('Гэр бүлээрээ');
    const b = await say('harrier rav4 2iin yalgaa');
    expect(b.text.match(/Одоогоор зар алга/g)).toHaveLength(2);
    expect(b.blocks).toHaveLength(0);
    // «аль нь ч болно» бол харьцуулах гэсэн үг биш.
    expect((await say('Prius 41, Aqua аль нь ч болно')).text).toContain('машин байна');
  });
  it('машинуудыг харьцуулна', async () => {
    const r = await say(`Дараах заруудыг харьцуулаад өг: №${ids.prius}, №${ids.aqua}`);
    expect(r.text).toMatch(/Aqua 2014 хамгийн хямд/);
  });
  it('VIP зар эрэмбэд нөлөөлөхгүй', async () => {
    const before = await say('Гэр бүлээрээ, 30 сая хүртэл');
    await db.update(listings).set({ vipUntil: new Date(Date.now() + 86_400_000) }).where(eq(listings.id, ids.vitz));
    expect((await say('Гэр бүлээрээ, 30 сая хүртэл')).found).toEqual(before.found);
    await db.update(listings).set({ vipUntil: null }).where(eq(listings.id, ids.vitz));
  });
  it('ерөнхий асуулт', () => {
    expect(topicOf('Авахдаа юу шалгах вэ?')).toBe('check');
    expect(topicOf('Юу шалгаж авах вэ?')).toBe('check');
    expect(topicOf('машинаа яаж зарах вэ')).toBe('sell');
    expect(topicOf('10 жилээс дээш машинд дугаар өгөх үү')).toBe('plate');
    expect(topicOf('Prius 41')).toBeNull();
  });
});

describe('олон зартай үед', () => {
  it('ачаалсан тооноос хамаарахгүй бүтэн тоо, хамгийн хямдыг нь өгнө', async () => {
    const { found, total } = await candidates({ ...emptyFilters(), sort: 'price_asc' }, 2);
    expect(found.map((x) => x.l.id)).toEqual([ids.vitz, ids.aqua]);
    expect(total).toBe(5);
  });
  it('дугаараар нь асуусан дарааллаар өгч, идэвхгүйг алгасна', async () => {
    expect((await foundByIds([ids.rx, 999_999, ids.prius])).map((x) => x.l.id)).toEqual([ids.rx, ids.prius]);
  });
});

describe('яриа, хязгаар, нууцлал', () => {
  it('утас, имэйл, регистрийг хадгалахгүй, үнийг утас гэж андуурахгүй', () => {
    expect(hidePrivate('99112233 руу залга, a.b@mail.mn, УБ90010112')).toBe('[утас] руу залга, [имэйл], [регистр]');
    expect(hidePrivate('үнэ 85000000, 9911-2233')).toBe('үнэ 85000000, [утас]');
  });
  it('өөр хүний яриаг уншихгүй, үргэлжлүүлэхгүй', async () => {
    const [a, b] = [await makeUser(), await makeUser()];
    const { thread } = await say('30 сая хүртэл', { userId: a.id });
    expect(await readThread(thread, a.id)).toHaveLength(2);
    expect(await readThread(thread, b.id)).toHaveLength(0);
    expect(await readThread(thread, null)).toHaveLength(0);
    // Гаднаас ирсэн дугаарт Postgres уншдаггүй тэмдэгт байж болно.
    expect(await readThread('\0', null)).toHaveLength(0);
    expect((await say('Сайн уу', { thread, userId: b.id })).thread).not.toBe(thread);
  });
  it('нэг хүн 10 минутад 20 асуулт асууна, нэг сүлжээний бусад хүн үүнээс болж хаагдахгүй', async () => {
    const ask = (who: string, network = 'mobicom') => prepare({ message: 'x', userId: null, who, network });
    for (let i = 0; i < 20; i++) await ask('busy');
    await expect(ask('busy')).rejects.toMatchObject({ status: 429 });
    await expect(ask('other')).resolves.toMatchObject({ isNew: true });
    // Browser-ээ солиод байгаа робот.
    await db.insert(usageLimits).values({ key: 'ai:net:robot', count: 600, resetAt: new Date(Date.now() + 60_000) });
    await expect(ask('shine', 'robot')).rejects.toMatchObject({ status: 429 });
  });
  it('нэг сүлжээ сайтын өдрийн эрхийг ганцаараа дуусгахгүй: хэтэрвэл дүрмээр хариулна', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'turshilt');
    vi.stubEnv('AI_DAILY_LIMIT', '4');
    await hit('ai:net-day:unitel', 1, 60);
    expect((await say('Сайн уу', { network: 'unitel' })).text).toContain('Төсөв');
    vi.unstubAllEnvs();
    expect(await db.select().from(usageLimits).where(eq(usageLimits.key, 'ai:site'))).toEqual([]);
  });
  it('зогссон зарын картыг дараа нь нээхэд идэвхгүй гэж харуулна', async () => {
    const { thread } = await say('Lexus RX');
    await db.update(listings).set({ status: 'sold' }).where(eq(listings.id, ids.rx));
    expect((await readThread(thread, null))[1].cars[0]?.items[0].card.status ?? 'sold').toBe('sold');
    await db.update(listings).set({ status: 'active' }).where(eq(listings.id, ids.rx));
    expect((await db.select().from(aiThreads).where(eq(aiThreads.id, thread)))[0].turns).toBe(1);
  });
});

type Block = { text: string } | { name: string; input: unknown };
/** Сүлжээгүй хуурамч Claude: бэлдсэн хариунуудыг дарааллаар нь буцааж, хүсэлтийг тэмдэглэнэ. */
function fakeClaude(turns: { blocks: Block[]; stop?: string }[]) {
  const sent: { messages: unknown[]; system: unknown; tools: { name: string }[] }[] = [];
  const client = new Anthropic({
    apiKey: 'test', maxRetries: 0,
    fetch: async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)));
      const { blocks, stop } = turns[sent.length - 1];
      const usage = { input_tokens: 1, output_tokens: 1 };
      const events: { type: string }[] = [{ type: 'message_start', message: { id: `msg_${sent.length}`, type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage } } as { type: string }];
      blocks.forEach((b, index) => events.push(...([
        { type: 'content_block_start', index, content_block: 'text' in b ? { type: 'text', text: '' } : { type: 'tool_use', id: `toolu_${sent.length}_${index}`, name: b.name, input: {} } },
        { type: 'content_block_delta', index, delta: 'text' in b ? { type: 'text_delta', text: b.text } : { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } },
        { type: 'content_block_stop', index },
      ] as unknown as { type: string }[])));
      events.push({ type: 'message_delta', delta: { stop_reason: stop ?? (blocks.some((b) => 'name' in b) ? 'tool_use' : 'end_turn'), stop_sequence: null }, usage } as { type: string }, { type: 'message_stop' });
      return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
    },
  });
  return { client, sent };
}

describe('Claude зөвлөх', () => {
  it('хэрэгслээр хайж, байхгүй дугаарыг алгасаж, яриаг хэвээр нь үргэлжлүүлнэ', async () => {
    const { client, sent } = fakeClaude([
      { blocks: [{ text: 'Хайж үзье.' }, { name: 'search_cars', input: { cars: ['Toyota Prius 41', 'Бурхан 9'], price_max: 30_000_000 } }] },
      { blocks: [{ name: 'show_cars', input: { title: 'Танд', items: [{ id: ids.prius, note: 'Дугаартай' }, { id: 999_999, note: 'Зохиомол' }] } }, { name: 'suggest_replies', input: { replies: ['Өөр байна уу?'] } }] },
      { blocks: [{ text: 'Энэ машин таарч байна.' }] },
      { blocks: [{ text: 'Зүгээр.' }] },
    ]);
    const events: AdvisorEvent[] = [];
    const out = await adviseByClaude({ message: 'Prius 41 хайж байна', before: [], listingId: null }, (e) => events.push(e), undefined, client);
    const result = JSON.stringify(sent[1].messages);
    expect(result).toContain(`№${ids.prius}`);
    expect(result).toContain('Бурхан 9');
    expect(result).not.toContain('99112240');
    expect(JSON.stringify(sent[2].messages)).toContain('№999999');
    expect(events.flatMap((e) => (e.type === 'cars' ? e.block.items.map((i) => i.card.id) : []))).toEqual([ids.prius]);
    expect(out.reply).toMatchObject({ text: 'Хайж үзье.\n\nЭнэ машин таарч байна.', replies: ['Өөр байна уу?'], cars: [{ items: [{ id: ids.prius }] }] });
    expect(out.reply.cars![0].query).toContain('price_max=30000000');
    const again = await adviseByClaude({ message: 'Баярлалаа', before: out.messages, listingId: null }, () => {}, undefined, client);
    expect(sent[3].messages.slice(0, out.messages.length)).toEqual(JSON.parse(JSON.stringify(out.messages)));
    expect(sent[3].system).toEqual(sent[0].system);
    expect(again.messages.at(-1)).toMatchObject({ role: 'assistant' });
  });
  it('зарагчийн бичвэр дэх утас Anthropic руу явахгүй', async () => {
    const before = (await db.select().from(listings).where(eq(listings.id, ids.vitz)))[0];
    await db.update(listings).set({ trim: 'F (9911) 2240', description: 'Утас: 9911 - 2240. bat@mail.mn Үнэ 12 500 000' }).where(eq(listings.id, ids.vitz));
    const { client, sent } = fakeClaude([
      { blocks: [{ name: 'search_cars', input: { cars: ['Toyota Vitz'] } }, { name: 'get_car', input: { id: ids.vitz } }] }, { blocks: [{ text: 'За.' }] },
    ]);
    await adviseByClaude({ message: 'Vitz', before: [], listingId: ids.vitz }, () => {}, undefined, client);
    const all = JSON.stringify(sent);
    expect(all).toContain('12 500 000');
    expect(all).not.toMatch(/2240|bat@mail/);
    await db.update(listings).set({ trim: before.trim, description: before.description }).where(eq(listings.id, ids.vitz));
  });
  it('татгалзсан хариуг хадгалахгүй', async () => {
    const { client } = fakeClaude([{ blocks: [{ text: '' }], stop: 'refusal' }]);
    await expect(adviseByClaude({ message: 'x', before: [], listingId: null }, () => {}, undefined, client)).rejects.toThrow();
  });
});
