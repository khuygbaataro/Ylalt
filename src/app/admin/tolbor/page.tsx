import Link from 'next/link';
import { ActionButton, FormButton } from '@/components/admin/actions';
import { Box, Empty, Filter, Heading, Pager, query } from '@/components/admin/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Tag } from '@/components/ui/signs';
import { ORDER_STATUSES, type OrderStatus, type PayMethod } from '@/db/schema';
import { formatDateTime, formatPriceFull } from '@/domain/format';
import { adminPage, findOrders, pageOf, type OrderRow } from '@/server/admin';
import { hrefOf, listingTitle } from '@/server/listings/card';
import { bankPaid, dropOrder, refund } from '../actions';

const STATUS: Record<OrderStatus, string> = { pending: 'Хүлээж буй', paid: 'Төлсөн', cancelled: 'Цуцалсан', refunded: 'Буцаасан' };
const METHOD: Record<PayMethod, string> = { qpay: 'QPay', bank: 'Банкны шилжүүлэг', test: 'Туршилтын төлбөр' };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const u = await adminPage('/admin/tolbor');
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';
  const status = ORDER_STATUSES.find((s) => s === sp.status);
  const found = await findOrders(u, { q, status, page: pageOf(sp.page) });
  return (
    <>
      <Heading title="Төлбөр">VIP захиалгууд. Банкны шилжүүлгийг хуулгаас шалгаад энд баталгаажуулна.</Heading>
      <form action="/admin/tolbor" role="search" className="flex gap-2">
        <Input type="search" name="q" defaultValue={q} aria-label="Гүйлгээний утга" placeholder="Гүйлгээний утга: YL..." autoComplete="off" />
        {status && <input type="hidden" name="status" value={status} />}
        <Button type="submit">Хайх</Button>
      </form>
      <div className="mt-3">
        <Filter label="Төлөв" items={[undefined, ...ORDER_STATUSES].map((s) => ({
          href: query('/admin/tolbor', { q, status: s }), label: s ? STATUS[s] : 'Бүгд', on: s === status,
        }))} />
      </div>
      <p className="my-3 text-muted">{found.total} захиалга</p>
      {found.rows.length
        ? <ul className="grid grid-cols-1 gap-2.5">{found.rows.map((r) => <li key={r.order.id}><Row r={r} /></li>)}</ul>
        : <Empty>Захиалга алга. Хэрэглэгч VIP захиалахад энд гарна.</Empty>}
      <Pager {...found} href={(page) => query('/admin/tolbor', { q, status, page })} />
    </>
  );
}

function Row({ r: { order: o, buyer, make, model, series, year } }: { r: OrderRow }) {
  const car = make && model && year ? { id: o.listingId!, makeName: make, modelName: model, series, year } : null;
  return (
    <Box>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <b className="num text-xl">{o.code}</b>
            <Tag tone={o.status === 'paid' ? 'good' : o.status === 'refunded' ? 'bad' : 'plain'}>{STATUS[o.status]}</Tag>
            {o.method === 'test' && <Tag>Туршилт, мөнгө ороогүй</Tag>}
          </p>
          <p className="num text-2xl">{formatPriceFull(o.amount)}</p>
          <p>{car ? <Link href={hrefOf(car)} className="underline underline-offset-4">№{car.id} {listingTitle(car)}, {car.year}</Link> : 'Зар нь устсан'}</p>
          <p className="flex flex-wrap gap-x-3 text-[.9375rem] text-muted">
            <span>{buyer ?? 'Бүртгэл устсан'}</span><span>{o.days} хоног, зарт {formatPriceFull(o.adBudget)}</span><span>{METHOD[o.method]}</span>
            <span>{o.paidAt ? `Төлсөн ${formatDateTime(o.paidAt)}` : formatDateTime(o.createdAt)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {o.status === 'pending' && o.method === 'bank' && (
            <FormButton label="Баталгаажуулах" title={`${o.code}: шилжүүлэг орсон уу?`} id={`bank-${o.id}`} look={{ kind: 'main' }} action={bankPaid.bind(null, o.id)}
              submit="Төлбөрийг баталгаажуулах" done="Төлбөрийг баталгаажууллаа. VIP эхэллээ."
              note={<p>Банкны хуулгаас <b>{formatPriceFull(o.amount)}</b> орсныг шалгана уу. Баталгаажуулмагц VIP эхэлж, Facebook-ийн зар дараалалд орно.</p>}
              fields={[{ name: 'reference', label: 'Банкны гүйлгээний дугаар', hint: 'Нэг гүйлгээг хоёр захиалгад тооцохгүй' }]} />
          )}
          {o.status === 'pending' && (
            <ActionButton label="Цуцлах" action={dropOrder.bind(null, o.id)} done="Захиалгыг цуцаллаа."
              ask={{ title: `${o.code} захиалгыг цуцлах уу?`, text: 'Хэрэглэгч VIP авах бол шинээр захиална.', yes: 'Захиалгыг цуцлах' }} />
          )}
          {o.status === 'paid' && (
            <FormButton label="Буцаалт тэмдэглэх" title={`${o.code}: мөнгө буцаасан`} id={`refund-${o.id}`} action={refund.bind(null, o.id)}
              submit="Буцаасан гэж тэмдэглэх" kind="stop" done="Буцаалтыг тэмдэглэлээ."
              note={<p>Сайт мөнгө шилжүүлэхгүй: <b>{formatPriceFull(o.amount)}</b>-ийг банк эсвэл QPay-ээр өөрөө буцаасны дараа тэмдэглэнэ. Үлдсэн VIP хоног, Facebook зар зогсоно.</p>}
              fields={[{ name: 'note', label: 'Хэзээ, яаж буцаасан', type: 'textarea' }]} />
          )}
        </div>
      </div>
    </Box>
  );
}
