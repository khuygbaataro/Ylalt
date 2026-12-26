import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Photo } from '@/components/ui/photo';
import { ButtonLink } from '@/components/ui/button';
import { Tag, VipSign } from '@/components/ui/signs';
import { AdPreview } from '@/components/vip/ad-preview';
import { BoostReport } from '@/components/vip/boost-report';
import { VipPlans } from '@/components/vip/plans';
import { hasContact, site } from '@/config/site';
import { formatDate, formatPhone, formatPrice } from '@/domain/format';
import { adText, budgetOf } from '@/server/boost/ad';
import { adsOpen, boostMode } from '@/server/boost';
import { hrefOf, isVip, listingTitle, vipNote } from '@/server/listings/card';
import { canEdit, getListing } from '@/server/listings/service';
import { payMethods, VIP_MIN_PHOTOS, vipOffers } from '@/server/orders';
import { requireUser } from '@/server/session';
import { getSetting } from '@/server/settings';

export const metadata: Metadata = { title: 'VIP зар', robots: { index: false } };

const NOT_LIVE: Record<string, string> = {
  draft: 'Энэ зар ноорог байна. Нийтэлсний дараа VIP болгоорой.', pending: 'Энэ зарыг шалгаж байна. Зөвшөөрсний дараа VIP болгож болно.',
  rejected: 'Энэ зарыг нийтлээгүй. Засаад дахин нийтлээрэй.', sold: 'Энэ машин зарагдсан.', expired: 'Зарын хугацаа дууссан. Дахин нийтэлсний дараа VIP болгоорой.',
  archived: 'Зар буулгасан байна. Дахин нийтэлсний дараа VIP болгоорой.',
};

export default async function VipPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const id = /^\d{1,12}$/.test(raw) ? Number(raw) : 0;
  const u = await requireUser(`/vip/${raw}`);
  const l = id ? await getListing(id) : null;
  if (!l || !canEdit(l, u)) notFound();

  const vip = isVip(l);
  const live = l.status === 'active';
  const [plans, open, { usdRate }] = await Promise.all([vipOffers(), adsOpen(), getSetting('boost')]);
  const onFacebook = open && plans.some((p) => p.adBudget > 0);
  const methods = payMethods();
  const few = l.photos.length < VIP_MIN_PHOTOS;
  return (
    <div className="wrap max-w-5xl! py-6 sm:py-9">
      <div className="flex items-center gap-3"><VipSign size={52} /><h1>{vip || (l.vipUntil && !live) ? 'VIP зарын үр дүн' : 'Зараа VIP болгох'}</h1></div>
      <div className="mt-5 flex items-center gap-4 rounded-box border border-line bg-plate p-3">
        <Link href={hrefOf(l)} tabIndex={-1} className="shrink-0 overflow-hidden rounded-plate"><Photo src={l.photos[0]?.src} alt="" sizes="7rem" className="aspect-4/3 w-28" /></Link>
        <div className="min-w-0">
          <p className="leading-snug font-medium"><Link href={hrefOf(l)} className="hover:underline">{listingTitle(l)}, {l.year}</Link></p>
          <p className="num text-xl">{formatPrice(l.price)}</p>
          {vip && <Tag tone="vip">VIP, {formatDate(l.vipUntil!)} хүртэл</Tag>}
        </div>
      </div>

      {!vip && l.vipUntil && <p className="mt-5">{vipNote(l)}</p>}
      {l.vipUntil && <div className="mt-7"><BoostReport listingId={l.id} since={l.createdAt} /></div>}
      {!live ? (
        <div className="mt-6 grid justify-items-start gap-3"><p>{NOT_LIVE[l.status]}</p><ButtonLink href="/minii">Миний зарууд</ButtonLink></div>
      ) : (
        <div className="mt-7 grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <section className="grid gap-5">
            <h2>{vip ? 'VIP хугацаагаа сунгах' : 'Хэдэн хоног?'}</h2>
            {few && (
              <div className="rounded-box bg-brand-soft p-4">
                <p>VIP зард {VIP_MIN_PHOTOS}-аас доошгүй зураг хэрэгтэй. Одоо {l.photos.length} байна.</p>
                <ButtonLink href={`/zar-oruulah?id=${l.id}`} className="mt-3">Зураг нэмэх</ButtonLink>
              </div>
            )}
            {!onFacebook ? (
              <p className="rounded-box bg-brand-soft p-4">Facebook түгээлт одоогоор нээгдээгүй. VIP зөвхөн манай сайт дээр ажиллах тул Facebook-ийн зардлыг үнээс хассан.</p>
            ) : boostMode() !== 'live' && (
              <p className="rounded-box bg-brand-soft p-4">Туршилтын горим. Facebook руу зар явахгүй, мөнгө зарцуулахгүй. Бүх алхмыг бүтнээр нь туршиж болно.</p>
            )}
            <VipPlans listingId={l.id} methods={methods} blocked={few} plans={plans.map((p) => ({
              id: p.id, name: p.name, days: p.days, price: p.price, adBudget: p.adBudget, adDays: budgetOf(p.adBudget, p.days, usdRate).runDays,
            }))} />
            {!methods.length && (
              <p className="rounded-box border border-line bg-plate p-4">
                Төлбөр хараахан нээгдээгүй. {hasContact ? 'VIP болгох бол бидэнтэй холбогдоно уу.' : 'Нээгдмэгц эндээс төлөөд VIP болгоно.'}
                {site.supportPhone && <> <a href={`tel:${site.supportPhone}`} className="link">{formatPhone(site.supportPhone)}</a></>}
                {site.supportEmail && <> <a href={`mailto:${site.supportEmail}`} className="link">{site.supportEmail}</a></>}
              </p>
            )}
          </section>
          <section className="grid gap-6">
            <div>
              <h2 className="text-xl!">VIP зар юугаараа ялгаатай вэ?</h2>
              <ul className="mt-2 grid list-disc gap-1.5 pl-5">
                <li>Манай сайтад «VIP» тэмдэгтэй, тусдаа байрлана.</li>
                {onFacebook && <li>Facebook дээр зар болж түгээгдэнэ. Дарсан хүн зөвхөн таны машины хуудсанд орно.</li>}
                <li>Хэдэн хүн үзэж, утас харсныг өдөр бүр эндээс харна.</li>
              </ul>
              <p className="mt-3 text-[.9375rem] text-muted">Хэдэн хүнд хүрэх, хэзээ зарагдахыг урьдчилж хэлэх боломжгүй.{onFacebook && ' Машин эрт зарагдвал Facebook-т зарцуулаагүй үлдсэн дүнг буцааж авах хүсэлт гаргаж болно.'} <Link href="/nuhtsul" className="underline underline-offset-4">Нөхцөл</Link></p>
            </div>
            {onFacebook && <AdPreview text={adText(l)} photo={l.photos[0]?.src} />}
          </section>
        </div>
      )}
    </div>
  );
}
