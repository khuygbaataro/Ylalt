import Link from 'next/link';
import { ActionButton, FormButton, type FieldSpec } from '@/components/admin/actions';
import { Box, Empty, Heading, Pager, query } from '@/components/admin/parts';
import { Photo } from '@/components/ui/photo';
import { Plate, Tag } from '@/components/ui/signs';
import { formatAgo, formatKm, formatPrice } from '@/domain/format';
import { FLAG_LABELS, type Flag } from '@/domain/listing-input';
import { labelOf, REPORT_REASONS } from '@/domain/options';
import { openReports, pageOf, pendingListings, phoneText, staffPage, type ReportGroup, type ReviewItem } from '@/server/admin';
import { hrefOf, listingTitle } from '@/server/listings/card';
import { approve, reject, resolveReports } from './actions';

const REASONS = [
  'Зураг машинтайгаа таарахгүй байна', 'Үнэ худал эсвэл сэжигтэй байна', 'Урьдчилгаа нэхсэн эсвэл луйврын шинжтэй байна',
  'Мэдээлэл дутуу эсвэл буруу байна', 'Давхардсан зар байна', 'Машины зар биш байна',
];
const REJECT: FieldSpec[] = [
  { name: 'preset', label: 'Шалтгаан', type: 'select', options: [...REASONS.map((r) => ({ value: r, label: r })), { value: '', label: 'Бусад (доор бичнэ)' }] },
  { name: 'note', label: 'Нэмэлт тайлбар', type: 'textarea', hint: 'Зарын эзэн үүнийг харна' },
];
const STATUS: Record<string, string> = {
  active: 'Идэвхтэй', pending: 'Хянаж буй', sold: 'Зарагдсан', expired: 'Хугацаа дууссан', rejected: 'Татгалзсан', archived: 'Буулгасан',
};

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const u = await staffPage('/admin');
  const page = pageOf((await searchParams).page);
  const [queue, reports] = await Promise.all([pendingListings(u, page), openReports(u)]);
  return (
    <>
      <Heading title="Хянах">Автомат шалгалтад зогссон зар ба хэрэглэгчдийн гомдол.</Heading>
      <section aria-labelledby="pending">
        <h2 id="pending" className="mb-3">Хүлээж буй зар: {queue.total}</h2>
        {queue.rows.length
          ? <ul className="grid grid-cols-1 gap-3">{queue.rows.map((item) => <li key={item.listing.id}><Review item={item} /></li>)}</ul>
          : <Empty>Хянах зар алга. Шалгалтад зогссон зар гарвал энд харагдана.</Empty>}
        <Pager {...queue} href={(p) => query('/admin', { page: p })} />
      </section>
      <section aria-labelledby="reports" className="mt-9">
        <h2 id="reports" className="mb-3">Гомдол: {reports.length}</h2>
        {reports.length
          ? <ul className="grid grid-cols-1 gap-3">{reports.map((g) => <li key={g.listing.id}><Report group={g} /></li>)}</ul>
          : <Empty>Шийдээгүй гомдол алга.</Empty>}
      </section>
    </>
  );
}

function Review({ item: { listing: l, ownerBanned, similar } }: { item: ReviewItem }) {
  const title = `${listingTitle(l)}, ${l.year}`;
  return (
    <Box>
      <article className="grid gap-3 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-4">
        <ul aria-label="Зураг" className="no-bar flex gap-1.5 overflow-x-auto md:grid md:grid-cols-3 md:content-start md:overflow-visible">
          {(l.photos.length ? l.photos.slice(0, 7) : [undefined]).map((p, i) => (
            <li key={p?.src ?? 'none'} className={`shrink-0 overflow-hidden rounded-plate ${i ? 'w-24 md:w-auto' : 'w-48 md:col-span-3 md:w-auto'}`}>
              <Photo src={p?.src} alt={`${title}, зураг ${i + 1}`} sizes="(min-width: 768px) 15rem, 12rem" className="aspect-4/3 size-full" />
            </li>
          ))}
        </ul>
        <div className="min-w-0">
          <h3><Link href={hrefOf(l)} className="hover:underline">{title}</Link></h3>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="num text-2xl">{formatPrice(l.price)}</span>
            {l.market
              ? <span className="text-muted">Зах зээл {formatPrice(l.market.median)} ({l.market.count} машинаар){l.market.diffPercent !== null && `, ${l.market.diffPercent > 0 ? '+' : ''}${l.market.diffPercent}%`}</span>
              : <span className="text-muted">Зах зээлийн үнэ гаргахад машин хүрэлцэхгүй</span>}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-[.9375rem] text-muted">
            <span>№{l.id}</span><span>{l.contactName || 'Нэргүй'}</span><span>{phoneText(l.phone)}</span>
            {l.mileage !== null && <span>{formatKm(l.mileage)}</span>}<span>{formatAgo(l.updatedAt)}</span>
          </p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            {l.flags.map((f) => <Tag key={f} tone="bad">{FLAG_LABELS[f as Flag] ?? f}</Tag>)}
            {ownerBanned && <Tag tone="bad">Эзэн нь хориглогдсон</Tag>}
          </p>
          {l.rejectReason && <p className="mt-1.5 break-words">Өмнө татгалзсан шалтгаан: {l.rejectReason}</p>}
          {l.description && <p className="mt-2 line-clamp-4 break-words whitespace-pre-line">{l.description}</p>}
          {similar.length > 0 && (
            <div className="mt-3 border-t border-line pt-2.5">
              <p className="font-semibold">Адил шинжтэй бусад зар</p>
              <ul>
                {similar.map((s) => (
                  <li key={s.id}>
                    <Link href={hrefOf(s)} className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 py-1 hover:underline">
                      <span>№{s.id} {listingTitle(s)}</span><Plate>{s.year}</Plate><span className="num">{formatPrice(s.price)}</span>
                      <span className="text-muted">{STATUS[s.status]}</span>
                      <Tag>{s.why.map((w) => (w === 'photo' ? 'ижил зураг' : 'ижил утас')).join(', ')}</Tag>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <ActionButton label="Зөвшөөрөх" kind="main" action={approve.bind(null, l.id)} done="Зар нийтлэгдлээ." />
            <FormButton label="Татгалзах" title="Зарыг татгалзах" id={`reject-${l.id}`} action={reject.bind(null, l.id)} fields={REJECT}
              submit="Татгалзах" kind="stop" done="Татгалзаж, эзэнд нь мэдэгдлээ." />
          </div>
        </div>
      </article>
    </Box>
  );
}

function Report({ group: { listing: l, items } }: { group: ReportGroup }) {
  return (
    <Box>
      <article className="flex gap-3">
        <Photo src={l.photos[0]?.src} alt="" sizes="6rem" className="aspect-4/3 w-24 shrink-0 self-start rounded-plate" />
        <div className="min-w-0 flex-1">
          <h3><Link href={hrefOf(l)} className="hover:underline">{listingTitle(l)}, {l.year}</Link></h3>
          <p className="text-[.9375rem] text-muted">№{l.id}, {formatPrice(l.price)}, {STATUS[l.status]}</p>
          <ul className="mt-2 grid gap-1.5">
            {items.map((r) => (
              <li key={r.id} className="break-words">
                <b>{labelOf(REPORT_REASONS, r.reason)}</b> <span className="text-[.9375rem] text-muted">{formatAgo(r.createdAt)}</span>
                {r.note && <p>{r.note}</p>}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <ActionButton label="Зөрчилгүй" action={resolveReports.bind(null, l.id)} done="Гомдлыг хаалаа." />
            {(l.status === 'active' || l.status === 'pending') && (
              <FormButton label="Буулгах" title="Зарыг буулгах" id={`take-${l.id}`} action={reject.bind(null, l.id)} fields={REJECT}
                submit="Зарыг буулгах" kind="stop" done="Зарыг буулгаж, эзэнд нь мэдэгдлээ." />
            )}
          </div>
        </div>
      </article>
    </Box>
  );
}
