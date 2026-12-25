import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';
import { messengerLink } from '@/config/site';
import { formatPriceFull } from '@/domain/format';
import { PLATE_AGE_LIMIT } from '@/domain/plate';
import { adsOpen } from '@/server/boost';
import { vipOffers } from '@/server/orders';
import { getSetting } from '@/server/settings';

export const metadata: Metadata = { title: 'Тусламж', description: 'Зар нэмэх, VIP болгох, машин авахдаа юу шалгах, луйвраас хэрхэн сэргийлэх вэ.', alternates: { canonical: '/tuslamj' } };

export default async function HelpPage() {
  const [plans, open, rules] = await Promise.all([vipOffers(), adsOpen(), getSetting('listing')]);
  const ads = open && plans.some((p) => p.adBudget > 0);
  const chat = messengerLink();
  return (
    <Prose title="Тусламж">
      <section id="zar">
        <h2>Зар яаж нэмэх вэ?</h2>
        <ol>
          <li><Link href="/zar-oruulah">«Зар нэмэх»</Link> дарж, Google хаягаараа нэвтэрнэ.</li>
          <li>Дор хаяж 3 зураг оруулна. Өөр газар бичсэн зар байвал бичвэрээ хуулж тавихад маягт өөрөө бөглөгдөнө.</li>
          <li>Марк, он, гүйлт, үнээ бичээд нийтэлнэ.</li>
        </ol>
        <p>Зар үнэгүй, {rules.days} хоног харагдана. Хугацаа дуусахад нэг товчоор сунгана. {chat && <>Facebook хуудас руу маань <a href={chat}>чатаар бичээд</a> ч зараа нэмж болно.</>}</p>
      </section>
      <section id="vip">
        <h2>VIP зар гэж юу вэ?</h2>
        <p>VIP болсон зар хайлтын дээд талын «VIP» гэсэн тусдаа хэсэгт гарна.{ads && ' Мөн Facebook дээр зар болж түгээгдэх бөгөөд дарсан хүн шууд таны машины хуудас руу орно.'}</p>
        <table className="w-full max-w-lg text-left">
          <thead><tr className="text-muted"><th className="py-2 font-normal">Хугацаа</th><th className="py-2 font-normal">Нийт үнэ</th>{ads && <th className="py-2 font-normal">Үүнээс Facebook-т</th>}</tr></thead>
          <tbody>{plans.map((p) => <tr key={p.id} className="border-t border-line"><td className="py-2 font-semibold">{p.name}</td><td className="py-2">{formatPriceFull(p.price)}</td>{ads && <td className="py-2">{formatPriceFull(p.adBudget)}</td>}</tr>)}</tbody>
        </table>
        <p>Хэдэн хүнд хүрэхийг урьдчилж амлахгүй. Хэдэн хүнд харагдаж, хэд нь орж ирснийг «Миний зарууд» хэсэгт харуулна. Машин зарагдвал түгээлт зогсоно. VIP нь бусад зарын байрыг өөрчлөхгүй, AI зөвлөхийн саналд ч нөлөөлөхгүй.</p>
      </section>
      <section id="ayulgui">
        <h2>Машин авахдаа юу шалгах вэ?</h2>
        <ol>
          <li>Машинаа биечлэн үзэхээс өмнө урьдчилгаа бүү шилжүүл. «Өөр хүн авах гээд байна» гэж яаруулбал болгоомжтой байгаарай.</li>
          <li>Арлын дугаарыг гэрчилгээтэй нь тулгаж, гаалийн бүрдүүлэлтийг eBarimt аппаас хараарай.</li>
          <li>Гэрчилгээн дээрх эзний нэр зарж байгаа хүний иргэний үнэмлэхтэй таарч байгаа эсэхийг шалга.</li>
          <li>Торгууль, татвар, техникийн үзлэг, даатгал, барьцаатай эсэхийг асууж, бүртгэлээс нь лавла.</li>
          <li>Засварчинд үзүүлж, хүйтэн асаалт, хайбрид бол зайг нь шалгуул.</li>
          <li>Бичгээр гэрээ хийж, эзэмшигч солигдсоны дараа үлдэгдэл мөнгөө төл.</li>
        </ol>
        <p><b>Зарж байгаа бол:</b> гүйлгээний зураг биш, дансандаа орсон мөнгийг хараад машинаа өгөөрэй. Банкнаас ирсэн мэт хуурамч мессеж байдаг.</p>
        <p>Сэжигтэй зар харвал зарын доод талын «Зарын талаар мэдээлэх» товчийг дарна уу. Луйварт өртсөн бол цагдаагийн 102 дугаарт хандаарай.</p>
      </section>
      <section id="dugaar">
        <h2>Улаанбаатарт шинэ дугаар авах</h2>
        <p>2025 оны 6 сарын 1-ээс нийслэлд шинэ дугаарыг үйлдвэрлээд {PLATE_AGE_LIMIT} жил хүртэлх машинд олгож байгаа. Түүнээс хуучин машин авах бол дугаартай нь хамт авах эсэхээ зарагчтай тохироорой.</p>
        <p>Энэ журам өөрчлөгдөж болно. Шийдвэр гаргахаасаа өмнө Авто тээврийн үндэсний төвөөс лавлаарай.</p>
      </section>
      <section id="une">
        <h2>Үнийн харьцуулалт хаанаас гардаг вэ?</h2>
        <p>Ижил загвар, ойролцоо он, гүйлттэй заруудын үнээс гаргадаг. Хэдэн зартай харьцуулснаа дандаа бичнэ. 8-аас цөөн ижил зартай бол харьцуулахгүй. Зарын үнэ нь зарагдсан үнэ биш учраас баримжаа гэж үзээрэй.</p>
      </section>
      <section id="ai">
        <h2>AI зөвлөхөд итгэж болох уу?</h2>
        <p>Зөвхөн энэ сайтад байгаа зараас санал болгоно, зөвлөгөөнд нь VIP нөлөөлөхгүй. Гэхдээ алдаж болно. Үнэ, үзүүлэлтийг зараас нь шалгаарай. Утас, регистрийн дугаараа чатад бүү бичээрэй.</p>
      </section>
    </Prose>
  );
}
