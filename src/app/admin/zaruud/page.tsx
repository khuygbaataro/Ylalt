import Link from 'next/link';
import { ActionButton, FormButton, type FieldSpec } from '@/components/admin/actions';
import { Box, Empty, Filter, Heading, Pager, query } from '@/components/admin/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Photo } from '@/components/ui/photo';
import { Plate, Tag } from '@/components/ui/signs';
import { LISTING_STATUSES, type Listing, type ListingStatus } from '@/db/schema';
import { formatDate, formatPrice } from '@/domain/format';
import { findListings, pageOf, staffPage } from '@/server/admin';
import { hrefOf, isVip, listingTitle } from '@/server/listings/card';
import { approve, giveVip, reject } from '../actions';

const STATUS: Record<ListingStatus, string> = {
  draft: 'Ноорог', pending: 'Хянаж буй', active: 'Идэвхтэй', sold: 'Зарагдсан', expired: 'Хугацаа дууссан', rejected: 'Татгалзсан', archived: 'Буулгасан',
};
const SOURCE = { web: 'Сайт', messenger: 'Messenger', import: 'Импорт', api: 'API' };
const TAKE_DOWN: FieldSpec[] = [{ name: 'note', label: 'Шалтгаан', type: 'textarea', hint: 'Зарын эзэн үүнийг харна' }];

export default async function ListingsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const u = await staffPage('/admin/zaruud');
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';
  const status = LISTING_STATUSES.find((s) => s === sp.status);
  const found = await findListings(u, { q, status, page: pageOf(sp.page) });
  return (
    <>
      <Heading title="Зарууд" />
      <form action="/admin/zaruud" role="search" className="flex gap-2">
        <Input type="search" name="q" defaultValue={q} aria-label="Зарын дугаар, утас эсвэл нэр" placeholder="Дугаар, утас, нэр" autoComplete="off" />
        {status && <input type="hidden" name="status" value={status} />}
        <Button type="submit">Хайх</Button>
      </form>
      <div className="mt-3">
        <Filter label="Төлөв" items={[undefined, ...LISTING_STATUSES].map((s) => ({
          href: query('/admin/zaruud', { q, status: s }), label: s ? STATUS[s] : 'Бүгд', on: s === status,
        }))} />
      </div>
      <p className="mt-3 mb-3 text-muted">{found.total} зар</p>
      {found.rows.length
        ? <ul className="grid grid-cols-1 gap-2.5">{found.rows.map((l) => <li key={l.id}><Row l={l} admin={u.role === 'admin'} /></li>)}</ul>
        : <Empty>Тохирох зар алга. Хайлтаа өөрчлөх эсвэл төлөвийг «Бүгд» болгоод үзнэ үү.</Empty>}
      <Pager {...found} href={(page) => query('/admin/zaruud', { q, status, page })} />
    </>
  );
}

function Row({ l, admin }: { l: Listing; admin: boolean }) {
  const vip = isVip(l);
  return (
    <Box>
      <div className="flex flex-wrap items-start gap-3">
        <Photo src={l.photos[0]?.src} alt="" sizes="6rem" className="aspect-4/3 w-24 shrink-0 rounded-plate" />
        <div className="min-w-0 flex-1">
          <p className="leading-snug font-semibold"><Link href={hrefOf(l)} className="hover:underline">{listingTitle(l)}</Link> <Plate>{l.year}</Plate></p>
          <p className="num text-xl">{formatPrice(l.price)}</p>
          <p className="truncate text-[.9375rem] text-muted">№{l.id}, {l.contactName || 'Нэргүй'}, {SOURCE[l.source]}</p>
          <p className="mt-1 flex flex-wrap gap-1.5">
            <Tag tone={l.status === 'active' ? 'good' : l.status === 'rejected' ? 'bad' : 'plain'}>{STATUS[l.status]}</Tag>
            {vip && <Tag tone="vip">VIP, {formatDate(l.vipUntil!)} хүртэл</Tag>}
          </p>
          {l.rejectReason && <p className="mt-1 break-words text-stop">{l.rejectReason}</p>}
        </div>
        <Actions l={l} admin={admin} />
      </div>
    </Box>
  );
}

function Actions({ l, admin }: { l: Listing; admin: boolean }) {
  if (l.status === 'draft' || l.status === 'archived') return null;
  return (
    <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
      {l.status === 'pending' && <ActionButton label="Зөвшөөрөх" kind="main" action={approve.bind(null, l.id)} done="Зар нийтлэгдлээ." />}
      {l.status === 'rejected' && (
        <ActionButton label="Сэргээх" action={approve.bind(null, l.id)} done="Зарыг сэргээлээ."
          ask={{ title: 'Зарыг сэргээх үү?', text: `№${l.id} зар дахин нийтэд харагдана.`, yes: 'Сэргээх' }} />
      )}
      {admin && l.status === 'active' && (
        <FormButton label="VIP өгөх" title={`№${l.id} зарт VIP өгөх`} id={`vip-${l.id}`} action={giveVip.bind(null, l.id)} submit="VIP өгөх" kind="vip" done="VIP өглөө."
          note={<p>Төлбөр авахгүй. Facebook-ийн дүн бичвэл тэр мөнгийг сайтын зарын данснаас зарцуулна.</p>}
          fields={[
            { name: 'days', label: 'Хэдэн хоног', type: 'number', value: 7, hint: '1-ээс 60 хүртэл' },
            { name: 'adBudget', label: 'Facebook-ийн зарын дүн, ₮', type: 'number', value: 0, hint: '0 бол зөвхөн сайт дээр VIP болно' },
          ]} />
      )}
      {l.status !== 'rejected' && (
        <FormButton label="Буулгах" title={`№${l.id} зарыг буулгах`} id={`take-${l.id}`} action={reject.bind(null, l.id)} fields={TAKE_DOWN}
          submit="Зарыг буулгах" kind="stop" done="Зарыг буулгаж, эзэнд нь мэдэгдлээ." />
      )}
    </div>
  );
}
