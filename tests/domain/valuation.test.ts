import { describe, expect, it } from 'vitest';
import { valuate, type PricePoint } from '@/domain/valuation';

const NOW = Date.UTC(2026, 11, 24);
const DAY = 86_400_000;
const point = (price: number, seller: string, over: Partial<PricePoint> = {}): PricePoint => ({
  price: price * 1e6, year: 2012, mileage: 150_000, seller, at: NOW - 10 * DAY, ...over,
});
/** 22, 22.5, 23 … гэсэн үнэтэй n машин, зарагчид нь ээлжилнэ. */
const market = (n: number, sellers: number) =>
  Array.from({ length: n }, (_, i) => point(22 + (i % 5) * 0.5, `u:${i % sellers}`));
const target = (price: number | null) => ({ year: 2012, mileage: 150_000, price: price && price * 1e6 });

describe('зах зээлийн үнэ', () => {
  it('8-аас цөөн машинтай бол тоо гаргахгүй', () => {
    expect(valuate(target(23), market(7, 7), NOW)).toBeNull();
  });
  it('8–19 машинтай бол зөвхөн муж, дүгнэлтгүй', () => {
    const v = valuate(target(15), market(12, 6), NOW)!;
    expect(v.count).toBe(12);
    expect(v.rating).toBeNull();
    expect(v.low).toBeLessThanOrEqual(v.median);
  });
  it('хангалттай үед дүгнэлт гаргана', () => {
    const points = market(30, 6);
    expect(valuate(target(23), points, NOW)!.rating).toBe('fair');
    expect(valuate(target(19), points, NOW)!.rating).toBe('low');
    expect(valuate(target(28), points, NOW)!.rating).toBe('high');
    expect(valuate(target(12), points, NOW)!.rating).toBe('too_low');
  });
  it('ганц дилерийн машинаар "хямд" гэж дүгнэхгүй', () => {
    const v = valuate(target(15), market(200, 1), NOW)!;
    expect(v.sellers).toBe(1);
    expect(v.rating).toBeNull();
  });
  it('нэг дилер зах зээлийн үнийг дангаар тогтоохгүй', () => {
    const dealer = Array.from({ length: 200 }, () => point(40, 'd:1'));
    const v = valuate(target(23), [...dealer, ...market(20, 10)], NOW)!;
    expect(v.count).toBeLessThanOrEqual(40);
  });
  it('нэг тэг дутуу бичсэн үнэ нөлөөлөхгүй', () => {
    const clean = valuate(target(23), market(30, 6), NOW)!;
    const dirty = valuate(target(23), [...market(30, 6), point(2.3, 'u:x'), point(298, 'u:y')], NOW)!;
    expect(dirty.median).toBe(clean.median);
  });
  it('он дээгүүр, бага гүйсэн машиныг илүү үнэлнэ', () => {
    const points = market(30, 6);
    const newer = valuate({ year: 2013, mileage: 90_000, price: null }, points, NOW)!;
    expect(newer.median).toBeGreaterThan(valuate(target(null), points, NOW)!.median);
    expect(newer.rating).toBeNull();
  });
  it('хуучин зарыг хугацаагаар нь хасна', () => {
    const old = market(30, 6).map((p) => ({ ...p, at: NOW - 400 * DAY }));
    expect(valuate(target(23), old, NOW)).toBeNull();
  });
});
