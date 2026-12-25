import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { closeDb, db, useMemoryDb } from '@/db';
import { listings } from '@/db/schema';

beforeAll(useMemoryDb);
afterAll(closeDb);

it('зар хадгалж, буцааж уншина', async () => {
  const [row] = await db
    .insert(listings)
    .values({
      make: 'toyota', makeName: 'Toyota', model: 'prius', modelName: 'Prius', series: '41', seriesKey: '41', year: 2012,
      price: 23_800_000, features: ['camera', 'led'], leasing: ['own'], photos: [{ src: 'a/b', w: 900, h: 675 }],
    })
    .returning();
  expect(row.id).toBe(10001);
  const found = await db.query.listings.findFirst({ where: eq(listings.id, row.id) });
  expect(found).toMatchObject({
    price: 23_800_000, features: ['camera', 'led'], leasing: ['own'], photos: [{ src: 'a/b', w: 900, h: 675 }],
    status: 'draft', aimag: 'ub',
  });
  expect(found!.createdAt).toBeInstanceOf(Date);
});

it('буруу оныг сан өөрөө хүлээж авахгүй', async () => {
  await expect(
    db.insert(listings).values({ make: 'x', makeName: 'X', model: 'y', modelName: 'Y', year: 12 }),
  ).rejects.toThrow();
});
