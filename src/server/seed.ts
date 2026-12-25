import 'server-only';
import { db } from '@/db';
import { dealers, importSources } from '@/db/schema';

/** Анхны өгөгдөл: Victory Car дилер ба түүний машиныг автоматаар татах эх сурвалж. Байгаа бол өөрчлөхгүй. */
export async function seed(): Promise<void> {
  const [dealer] = await db
    .insert(dealers)
    .values({
      slug: 'victory-car',
      name: 'Victory Car',
      about: 'Японоос автомашин оруулж ирдэг авто худалдаа. Өөрийн лизингтэй.',
      logo: 'https://res.cloudinary.com/dp48vqug2/image/upload/v1791100798/dealership/images/czajmyuyz2codzo6jktm.png',
      cover: 'https://res.cloudinary.com/dp48vqug2/image/upload/v1791100833/dealership/images/rbz6pzvil4nlaqvis1ua.jpg',
      phones: ['80004020'],
      hours: 'Өдөр бүр 09:00–21:00',
      address: '1-р хороолол, Эрчим худалдааны төвөөс дээшээ 200 метр',
      aimag: 'ub',
      district: 'bgd',
      mapUrl: 'https://maps.app.goo.gl/crPvnAgt4YE8tdtEA',
      website: 'https://www.victorycar.mn',
      facebook: 'https://www.facebook.com/Victorycar80004020',
      loan: {
        bands: [{ minDown: 50, rate: 2.6 }, { minDown: 40, rate: 2.7 }, { minDown: 20, rate: 2.8 }, { minDown: 0, rate: 2.9 }],
        minDown: 15,
        months: [12, 24, 36, 48],
      },
      verified: true,
    })
    .onConflictDoNothing({ target: dealers.slug })
    .returning({ id: dealers.id });
  if (!dealer) return;
  await db.insert(importSources).values({
    slug: 'victory-car', name: 'Victory Car (carnumber1)', kind: 'victorycar',
    url: process.env.VICTORYCAR_API ?? 'https://car-number1-api.vercel.app/api', dealerId: dealer.id, cleanPhotos: true,
  }).onConflictDoNothing({ target: importSources.slug });
}
