import { describe, expect, it } from 'vitest';
import { activeChips, carKeyLabel, emptyFilters, filtersToParams, parseFilters, sameKind, searchHref } from '@/domain/filters';

const parse = (qs: string) => parseFilters(new URLSearchParams(qs));

describe('шүүлтүүр ба URL', () => {
  it('URL → шүүлтүүр → URL ижил үлдэнэ', () => {
    const qs = 'car=toyota.prius.41,lexus.rx&body=jeep&fuel=hybrid&place=ub,hud&price_max=30000000&year_min=2012&seller=dealer&deal=1&sort=price_asc&page=3';
    const out = filtersToParams(parse(qs)).toString().replaceAll('%2C', ',');
    expect(new URLSearchParams(out)).toEqual(new URLSearchParams(qs));
  });
  it('буруу утгыг чимээгүй хаяна', () => {
    expect(parse("fuel=vodka&price_max=abc&year_min=-3&car=<script>&sort=x&page=0&dealer=a'b")).toEqual(emptyFilters());
  });
  it('урвуу мужийг сольж ойлгоно', () => {
    expect(parse('price_min=30000000&price_max=20000000')).toMatchObject({ priceMin: 20_000_000, priceMax: 30_000_000 });
  });
  it('хоосон шүүлтүүр богино холбоос өгнө', () => expect(searchHref({})).toBe('/mashin'));
});

describe('ижил төрөл', () => {
  it('алга байгаа загварын оронд төрлийг нь хайна, бусад сонголт үлдэнэ', () => {
    const f = { ...emptyFilters(), cars: ['toyota.harrier'], priceMax: 60e6, page: 3 };
    expect(sameKind(f)).toEqual({ name: 'Toyota Harrier', kind: 'Жийп', filters: { ...f, cars: [], body: ['jeep'], page: 1 } });
    expect(sameKind({ ...emptyFilters(), cars: ['toyota.harrier', 'toyota.alphard'] })?.filters.body).toEqual(['jeep', 'family']);
  });
  it('төрөл нь мэдэгдэхгүй, эсвэл төрлөө сонгосон бол санал болгохгүй', () => {
    expect(sameKind({ ...emptyFilters(), cars: ['toyota'] })).toBeNull();
    expect(sameKind({ ...emptyFilters(), cars: ['toyota.harrier'], body: ['jeep'] })).toBeNull();
    expect(sameKind(emptyFilters())).toBeNull();
  });
});

describe('идэвхтэй сонголтын үг', () => {
  const labels = (qs: string) => activeChips(parse(qs)).map((c) => c.label);
  it('муж', () => {
    expect(labels('price_min=25000000&price_max=30000000')).toEqual(['25–30 сая ₮']);
    expect(labels('price_max=30000000')).toEqual(['30 сая ₮ хүртэл']);
    expect(labels('year_min=2012')).toEqual(['2012 оноос хойш']);
    expect(labels('km_max=100000')).toEqual(['100 мянган км хүртэл']);
    expect(labels('steering=left')).toEqual(['Зөв хүрд']);
  });
  it('нэгийг хасахад бусад нь үлдэнэ, хуудас эхнээс эхэлнэ', () => {
    const [car] = activeChips(parse('car=toyota.prius.41&fuel=hybrid&page=4'));
    expect(car.label).toBe('Toyota Prius 41');
    expect(car.without).toMatchObject({ cars: [], fuel: ['hybrid'], page: 1 });
  });
  it('загварын нэр', () => {
    expect(carKeyLabel('lexus.rx.450h')).toBe('RX 450h');
    expect(carKeyLabel('toyota', true)).toBe('Toyota');
  });
});
