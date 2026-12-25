import { CircleCheck } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import type { ReactNode } from 'react';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { boostState } from '@/components/vip/boost-report';
import { CancelPayButton, CheckPayButton, CopyRow, PaidWatcher, TestPayButton } from '@/components/vip/pay';
import { site } from '@/config/site';
import type { Listing, Order } from '@/db/schema';
import { formatDate, formatPhone, formatPriceFull } from '@/domain/format';
import { boostsOf } from '@/server/boost';
import { AppError } from '@/server/errors';
import { hasVipDays, hrefOf, isVip, listingTitle, vipNote } from '@/server/listings/card';
import { getListing } from '@/server/listings/service';
import { orderFor, vipStarted } from '@/server/orders';
import { requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Төлбөр', robots: { index: false } };

export default async function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const raw = (await params).orderId;
  const u = await requireUser(`/tolbor/${raw}`);
  const order = await orderFor(u, /^\d{1,12}$/.test(raw) ? Number(raw) : 0).catch((e: unknown) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const listing = order.listingId ? await getListing(order.listingId) : null;
  const TITLE = { pending: 'Төлбөр төлөх', paid: 'Төлбөр орлоо', cancelled: 'Захиалга цуцлагдсан', refunded: 'Мөнгийг буцаасан' } as const;
  return (
    <div className="wrap max-w-xl! py-6 sm:py-9">
      <h1 className="flex items-center gap-2.5">{order.status === 'paid' && <CircleCheck aria-hidden className="size-9 shrink-0 text-good" />}{TITLE[order.status]}</h1>
      <Summary order={order} listing={listing} />
      <div className="mt-6">
        {order.status === 'pending' && (order.method === 'qpay' ? <Qpay order={order} /> : order.method === 'bank' ? <Bank order={order} /> : <Test order={order} />)}
        {order.status === 'paid' && <Paid order={order} listing={listing} />}
        {order.status === 'cancelled' && (
          <Closed listing={listing}>Мөнгө хасагдаагүй. VIP авах бол дахин захиална уу.</Closed>
        )}
        {order.status === 'refunded' && <Closed listing={listing}>{formatPriceFull(order.amount)}-ийг буцаасан гэж тэмдэглэсэн. Дансанд тань ороогүй бол бидэнтэй холбогдоно уу.</Closed>}
      </div>
    </div>
  );
}

function Summary({ order, listing }: { order: Order; listing: Listing | null }) {
  const rows: [string, string][] = [
    ['Зар', listing ? `${listingTitle(listing)}, ${listing.year}` : 'Устсан зар'], ['VIP', `${order.days} хоног`],
    ...(order.adBudget ? [['Facebook-ийн зард', formatPriceFull(order.adBudget)], ['Манай үйлчилгээ', formatPriceFull(order.amount - order.adBudget)]] as [string, string][] : []),
  ];
  return (
    <dl className="mt-5 rounded-box border border-line bg-plate px-4 py-2">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line py-2"><dt className="font-semibold">Нийт</dt><dd className="num text-2xl leading-none">{formatPriceFull(order.amount)}</dd></div>
    </dl>
  );
}

async function Qpay({ order }: { order: Order }) {
  if (!order.qrText) return <div className="grid gap-4"><p>QPay-ийн QR бэлдэж байна. Хэдэн секундын дараа гарч ирнэ.</p><PaidWatcher /><CancelPayButton orderId={order.id} /></div>;
  const src = order.qrImage ? `data:image/png;base64,${order.qrImage}` : await QRCode.toDataURL(order.qrText, { margin: 1, width: 480 });
  const qr = (
    <img src={src} alt="QPay төлбөрийн QR код" width={256} height={256} className="mx-auto size-64 rounded-box border border-line bg-white p-2" />
  );
  return (
    <div className="grid gap-5">
      <PaidWatcher />
      <div className="max-sm:hidden"><p className="mb-3">Утасныхаа банкны апп эсвэл QPay-аар уншуулна уу.</p>{qr}</div>
      <div className="grid gap-4 sm:hidden">
        <p>Банкны аппаа сонгоно уу. Төлсний дараа энэ хуудас руу буцаж ирээрэй.</p>
        <ul className="grid grid-cols-2 gap-2">
          {order.payLinks.map((p) => <li key={p.link}><a href={p.link} className={buttonClass({ kind: 'plain' }, 'w-full whitespace-normal! py-2 text-center leading-tight')}>{p.description || p.name}</a></li>)}
        </ul>
        <details className="rounded-box border border-line bg-plate p-4"><summary className="min-h-7 font-semibold">QR код харах</summary><div className="mt-3">{qr}</div></details>
      </div>
      <CheckPayButton orderId={order.id} />
      <div className="text-center"><CancelPayButton orderId={order.id} /></div>
    </div>
  );
}

function Bank({ order }: { order: Order }) {
  return (
    <div className="grid gap-5">
      <p>Доорх данс руу шилжүүлнэ үү. Гүйлгээний утгыг яг хуулж бичвэл захиалгыг тань хурдан олно.</p>
      <dl className="rounded-box border border-line bg-plate px-4 py-1">
        <CopyRow label="Банк" value={process.env.BANK_NAME ?? ''} />
        <CopyRow label="Данс" value={process.env.BANK_ACCOUNT ?? ''} />
        <CopyRow label="Хүлээн авагч" value={process.env.BANK_OWNER ?? ''} />
        <CopyRow label="Дүн" value={formatPriceFull(order.amount)} copy={String(order.amount)} />
        <CopyRow label="Гүйлгээний утга" value={order.code} />
      </dl>
      <p>Мөнгө орсныг бид гараар шалгадаг. Баталгаажмагц VIP эхэлж, «Миний зарууд» хэсэгт мэдэгдэл ирнэ.</p>
      <div className="flex flex-wrap gap-2.5"><ButtonLink href="/minii" kind="plain">Миний зарууд</ButtonLink><CancelPayButton orderId={order.id} /></div>
    </div>
  );
}

function Test({ order }: { order: Order }) {
  return (
    <div className="grid gap-4 rounded-box bg-brand-soft p-4">
      <p><b>Туршилтын горим.</b> Мөнгө хөдлөхгүй. Дарвал захиалга төлөгдсөн болж, VIP эхэлнэ.</p>
      <TestPayButton orderId={order.id} />
      <div className="text-center"><CancelPayButton orderId={order.id} /></div>
    </div>
  );
}

async function Paid({ order, listing }: { order: Order; listing: Listing | null }) {
  if (!listing || !(await vipStarted(order.id))) {
    return (
      <div className="grid justify-items-start gap-4">
        <p>Төлбөр орсон ч зар идэвхгүй байсан тул VIP эхлээгүй. Мөнгөө буцааж авах, эсвэл өөр зард шилжүүлэх бол бидэнтэй холбогдоно уу. Захиалгын дугаар: <b>{order.code}</b></p>
        {site.supportPhone && <a href={`tel:${site.supportPhone}`} className={buttonClass()}>{formatPhone(site.supportPhone)}</a>}
        <ButtonLink href="/minii" kind="plain">Миний зарууд</ButtonLink>
      </div>
    );
  }
  const boost = (await boostsOf(listing.id)).find((x) => x.boost.orderId === order.id)?.boost;
  const state = boost && boostState(boost);
  const facts: ReactNode[] = [
    isVip(listing) ? <>Сайт дээр <b>{formatDate(listing.vipUntil!)}</b> хүртэл «VIP» тэмдэгтэй байрлана.</>
      : hasVipDays(listing) ? `Зар одоо сайт дээр харагдахгүй байна. ${vipNote(listing)}` : 'Сайт дээрх VIP хугацаа дууссан.',
    state ? (state.text || `Facebook зар: ${state.label}`) : 'Энэ багцад Facebook-ийн зар ороогүй.',
    'Хэдэн хүн үзэж, утас харсныг тайлангаас өдөр бүр хараарай.',
  ];
  return (
    <div className="grid gap-5">
      {order.method === 'test' && <p><b>Туршилтын төлбөр.</b> Мөнгө хөдлөөгүй.</p>}
      <ul className="grid list-disc gap-2 pl-5">{facts.map((s, i) => <li key={i}>{s}</li>)}</ul>
      <div className="flex flex-wrap gap-2.5"><ButtonLink href={`/vip/${listing.id}`}>Тайлан харах</ButtonLink><ButtonLink href={hrefOf(listing)} kind="plain">Зараа харах</ButtonLink></div>
    </div>
  );
}

function Closed({ listing, children }: { listing: Listing | null; children: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-4">
      <p>{children}</p>
      <div className="flex flex-wrap gap-2.5">{listing?.status === 'active' && <ButtonLink href={`/vip/${listing.id}`}>Багц сонгох</ButtonLink>}<ButtonLink href="/minii" kind="plain">Миний зарууд</ButtonLink></div>
    </div>
  );
}
