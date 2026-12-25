import { describe, expect, it } from 'vitest';
import { carTitle, findCars, MAKES, resolveCar, typicalOf } from '@/domain/cars';

const names = (text: string) =>
  findCars(text).map((c) => [c.makeName, c.modelName, c.series].filter(Boolean).join(' '));

describe('бичвэрээс машин таних', () => {
  it.each([
    ['приус 41', ['Toyota Prius 41']],
    ['prius41 zarna', ['Toyota Prius 41']],
    ['Приус 30, 35 эсвэл 41', ['Toyota Prius 30', 'Toyota Prius 35', 'Toyota Prius 41']],
    ['lexus 570', ['Lexus LX 570']],
    ['рав 4', ['Toyota RAV4']],
    ['byd', ['BYD']],
    ['byd dolphin', ['BYD Dolphin']],
    ['xiaomi su7', ['Xiaomi SU7']],
    ['тоёота ист', ['Toyota Ist']],
  ])('%s', (text, expected) => expect(names(text)).toEqual(expected));

  it.each(['сайн байна уу', 'бид машин зарна', 'хямд машин байна уу', '30 сай хүртэл'])(
    'энгийн үгийг машин гэж андуурахгүй: %s',
    (text) => expect(names(text)).toEqual([]),
  );
});

describe('импортын марк, загварыг цэвэрлэх', () => {
  it('Victory Car-ын бичлэгүүд', () => {
    expect(resolveCar('Toyota', 'Prius 41 #3721')).toMatchObject({ make: 'toyota', model: 'prius', series: '41', known: true });
    expect(resolveCar('Toyota', 'Pruis41')).toMatchObject({ model: 'prius', series: '41' });
    expect(resolveCar('TOYOTA', 'Prius 41 Ser2 G')).toMatchObject({ series: '41', trim: 'Ser 2 G' });
    expect(resolveCar('Lexus RX450', 'RX450')).toMatchObject({ make: 'lexus', model: 'rx', series: '450h' });
  });

  it('танихгүй загварыг бичсэн нэрээр нь үлдээнэ', () => {
    expect(resolveCar('Toyota', 'Зиймбэр 9')).toMatchObject({ make: 'toyota', modelName: 'Зиймбэр 9', known: false });
    expect(resolveCar('Zorgon', 'Q77').known).toBe(false);
  });

  it('гарчиг', () => {
    expect(carTitle({ makeName: 'Toyota', modelName: 'Prius', series: '41' })).toBe('Toyota Prius 41');
  });
});

it('маркийн сан бүрэн бүтэн', () => {
  const slugs = MAKES.map((m) => m.slug);
  expect(new Set(slugs).size).toBe(slugs.length);
  for (const make of MAKES) {
    const models = make.models.map((m) => m.slug);
    expect(new Set(models).size, make.name).toBe(models.length);
  }
  expect(typicalOf('toyota', 'prius', '41')).toMatchObject({ fuel: 'hybrid', cc: 1800, body: 'wagon' });
});
