import { expect, it } from 'vitest';
import { z } from 'zod';
import '@/domain/zod-mn';

it('схемд тайлбар бичээгүй алдаа ч монголоор гарна', () => {
  const schema = z.object({
    name: z.string().min(3), year: z.number().int().max(2027), kind: z.enum(['a', 'b']), photos: z.array(z.string()).min(1), url: z.url(), need: z.string(),
    own: z.string('Өөрийн тайлбар.'),
  }).strict();
  const wrong = schema.safeParse({ name: 'a', year: '2012', kind: 'c', photos: [], url: 'x', own: 1, more: 1 });
  const messages = wrong.error!.issues.map((i) => i.message);
  expect(messages).toEqual(expect.arrayContaining([
    'Доод тал нь 3 тэмдэгт.', 'Энд тоо байх ёстой.', 'Зөвшөөрөх утга: a, b.', 'Доод тал нь 1 ширхэг.', 'Бичиглэл нь буруу байна.', 'Заавал бөглөнө.', 'Өөрийн тайлбар.',
    'Танихгүй талбар: more.',
  ]));
  expect(messages.join(' ')).not.toMatch(/invalid|expected|too (small|big)/i);
});
