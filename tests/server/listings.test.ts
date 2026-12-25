import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, db, useMemoryDb } from '@/db';
import { listings, messengerThreads, notifications, priceHistory, savedSearches, uploads, type User } from '@/db/schema';
import { emptyFilters } from '@/domain/filters';
import { understandSearch } from '@/domain/understand';
import { sendAlerts } from '@/server/alerts';
import { carFacets, cardsByIds, countListings, searchListings } from '@/server/listings/search';
import { isVip, vipNote } from '@/server/listings/card';
import { getDealer, getDetail, similarCars } from '@/server/listings/detail';
import {
  createListing, deleteDraft, expireListings, forgetOwner, getListing, moderate, publishListing, setListingState, updateListing,
} from '@/server/listings/service';
import { cleanUploads } from '@/server/photos';
import { car, makePhotos, makeUser } from './helpers';

const DAY = 86_400_000;
const LINK = { description: 'Дэлгэрэнгүйг www.zaluu-luivar.com' };
let seller: User;
let other: User;
let admin: User;

beforeAll(useMemoryDb);
afterAll(closeDb);
beforeEach(async () => {
  await db.delete(listings);
  await db.delete(savedSearches);
  seller = await makeUser();
  other = await makeUser();
  admin = await makeUser({ role: 'admin' });
});

async function live(u: User, values: Parameters<typeof car>[0] = {}) {
  const l = await createListing({ userId: u.id }, car({ photos: await makePhotos(u.id), ...values }));
  return publishListing(u, l.id, { consent: true });
}

describe('нийтлэх', () => {
  it('бүрэн зар шууд нийтлэгдэж, хайлтад гарна', async () => {
    const l = await live(seller);
    expect(l).toMatchObject({ status: 'active', make: 'toyota', model: 'prius', series: '41', flags: [] });
    expect(l.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 59 * 86_400_000);
    expect((await searchListings({ ...emptyFilters(), cars: ['toyota.prius.41'] })).total).toBe(1);
  });

  it('зураг, зөвшөөрөлгүй бол юу дутууг хэлнэ', async () => {
    const bare = await createListing({ userId: seller.id }, car());
    await expect(publishListing(seller, bare.id)).rejects.toMatchObject({ status: 422, fields: { photos: expect.any(String) } });
    const l = await createListing({ userId: seller.id }, car({ photos: await makePhotos(seller.id) }));
    await expect(publishListing(seller, l.id)).rejects.toMatchObject({ fields: { consent: expect.any(String) } });
  });

  it('өөр хүний зураг, зарыг ашиглаж болохгүй', async () => {
    const photos = await makePhotos(other.id);
    await expect(createListing({ userId: seller.id }, car({ photos }))).rejects.toMatchObject({ status: 400 });
    const l = await live(seller);
    await expect(updateListing(other, l.id, { price: 1_000_000 })).rejects.toMatchObject({ status: 403 });
    await expect(setListingState(other, l.id, 'sold')).rejects.toMatchObject({ status: 403 });
  });

  it('нэг машиныг хоёр удаа зарлуулахгүй', async () => {
    await live(seller);
    await expect(live(seller, { mileage: 181_000 })).rejects.toMatchObject({ status: 409 });
    await expect(live(seller, { year: 2014 })).resolves.toMatchObject({ status: 'active' });
  });

  it('сэжигтэй зарыг хүн шалгана', async () => {
    const link = await live(seller, { description: 'Дэлгэрэнгүйг www.zaluu-luivar.com' });
    expect(link).toMatchObject({ status: 'pending', flags: ['suspicious_text'] });
    const copied = await makePhotos(seller.id, 3, '00ff00ff00ff00ff');
    await db.update(listings).set({ status: 'archived' }).where(eq(listings.id, link.id));
    await live(seller, { photos: copied });
    const thief = await live(other, { photos: await makePhotos(other.id, 3, '00ff00ff00ff00fe'), phone: '88112233' });
    expect(thief.flags).toContain('copied_photo');
    expect(await countListings({})).toBe(1);
    await moderate(admin, thief.id, { approve: false, reason: 'Өөр хүний зураг' });
    expect(await getListing(thief.id)).toMatchObject({ status: 'rejected', rejectReason: 'Өөр хүний зураг' });
    await expect(moderate(seller, thief.id, { approve: true })).rejects.toMatchObject({ status: 403 });
  });

  it('шалгаж буй зар «зарагдсан» болж хяналтыг тойрохгүй', async () => {
    const l = await live(seller, { description: 'Дэлгэрэнгүйг www.zaluu-luivar.com' });
    expect(l.status).toBe('pending');
    await expect(setListingState(seller, l.id, 'sold')).rejects.toMatchObject({ status: 409 });
    await setListingState(seller, l.id, 'archive');
    await expect(setListingState(seller, l.id, 'sold')).rejects.toMatchObject({ status: 409 });
    expect(await setListingState(seller, l.id, 'renew')).toMatchObject({ status: 'pending' });
    const good = await live(seller, { year: 2014 });
    expect(await setListingState(seller, good.id, 'sold')).toMatchObject({ status: 'sold' });
    // Давтан дуудахад зарагдсан цаг нь хэвээр. Зарагдсан зарыг дахин нийтлэлгүй засахгүй.
    expect(await setListingState(seller, good.id, 'sold')).toMatchObject({ status: 'sold' });
    await expect(updateListing(seller, good.id, { description: 'Өөр зүйл' })).rejects.toMatchObject({ status: 409 });
  });

  it('татгалзсан зарыг эзэн нь дахин нийтлэхэд хүн заавал шалгана', async () => {
    const l = await live(seller);
    await moderate(admin, l.id, { approve: false, reason: 'Зураг нь өөр машиных' });
    expect(await publishListing(seller, l.id)).toMatchObject({ status: 'pending', flags: ['rejected'], rejectReason: 'Зураг нь өөр машиных' });
    // Буулгаад сэргээх, засах аль нь ч тэмдгийг арилгахгүй.
    await setListingState(seller, l.id, 'archive');
    expect(await setListingState(seller, l.id, 'renew')).toMatchObject({ status: 'pending', flags: ['rejected'] });
    expect(await updateListing(seller, l.id, { description: 'www.zaluu-luivar.com' })).toMatchObject({ status: 'pending', flags: ['suspicious_text', 'rejected'] });
    expect(await updateListing(seller, l.id, { description: '' })).toMatchObject({ status: 'pending', flags: ['rejected'] });
    expect(await moderate(admin, l.id, { approve: true })).toMatchObject({ status: 'active', rejectReason: null });
    await setListingState(seller, l.id, 'archive');
    expect(await setListingState(seller, l.id, 'renew')).toMatchObject({ status: 'active', flags: [] });
  });

  it('хугацаа дууссан зарыг сэжигтэйгээр засвал нийтэд үлдэхгүй', async () => {
    const l = await live(seller);
    await db.update(listings).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(listings.id, l.id));
    await expireListings();
    expect(await updateListing(seller, l.id, { price: 22_000_000 })).toMatchObject({ status: 'expired' });
    expect(await updateListing(seller, l.id, { description: 'www.zaluu-luivar.com' })).toMatchObject({ status: 'pending' });
    expect(await updateListing(seller, l.id, { description: 'Цэвэрхэн' })).toMatchObject({ status: 'expired' });
  });

  it('шалтгааныг нь засмагц хүн хүлээлгүй нийтлэгдэнэ', async () => {
    const l = await live(seller, { description: 'Дэлгэрэнгүйг www.zaluu-luivar.com' });
    expect(l.status).toBe('pending');
    expect(await updateListing(seller, l.id, { description: 'Нэг гараас унасан' })).toMatchObject({ status: 'active', flags: [] });
    expect(await countListings({})).toBe(1);
  });

  it('хүн зөвшөөрсний дараа тэр хэсгийг нь солиод тойрохгүй', async () => {
    const l = await live(seller, { description: 'Зураг www.manai-garaj.com дээр бий' });
    expect(await moderate(admin, l.id, { approve: true })).toMatchObject({ status: 'active', flags: ['suspicious_text'] });
    // Үнэ, гүйлтээ засахад дахин хүлээлгэхгүй. Холбоосоо өөрчилбөл дахин хянана.
    expect(await updateListing(seller, l.id, { price: 21_000_000 })).toMatchObject({ status: 'active' });
    expect(await updateListing(seller, l.id, { description: 'www.zaluu-luivar.com' })).toMatchObject({ status: 'pending' });
    const clean = await live(seller, { year: 2014 });
    expect(await updateListing(seller, clean.id, { contactName: 't.me/luivar' })).toMatchObject({ status: 'pending' });
  });
});

describe('үнэ', () => {
  it('жинхэнэ хямдралыг л харуулна', async () => {
    const l = await live(seller, { price: 25_000_000 });
    expect((await updateListing(seller, l.id, { price: 24_000_000 })).oldPrice).toBe(25_000_000);
    // Өсгөөд буулгавал "хямдрал" болохгүй.
    expect((await updateListing(seller, l.id, { price: 30_000_000 })).oldPrice).toBeNull();
    expect((await updateListing(seller, l.id, { price: 25_000_000 })).oldPrice).toBeNull();
  });

  it('үнэ тохирно гэсэн зар үнийн шүүлтүүрт гарахгүй', async () => {
    await live(seller, { price: 0 });
    expect(await countListings({ priceMax: 30_000_000 })).toBe(0);
    expect(await countListings({})).toBe(1);
  });
});

describe('хайлт', () => {
  beforeEach(async () => {
    await live(seller);
    await live(seller, { model: 'Prius 30', year: 2010, price: 18_500_000, color: 'white', body: 'sedan', plate: 'with_plate' });
    await live(seller, { brand: 'Lexus', model: 'RX450h', year: 2015, price: 62_000_000, body: 'suv', drive: 'awd', color: 'pearl', district: 'hud' });
    await live(other, { brand: 'Nissan', model: 'X-Trail', year: 2008, price: 14_000_000, body: 'suv', drive: 'awd', fuel: 'petrol', color: 'silver', phone: '88998899', aimag: 'darkhan', district: null });
  });
  const titles = async (text: string) => {
    const w = understandSearch(text);
    const r = await searchListings({ ...emptyFilters(), ...w.filters });
    return [...r.vip, ...r.cards].map((c) => c.title).sort();
  };

  it('ярианы хэллэгээр хайна', async () => {
    expect(await titles('приус')).toEqual(['Toyota Prius 30', 'Toyota Prius 41']);
    expect(await titles('20 саяас доош')).toEqual(['Nissan X-Trail', 'Toyota Prius 30']);
    expect(await titles('цагаан')).toEqual(['Lexus RX 450h', 'Toyota Prius 30']);
    expect(await titles('4wd jeep 50 say hurtel')).toEqual(['Nissan X-Trail']);
  });

  it('юм олдохгүй бол аль нөхцөлийг хасахыг хэлнэ', async () => {
    const r = await searchListings({ ...emptyFilters(), cars: ['toyota.prius.41'], color: ['red'] });
    expect(r.total).toBe(0);
    expect(r.relax.map((x) => x.count)).toEqual([1]);
    expect(r.relax[0].filters.cars).toEqual(['toyota.prius.41']);
  });

  it('марк, загвар, цувралыг тоотой нь гаргана', async () => {
    const [toyota] = await carFacets();
    expect(toyota).toMatchObject({ key: 'toyota', count: 2 });
    expect(toyota.models[0].series.map((s) => s.key)).toEqual(['toyota.prius.30', 'toyota.prius.41']);
  });

  it('VIP тусдаа гарч, жагсаалтад давхардахгүй', async () => {
    const [nissan] = await db.select().from(listings).where(eq(listings.make, 'nissan'));
    await db.update(listings).set({ vipUntil: new Date(Date.now() + 86_400_000) }).where(eq(listings.id, nissan.id));
    const r = await searchListings({ ...emptyFilters(), body: ['jeep'] });
    expect(r.vip.map((c) => c.title)).toEqual(['Nissan X-Trail']);
    expect(r.cards.map((c) => c.title)).toEqual(['Lexus RX 450h']);
    expect(r.total).toBe(2);
  });
});

it('хугацаа дуусахад буулгаж, хадгалсан хайлтад шинэ зарыг мэдэгдэнэ', async () => {
  await db.insert(savedSearches).values({ userId: other.id, name: 'Prius 41', query: 'car=toyota.prius.41', checkedAt: new Date(Date.now() - 1000) });
  const l = await live(seller);
  expect(await sendAlerts()).toMatchObject({ searches: 1 });
  expect(await sendAlerts()).toMatchObject({ searches: 0 });
  const [n] = await db.select().from(notifications).where(eq(notifications.userId, other.id));
  expect(n.title).toBe('1 шинэ зар: Prius 41');

  await db.update(listings).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(listings.id, l.id));
  expect(await expireListings()).toEqual({ expired: 1 });
  expect(await countListings({})).toBe(0);
  expect(await setListingState(seller, l.id, 'renew')).toMatchObject({ status: 'active' });
  expect(await db.select().from(notifications).where(and(eq(notifications.userId, seller.id)))).toHaveLength(1);
});

describe('шалгагдаж байгаад нийтлэгдсэн зар', () => {
  it('зөвшөөрсөн үеэс нь шинэ зар болж, хадгалсан хайлтад мэдэгдэнэ', async () => {
    const l = await live(seller, LINK);
    expect(l).toMatchObject({ status: 'pending', publishedAt: null });
    expect(await db.select().from(priceHistory).where(eq(priceHistory.listingId, l.id))).toHaveLength(0);
    // Шалгаж дуусахаас өмнө хайлт нэг удаа ажилласан ч энэ зарыг алдахгүй.
    await db.insert(savedSearches).values({ userId: other.id, name: 'Prius 41', query: 'car=toyota.prius.41', checkedAt: new Date() });
    await new Promise((r) => { setTimeout(r, 5); });
    await moderate(admin, l.id, { approve: true });
    const seen = (await getListing(l.id))!;
    expect(seen.publishedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(await db.select().from(priceHistory).where(eq(priceHistory.listingId, l.id))).toHaveLength(1);
    expect(await sendAlerts()).toMatchObject({ searches: 1 });
  });

  it('өдрийн хязгаарт шалгуулж байгаа нь ч орно', async () => {
    for (let i = 0; i < 5; i++) expect((await live(seller, { ...LINK, year: 2005 + i, mileage: 90_000 + i * 9_000 })).status).toBe('pending');
    await expect(live(seller, { year: 2018 })).rejects.toMatchObject({ status: 429 });
  });

  it('ноорогоос бусдыг устгахгүй: шалгалтаас зугтаж болохгүй', async () => {
    const l = await live(seller, LINK);
    await expect(deleteDraft(seller, l.id)).rejects.toMatchObject({ status: 409 });
    const draft = await createListing({ userId: seller.id }, car());
    await deleteDraft(seller, draft.id);
    expect(await getListing(draft.id)).toBeNull();
  });
});

it('буулгаад дахин нийтэлсэн ч төлсөн VIP хоног алга болохгүй', async () => {
  const l = await live(seller);
  const until = new Date(Date.now() + 80 * DAY);
  await db.update(listings).set({ vipUntil: until }).where(eq(listings.id, l.id));
  for (const how of ['archive', 'sold'] as const) {
    const off = await setListingState(seller, l.id, how);
    expect([isVip(off), off.vipUntil]).toEqual([false, until]);
    const back = await setListingState(seller, l.id, 'renew');
    // Зар нь VIP хугацаанаасаа өмнө дуусахгүй.
    expect([isVip(back), back.expiresAt!.getTime() >= until.getTime()]).toEqual([true, true]);
  }
});

it('харагдахгүй байгаа VIP зарын тайлбар төлөвтэйгөө таарна', () => {
  const vipUntil = new Date(Date.now() + 3 * 86_400_000);
  expect(vipNote({ status: 'pending', vipUntil })).toMatch(/^Зөвшөөрөгдвөл .+ хүртэл VIP байна\.$/);
  expect(vipNote({ status: 'archived', vipUntil })).toMatch(/^Дахин нийтэлбэл .+ хүртэл VIP байна\.$/);
  expect(vipNote({ status: 'active', vipUntil: new Date(Date.now() - 1000) })).toMatch(/^VIP хугацаа .+ дууссан\.$/);
  expect(vipNote({ status: 'archived', vipUntil: null })).toBe('');
});

describe('зарын хуудас', () => {
  it('төстэй машиныг ямар ч үнэд олно', async () => {
    // 22.8 сая × 0.7 нь 15959999.999999998 болдог, бүхэл тооны баганад бутархайгаар хайвал сан алдаа өгнө.
    const l = await live(seller, { model: 'SAI', body: 'sedan', price: 22_800_000 });
    const near = await live(other, { model: 'Camry', body: 'sedan', price: 24_000_000, phone: '88998899' });
    await live(other, { model: 'Crown', body: 'sedan', price: 60_000_000, phone: '88998899' });
    expect((await similarCars(l)).map((c) => c.id)).toEqual([near.id]);
    for (const price of [1_100_000, 3_300_000, 12_345_678, 22_800_001, 999_000_000]) await similarCars({ ...l, price });
  });

  it('сангийн дугаарт багтахгүй тоо алдаа биш, олдоогүй гэсэн үг', async () => {
    for (const id of [99_999_999_999, 2 ** 31, 0, -1, 1.5, Number.NaN]) {
      expect(await getListing(id)).toBeNull();
      expect(await getDetail(id)).toBeNull();
      expect(await cardsByIds([id])).toEqual([]);
    }
    for (const slug of ['\0', 'байхгүй', '../x', "'"]) expect(await getDealer(slug)).toBeNull();
  });

  it('хайсан загвар алга бол ижил төрлийн машины тоог хэлнэ', async () => {
    const jeep = await live(seller, { model: 'Prado 150', body: 'suv', price: 95_000_000 });
    const none = await searchListings({ ...emptyFilters(), cars: ['toyota.harrier'] });
    expect(none).toMatchObject({ total: 0, alike: { kind: 'Жийп', filters: { cars: [], body: ['jeep'] } } });
    expect(none.alike!.count).toBeGreaterThan(0);
    const cards = await searchListings(none.alike!.filters);
    expect([...cards.vip, ...cards.cards].map((c) => c.id)).toContain(jeep.id);
    expect((await searchListings({ ...emptyFilters(), body: ['jeep'] })).alike).toBeNull();
  });
});

describe('зураг', () => {
  const old = new Date(Date.now() - 3 * DAY);
  const left = async (userId: string) => (await db.select().from(uploads).where(eq(uploads.userId, userId))).length;

  it('зарт орсныг цэвэрлэгээ устгахгүй, орхисныг устгана', async () => {
    const l = await live(seller);
    await makePhotos(seller.id, 2);
    await db.update(uploads).set({ createdAt: old }).where(eq(uploads.userId, seller.id));
    // Тэмдэг нь ямар нэг шалтгаанаар арилсан ч зарт байгаа зургийг хөндөхгүй.
    await db.update(uploads).set({ listingId: null }).where(eq(uploads.listingId, l.id));
    await cleanUploads();
    expect(await left(seller.id)).toBe(3);
  });

  it('дилерийн хамтрагч зураг нэмж чадна', async () => {
    const l = await live(seller);
    await db.update(listings).set({ dealerId: null }).where(eq(listings.id, l.id));
    const extra = await makePhotos(admin.id, 1);
    expect((await updateListing(admin, l.id, { photos: [...l.photos, ...extra] })).photos).toHaveLength(4);
    await expect(updateListing(seller, l.id, { photos: await makePhotos(other.id, 3) })).rejects.toMatchObject({ status: 400 });
  });

  it('бүртгэлээ устгахад зураг, чат нь арилна, бусдын зарт орсон нь үлдэнэ', async () => {
    const mine = await live(seller);
    await makePhotos(seller.id, 2);
    const shared = await makePhotos(seller.id, 1);
    const colleague = await live(other, { phone: '88001122', year: 2015 });
    await db.update(listings).set({ photos: [...colleague.photos, ...shared] }).where(eq(listings.id, colleague.id));
    await db.insert(messengerThreads).values({ psid: 'ustgah', userId: seller.id, state: { phone: '99112233' } });
    await forgetOwner(seller);
    expect(await getListing(mine.id)).toMatchObject({ status: 'archived', phone: null, photos: [], vipUntil: null });
    expect((await db.select().from(uploads).where(eq(uploads.userId, seller.id))).map((u) => u.key)).toEqual([shared[0].src]);
    expect(await db.select().from(messengerThreads).where(eq(messengerThreads.psid, 'ustgah'))).toHaveLength(0);
  });
});
