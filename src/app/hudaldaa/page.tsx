import { BadgeCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { dealerList } from '@/server/listings/detail';

export const metadata: Metadata = { title: 'Авто худалдаа', description: 'Машин зардаг компаниуд, тэдний хаяг, цагийн хуваарь, одоо зарж байгаа машинууд.', alternates: { canonical: '/hudaldaa' } };

export default async function DealersPage() {
  const dealers = await dealerList();
  return (
    <div className="wrap py-6 sm:py-9">
      <h1>Авто худалдаа</h1>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {dealers.map((d) => (
          <li key={d.id}>
            <Link href={`/hudaldaa/${d.slug}`} className="block h-full rounded-box border border-line bg-plate p-5 hover:border-ink">
              <span className="flex items-center gap-1.5 text-lg font-semibold">{d.name}{d.verified && <BadgeCheck role="img" aria-label="Баталгаажсан" className="size-5 fill-brand" />}</span>
              <span className="mt-1 block font-medium">{d.count} машин</span>
              {d.address && <span className="mt-2 block leading-snug">{d.address}</span>}
              {d.hours && <span className="block text-muted">{d.hours}</span>}
            </Link>
          </li>
        ))}
      </ul>
      <section className="mt-10 max-w-prose rounded-box bg-gravel p-5 sm:p-7">
        <h2>Танай худалдаа энд байх уу?</h2>
        <p className="mt-2">Өөрийн сайттай бол машинуудаа нэг нэгээр нь оруулах шаардлагагүй. Манай API эсвэл файлаар холбоход шинэ машин, үнийн өөрчлөлт өөрөө орж ирнэ.</p>
        <ButtonLink href="/hugjuulegch" kind="plain" className="mt-4">Холбох заавар</ButtonLink>
      </section>
    </div>
  );
}
