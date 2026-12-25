import { BadgeCheck, CircleAlert, MessageCircleQuestion, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CardGrid } from '@/components/car/card';
import { PhoneButton, ShareButton, ViewBeacon } from '@/components/car/contact';
import { FavoriteButton } from '@/components/car/favorite';
import { Gallery } from '@/components/car/gallery';
import { LoanCalculator } from '@/components/car/loan-calculator';
import { PriceCheck, RatingTag } from '@/components/car/price-check';
import { ReportButton } from '@/components/car/report';
import { ButtonLink } from '@/components/ui/button';
import { Plate, Tag, VipSign } from '@/components/ui/signs';
import { absoluteUrl, site } from '@/config/site';
import { formatAgo, formatDate, formatEngine, formatKm, formatPrice, formatPriceFull } from '@/domain/format';
import { BODIES, COLORS, DRIVES, FEATURES, labelOf, LEASINGS, PLATE_REGIONS } from '@/domain/options';
import { plateNotice } from '@/domain/plate';
import { engineText, idFromSlug, photoUrl, shareImage } from '@/lib/listing';
import { getDetail, similarCars } from '@/server/listings/detail';
import { canEdit, pricesOf } from '@/server/listings/service';
import { getUser } from '@/server/session';

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  const id = idFromSlug(slug);
  const found = id ? await getDetail(id) : null;
  if (!found) notFound();
  const mine = canEdit(found.listing, await getUser());
  if (!['active', 'sold', 'expired'].includes(found.listing.status) && !mine) notFound();
  return { ...found, mine };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { listing: l, card: c } = await load((await params).slug);
  const title = `${c.title} ${l.year}, ${formatPrice(l.price)}`;
  const facts = [c.mileage !== null && formatKm(c.mileage), `${c.engine} ${c.fuel}`.trim(), c.steering && `${c.steering} хүрд`, c.plate].filter(Boolean).join(', ').toLowerCase();
  const description = [facts && facts[0].toUpperCase() + facts.slice(1), c.place].filter(Boolean).join(', ');
  const images = l.photos[0] ? [{ url: absoluteUrl(shareImage(l.photos[0].src)), alt: c.title }] : [];
  return {
    title, description, alternates: { canonical: c.href },
    robots: l.status === 'active' ? undefined : { index: false },
    openGraph: { title, description, url: c.href, images, type: 'website', siteName: site.name },
    twitter: { card: 'summary_large_image' },
  };
}

const STATUS: Record<string, string> = {
  draft: 'Ноорог. Зөвхөн танд харагдаж байна.', pending: 'Шалгагдаж байна. Зөвшөөрсний дараа бусдад харагдана.',
  rejected: 'Энэ зарыг нийтлээгүй.', archived: 'Та энэ зарыг буулгасан байна.', expired: 'Зарын хугацаа дууссан.', sold: 'Энэ машин зарагдсан.',
};

export default async function CarPage({ params }: Props) {
  const { listing: l, dealer, card: c, mine } = await load((await params).slug);
  const live = l.status === 'active';
  const [similar, history] = await Promise.all([similarCars(l, 8), pricesOf(l.id)]);
  const notice = plateNotice(l);
  const market = l.market && l.price ? l.market : null;
  const main: [string, string][] = [
    ['Явсан', c.mileage === null ? '' : formatKm(c.mileage)], ['Хөдөлгүүр', engineText(c)], ['Хайрцаг', c.gearbox],
    ['Хөтлөгч', c.drive], ['Хүрд', c.steering], ['Дугаар', l.plateRegion ? `${labelOf(PLATE_REGIONS, l.plateRegion)}тай` : c.plate],
  ];
  const rows: [string, string][] = [
    ['Марк', l.makeName], ['Загвар', [l.modelName, l.series].filter(Boolean).join(' ')], ['Хувилбар', l.trim ?? ''],
    ['Үйлдвэрлэсэн он', String(l.year)], ['Орж ирсэн он', l.importYear ? String(l.importYear) : ''], ['Төрөл', labelOf(BODIES, l.body)],
    ['Мотор', formatEngine(l.engineCc)], ['Хөтлөгч', labelOf(DRIVES, l.drive)], ['Өнгө', labelOf(COLORS, l.color)], ['Салоны өнгө', labelOf(COLORS, l.interior)],
    ['Суудал', l.seats ? String(l.seats) : ''], ['Лизинг', l.leasing.map((x) => labelOf(LEASINGS, x)).join(', ')],
    ['Урьдчилгаа', l.downPercent ? `${l.downPercent}%-иас` : ''], ['Нийтэлсэн', l.publishedAt ? formatDate(l.publishedAt) : ''], ['Зарын дугаар', String(l.id)],
  ];
  const heart = 'min-h-11 flex-1 rounded-box border border-line bg-plate px-4 font-semibold hover:border-ink';

  return (
    <div className="wrap py-0 pb-10 sm:py-5">
      {live && !mine && <ViewBeacon id={l.id} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(c.title, l, dealer?.name ?? null) }} />
      {mine && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-box bg-brand-soft p-3 max-sm:mt-4">
          <b className="mr-auto">{live ? 'Таны зар. Бусдад харагдаж байна.' : STATUS[l.status]}{l.status === 'rejected' && l.rejectReason && ` ${l.rejectReason}`}</b>
          {l.source !== 'import' && l.status !== 'sold' && <ButtonLink href={`/zar-oruulah?id=${l.id}`} kind="plain">Засах</ButtonLink>}
          {live && !c.vip && <ButtonLink href={`/vip/${l.id}`} kind="vip">VIP болгох</ButtonLink>}
          <ButtonLink href="/minii" kind="plain">Миний зарууд</ButtonLink>
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_23.5rem]">
        <Gallery photos={l.photos.map((p) => p.src)} title={c.title} />

        <aside className="lg:row-span-2">
          <div className="grid gap-4 lg:sticky lg:top-21">
            <section className="lg:rounded-box lg:border lg:border-line lg:bg-plate lg:p-5">
              <div className="flex items-start gap-3">
                <h1 className="flex-1 text-[1.5rem]! leading-tight!">{c.title}{l.trim && <span className="text-muted"> {l.trim}</span>}</h1>
                {c.vip && <VipSign size={42} label="VIP зар" />}
                <Plate className="mt-0.5 text-base">{c.years}</Plate>
              </div>
              <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
                <span className="num text-[2rem] leading-none">{formatPrice(l.price)}</span>
                {c.oldPrice && <s className="text-base text-muted">{formatPrice(c.oldPrice)}</s>}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                {market && <RatingTag market={market} />}
                {l.negotiable && <Tag>Тохиролцоно</Tag>}{l.barter && <Tag>Бартер авна</Tag>}
                {c.monthly && <a href="#lizing"><Tag>Сард {formatPriceFull(Math.round(c.monthly.amount / 1000) * 1000)} орчим, {c.monthly.downPercent}% урьдчилгаатай</Tag></a>}
              </div>
              <p className="mt-3 text-muted">{c.place}{l.publishedAt && `, ${formatAgo(l.publishedAt)}`}</p>
              {live ? (
                <div className="mt-4 grid gap-2.5 max-lg:hidden"><PhoneButton id={l.id} className="w-full" /></div>
              ) : (
                <div className="mt-4 overflow-hidden rounded-box border border-line bg-plate">
                  {l.status === 'sold' && <span aria-hidden className="chequer block h-3" />}
                  <p className="p-4 font-semibold">{STATUS[l.status]}{similar.length > 0 && ' Доор ижил машинууд байна.'}</p>
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap gap-2.5"><FavoriteButton id={l.id} label className={heart} /><ShareButton title={`${c.title} ${l.year}`} path={c.href} /></div>
            </section>

            <section className="rounded-box border border-line bg-plate p-5 max-lg:hidden"><Seller dealer={dealer} name={c.seller.name} /></section>
            {live && (
              <section className="rounded-box bg-gravel p-5">
                <h2 className="text-xl!">Энэ машины талаар асуух уу?</h2>
                <p className="mt-1">Үнэ нь боломжийн юу, юуг шалгах вэ гэдгийг AI зөвлөх зарын мэдээлэлд тулгуурлан хэлж өгнө.</p>
                <ButtonLink href={`/zuvluh?listing=${l.id}`} kind="plain" className="mt-3 w-full"><MessageCircleQuestion aria-hidden className="size-5" />AI зөвлөхөөс асуух</ButtonLink>
              </section>
            )}
          </div>
        </aside>

        <div className="grid content-start gap-9">
          {notice && <p className="flex gap-3 rounded-box bg-brand-soft p-4"><CircleAlert aria-hidden className="mt-0.5 size-6 shrink-0" /><span>{notice} <Link href="/tuslamj#dugaar" className="link">Дэлгэрэнгүй</Link></span></p>}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-box border border-line bg-line sm:grid-cols-3">
            {main.map(([k, v]) => <div key={k} className="bg-plate px-4 py-3"><dt className="text-[.9375rem] text-muted">{k}</dt><dd className="text-lg leading-snug font-semibold">{v || 'Бичээгүй'}</dd></div>)}
          </dl>
          {l.description && <section><h2>Зарагчийн тайлбар</h2><p className="mt-3 max-w-prose whitespace-pre-line">{l.description}</p></section>}
          <section>
            <h2>Үзүүлэлт</h2>
            <dl className="mt-3 grid gap-x-10 sm:grid-cols-2">
              {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            </dl>
          </section>
          {l.features.length > 0 && <section><h2>Нэмэлт тоноглол</h2><ul className="mt-3 flex flex-wrap gap-2">{l.features.map((f) => <li key={f}><Tag className="px-3! py-1.5! text-base! ring-1 ring-line">{labelOf(FEATURES, f)}</Tag></li>)}</ul></section>}
          {market && <section><h2>Үнийн харьцуулалт</h2><div className="mt-3"><PriceCheck price={l.price} market={market} title={c.title} history={history} /></div></section>}
          {dealer?.loan && c.monthly && <section id="lizing"><h2>Лизингийн тооцоо</h2><div className="mt-3"><LoanCalculator price={l.price} loan={dealer.loan} seller={dealer.name} down={c.monthly.downPercent} /></div></section>}
          <section className="rounded-box border border-line bg-plate p-5 lg:hidden"><Seller dealer={dealer} name={c.seller.name} /></section>
          <section className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-t border-line pt-5">
            <p className="flex max-w-prose gap-3"><ShieldCheck aria-hidden className="mt-0.5 size-6 shrink-0" /><span>Машинаа биечлэн үзэхээс өмнө урьдчилгаа бүү шилжүүлээрэй. <Link href="/tuslamj#ayulgui" className="link">Авахаасаа өмнө юу шалгах вэ</Link></span></p>
            <ReportButton id={l.id} />
          </section>
        </div>
      </div>

      {similar.length > 0 && <section className="mt-12"><h2 className="mb-4">Ижил машинууд</h2><CardGrid cards={similar} /></section>}

      {live && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-plate px-4 pt-2.5 pb-[max(.625rem,env(safe-area-inset-bottom))] lg:hidden">
          <span className="min-w-0 flex-1"><b className="num block truncate text-xl leading-tight">{formatPrice(l.price)}</b><span className="block truncate text-sm text-muted">{c.title}, {l.year}</span></span>
          <PhoneButton id={l.id} />
        </div>
      )}
    </div>
  );
}

function Seller({ dealer, name }: { dealer: Awaited<ReturnType<typeof load>>['dealer']; name: string }) {
  if (!dealer) return <><p className="text-muted">Зарагч</p><p className="text-lg font-semibold">{name}</p><p className="text-muted">Хувь хүн</p></>;
  return (
    <>
      <p className="text-muted">Авто худалдаа</p>
      <Link href={`/hudaldaa/${dealer.slug}`} className="inline-flex items-center gap-1.5 text-lg font-semibold underline decoration-line underline-offset-4 hover:decoration-ink">{dealer.name}{dealer.verified && <BadgeCheck role="img" aria-label="Баталгаажсан" className="size-5 fill-brand" />}</Link>
      {dealer.address && <p className="mt-1 leading-snug">{dealer.address}</p>}
      {dealer.hours && <p className="text-muted">{dealer.hours}</p>}
    </>
  );
}

function jsonLd(title: string, l: Awaited<ReturnType<typeof load>>['listing'], seller: string | null): string {
  const url = absoluteUrl(`/zar/${l.id}`);
  const data = {
    '@context': 'https://schema.org', '@type': ['Product', 'Car'], name: `${title} ${l.year}`, url,
    image: l.photos.slice(0, 6).map((p) => absoluteUrl(photoUrl(p.src, 1600))), brand: { '@type': 'Brand', name: l.makeName }, model: l.modelName,
    vehicleModelDate: String(l.year), itemCondition: 'https://schema.org/UsedCondition', color: labelOf(COLORS, l.color) || undefined,
    mileageFromOdometer: l.mileage === null ? undefined : { '@type': 'QuantitativeValue', value: l.mileage, unitCode: 'KMT' },
    offers: l.price ? { '@type': 'Offer', price: l.price, priceCurrency: 'MNT', url, availability: `https://schema.org/${l.status === 'active' ? 'InStock' : 'SoldOut'}`, seller: seller ? { '@type': 'AutoDealer', name: seller } : undefined } : undefined,
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
