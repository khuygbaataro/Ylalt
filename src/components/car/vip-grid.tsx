import type { Card } from '@/lib/listing';
import { adsOpen } from '@/server/boost';
import { ButtonLink } from '../ui/button';
import { CardGrid } from './card';

/** Том дэлгэцэнд мөрөөс үлдсэн зайн өргөн: [үлдсэн багана]. */
const REST = {
  3: { cols: 'lg:grid-cols-2 xl:grid-cols-3', spot: ['', 'xl:flex', 'xl:col-span-2 xl:flex'] },
  4: { cols: 'lg:grid-cols-4', spot: ['', 'lg:flex', 'lg:col-span-2 lg:flex', 'lg:col-span-3 lg:flex'] },
};

/** VIP зар цөөн үед хоосон үлдэх зайд зарагчдад VIP-ийг тайлбарлана. */
export async function VipGrid({ cards, per, eager }: { cards: Card[]; per: 3 | 4; eager?: number }) {
  const spot = REST[per].spot[per - cards.length];
  const ads = !!spot && (await adsOpen());
  return (
    <CardGrid cards={cards} cols={REST[per].cols} eager={eager}>
      {spot && (
        <li className={`hidden flex-col items-start justify-center gap-3 px-6 ${spot}`}>
          <p className="num text-xl">Машинаа энд гаргах уу?</p>
          <p className="max-w-sm">{ads ? 'VIP зар Facebook-т бас түгээгдэж, дарсан хүн шууд машины тань хуудас руу орно.' : 'VIP зар хайлтын дээд талд, тусдаа хэсэгт гарна.'}</p>
          <ButtonLink href="/tuslamj#vip" kind="plain">VIP зар гэж юу вэ?</ButtonLink>
        </li>
      )}
    </CardGrid>
  );
}
