import { describe, expect, it } from 'vitest';
import { blank, fillFrom, modelOf, toInput } from '@/components/sell/state';
import { writeAd } from '@/domain/ad-text';
import { plateNotice } from '@/domain/plate';
import { readEngine, readKm, readPrice } from '@/domain/read-number';
import { safeNext } from '@/lib/next-path';

describe('хүний бичсэн тоо', () => {
  it.each([['23.8', 23_800_000], ['23,8', 23_800_000], ['23,800,000', 23_800_000], ['23 800 000 ₮', 23_800_000], ['28с', 28_000_000], ['9.5 сая', 9_500_000], ['23800', 23_800_000], ['', null], ['үнэгүй', null]])('үнэ %s', (t, v) => expect(readPrice(t)).toBe(v));
  it.each([['185', 185_000], ['185,000', 185_000], ['185 мянга', 185_000], ['185000км', 185_000], ['0', 0], ['?', null]])('гүйлт %s', (t, v) => expect(readKm(t)).toBe(v));
  it.each([['1.8', 1800], ['2,4', 2400], ['1800', 1800], ['', null]])('мотор %s', (t, v) => expect(readEngine(t)).toBe(v));
});

describe('бичвэрээс маягт бөглөх', () => {
  const s = fillFrom('Приус 41, 2012/2023 он, 185 мянга гүйсэн, цагаан, дугаартай, 23.8 сая, тохирно. Ухрах камертай. ХУД. 9911-2233', blank);
  it('загвар, он, үнэ, утсыг тусад нь авна', () => {
    expect(modelOf(s)).toBe('Prius 41');
    expect(toInput(s)).toMatchObject({ brand: 'Toyota', year: 2012, importYear: 2023, price: 23_800_000, mileage: 185_000, color: 'white', plate: 'with_plate', negotiable: true, phone: '99112233', district: 'hud', features: ['camera'], fuel: 'hybrid', engineCc: 1800 });
  });
  it('утсыг тайлбарт үлдээхгүй', () => expect(s.description).not.toMatch(/9911|2233/));
  it('юу ч ойлгоогүй бол өмнөхийг хэвээр үлдээнэ', () => expect(fillFrom('сайн уу', { ...blank, make: 'lexus', price: '40' })).toMatchObject({ make: 'lexus', price: '40' }));
});

describe('зарын бичвэрийн ноорог', () => {
  it('зөвхөн өгсөн баримт', () => {
    const t = writeAd({ brand: 'Toyota', model: 'Prius 41', year: 2012, mileage: 185_000, color: 'white', price: 23_800_000 });
    expect(t).toContain('Toyota Prius 41, 2012 онд үйлдвэрлэгдсэн.');
    expect(t).toContain('185,000 км');
    expect(t).not.toMatch(/сайхан|асуудалгүй|онд орж ирсэн|undefined|null/);
  });
});

describe('дугаарын анхааруулга', () => {
  const now = new Date('2026-12-24');
  it('хуучин, дугааргүй бол', () => expect(plateNotice({ year: 2011, plate: 'not_registered', aimag: 'ub' }, now)).toContain('15 настай'));
  it('дугаартай эсвэл шинэ бол үгүй', () => {
    expect(plateNotice({ year: 2011, plate: 'with_plate', aimag: 'ub' }, now)).toBeNull();
    expect(plateNotice({ year: 2020, plate: 'not_registered', aimag: 'ub' }, now)).toBeNull();
  });
});

describe('нэвтэрсний дараа буцах хаяг', () => {
  it.each(['//evil.mn', '/\\evil.mn', 'https://evil.mn', 'javascript:alert(1)', '/a b', '', undefined, '/nevtreh?next=/x'])('%s бол хувийн хуудас руу', (v) => expect(safeNext(v)).toBe('/minii'));
  it.each(['/zar-oruulah?id=5', '/zar/10001-toyota', '/'])('%s хэвээр', (v) => expect(safeNext(v)).toBe(v));
});
