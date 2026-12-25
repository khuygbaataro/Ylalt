import { MessageCircle, SendHorizontal } from 'lucide-react';
import Link from 'next/link';
import { desc, eq, sql } from 'drizzle-orm';
import { CardGrid } from '@/components/car/card';
import { VipGrid } from '@/components/car/vip-grid';
import { PlateSearch } from '@/components/search/plate-search';
import { QuickFilter } from '@/components/search/quick-filter';
import { CarArt } from '@/components/site/car-art';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { VipSign } from '@/components/ui/signs';
import { messengerLink } from '@/config/site';
import { listings } from '@/db/schema';
import { carTitle } from '@/domain/cars';
import { searchHref, type Filters } from '@/domain/filters';
import { formatNumber, formatPrice, formatPriceRange } from '@/domain/format';
import { BODY_GROUPS, type BodyGroup } from '@/domain/options';
import { connected, isLocal } from '@/server/env';
import { dealerList } from '@/server/listings/detail';
import { guideCars, priceGuide } from '@/server/listings/market';
import { bodyCounts, carFacets, countListings, findCards, vipCards } from '@/server/listings/search';

const QUICK: [string, Partial<Filters>][] = [
  ['20 саяас доош', { priceMax: 20_000_000 }],
  ['Хайбрид', { fuel: ['hybrid'] }],
  ['4WD', { drive: ['awd'] }],
  ['Дугаар аваагүй', { plate: ['not_registered', 'zero_mn'] }],
  ['Лизингтэй', { leasing: ['any'] }],
  ['Зөв хүрдтэй', { steering: ['left'] }],
];
const ASK = ['Сард 800 мянга төлж чадна, гэр бүлд ямар машин таарах вэ?', '25 саяд багтаах бензин бага иддэг машин', 'Prius 30, 41 хоёрын аль нь дээр вэ?'];

export default async function Home() {
  const [total, bodies, makes, vip, fresh, dealers, guide] = await Promise.all([
    countListings({}), bodyCounts(), carFacets(), vipCards({}, 4),
    findCards(eq(listings.status, 'active'), [sql`(jsonb_array_length(${listings.photos}) = 0)`, desc(listings.publishedAt), desc(listings.id)], 8),
    dealerList(), guideCars(20).then(async ([top]) => (top ? { car: top, ...(await priceGuide(top)) } : null)),
  ]);
  const types = BODY_GROUPS.filter((g) => bodies[g.value] > 0).sort((a, b) => bodies[b.value] - bodies[a.value]);
  const models = makes.flatMap((m) => m.models).sort((a, b) => b.count - a.count).slice(0, 12);
  const row = guide?.rows.reduce((a, b) => (b.count > a.count ? b : a));
  const messenger = messengerLink() ?? (isLocal && !connected.messenger() ? '/messenger' : null);

  return (
    <>
      <section className="wrap grid grid-cols-[minmax(0,1fr)] gap-x-8 pt-5 sm:pt-9 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <h1>Ямар машин хайж байна?</h1>
          <div className="mt-4 sm:mt-5"><PlateSearch /></div>
          <div className="mt-2.5"><QuickFilter facets={makes} total={total} /></div>
          <ul className="mt-4 hidden flex-wrap gap-2 sm:flex">
            {QUICK.map(([label, f]) => (
              <li key={label}><Link href={searchHref(f)} className="inline-flex min-h-10 items-center rounded-box border border-line px-3.5 text-[.9375rem] font-medium whitespace-nowrap hover:border-ink">{label}</Link></li>
            ))}
          </ul>
        </div>
        <nav aria-label="Машины төрөл" className="max-lg:mt-3">
          <ul className="no-bar flex gap-2 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 lg:grid lg:h-full lg:auto-rows-fr lg:grid-cols-2 lg:gap-2.5">
            {types.map((g) => <TypeTile key={g.value} type={g.value} label={g.label} n={bodies[g.value]} />)}
          </ul>
        </nav>
      </section>

      {vip.length > 0 && (
        <section className="wrap mt-10">
          <div className="flex items-center gap-3"><VipSign size={46} /><h2>VIP зарууд</h2></div>
          <div className="mt-4"><VipGrid cards={vip} per={4} eager={2} /></div>
        </section>
      )}

      <section className="wrap mt-10">
        <Head title="Шинээр нэмэгдсэн" href="/mashin?sort=new" more="Бүгдийг үзэх" />
        <CardGrid cards={fresh} eager={vip.length ? 0 : 4} />
      </section>

      {models.length > 3 && (
        <section className="wrap mt-12">
          <h2>Загвараар</h2>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {models.map((m) => (
              <li key={m.key}><Link href={`/mashin/${m.key.replace('.', '/')}`} className="flex min-h-13 items-center justify-between gap-3 rounded-box bg-gravel px-4 font-medium hover:bg-line/70">{m.name}<span className="text-[.9375rem] font-normal text-muted">{m.count}</span></Link></li>
            ))}
          </ul>
        </section>
      )}

      <section className="wrap mt-12 grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col rounded-board bg-gravel p-6 sm:p-8">
          <h2>Юу авахаа шийдээгүй байна уу?</h2>
          <p className="mt-2 max-w-md">Төсөв, хэрэгцээгээ бичээрэй. AI зөвлөх сайт дээрх заруудаас тохирохыг нь шалтгаантай нь санал болгоно.</p>
          <ul className="mt-5 grid gap-2">
            {ASK.map((q) => (
              <li key={q}><Link href={`/zuvluh?q=${encodeURIComponent(q)}`} className="group flex min-h-12 items-center justify-between gap-3 rounded-box rounded-bl-none border border-transparent bg-plate px-4 py-2.5 leading-snug hover:border-ink">{q}<SendHorizontal aria-hidden className="size-5 shrink-0 text-muted group-hover:text-ink" /></Link></li>
            ))}
          </ul>
        </div>
        {guide && row && (
          <div className="flex flex-col rounded-board border border-line bg-plate p-6 sm:p-8">
            <h2>{carTitle(guide.car)} хэд байдаг вэ?</h2>
            <p className="num mt-4 text-[2rem] leading-none sm:text-[2.5rem]">{formatPrice(row.median)}</p>
            <p className="mt-3 text-muted">{row.year} оны {formatNumber(row.count)} машины зарын дундаж үнэ. Ихэнх нь <span className="whitespace-nowrap">{formatPriceRange(row.low, row.high)}</span>.</p>
            <p className="mt-auto pt-6"><ButtonLink href="/unelgee" kind="plain">Өөр машины үнэ харах</ButtonLink></p>
          </div>
        )}
      </section>

      <section className="wrap mt-12">
        <div className="grid items-center gap-6 rounded-board border border-line bg-plate p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
          <div>
            <h2>Машинаа зарах уу?</h2>
            <p className="mt-2 max-w-2xl">Зургаа оруулаад үнэ, гүйлтээ бичихэд болно. Зар үнэгүй, 60 хоног харагдана.{messenger && ' Facebook чатаар зураг, мэдээллээ явуулаад ч оруулж болно.'}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <ButtonLink href="/zar-oruulah" size="lg">Зар нэмэх</ButtonLink>
            {messenger && <a href={messenger} className={buttonClass({ kind: 'plain', size: 'lg' })}><MessageCircle aria-hidden className="size-5" />Чатаар оруулах</a>}
          </div>
        </div>
      </section>

      {dealers.some((d) => d.count > 0) && (
        <section className="wrap mt-12">
          <Head title="Авто худалдаа" href="/hudaldaa" more="Бүгдийг үзэх" />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dealers.filter((d) => d.count > 0).slice(0, 6).map((d) => (
              <li key={d.id}><Link href={`/hudaldaa/${d.slug}`} className="flex items-center justify-between gap-4 rounded-box border border-line bg-plate p-4 hover:border-ink/60">
                <span className="min-w-0"><b className="block truncate font-semibold">{d.name}</b><span className="block truncate text-muted">{d.address}</span></span>
                <span className="shrink-0 text-muted">{d.count} машин</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Машины төрөл: зураг, нэр, хэдэн зар байгаа. Утсанд бүгдийг хажуу тийш гүйлгэнэ, том дэлгэцэнд олон зартай дөрөв нь. */
function TypeTile({ type, label, n }: { type: BodyGroup; label: string; n: number }) {
  return (
    <li className="shrink-0 lg:nth-[n+5]:hidden">
      <Link href={searchHref({ body: [type] })} className="flex h-full flex-col justify-between gap-2 rounded-board bg-gravel px-3 pt-2.5 pb-3 max-lg:min-w-32 lg:px-3.5 lg:pt-3 hover:bg-line/70">
        <span className="flex items-baseline justify-between gap-2 text-[.9375rem] font-medium whitespace-nowrap max-lg:text-sm">{label}<span className="font-normal text-muted">{formatNumber(n)}</span></span>
        <CarArt type={type} className="w-24 self-end lg:w-28" />
      </Link>
    </li>
  );
}

function Head({ title, href, more }: { title: string; href: string; more: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2>{title}</h2>
      <Link href={href} className="link shrink-0 py-1">{more}</Link>
    </div>
  );
}
