import Link from 'next/link';
import { ActionButton } from '@/components/admin/actions';
import { Box, Empty, Filter, Heading, Pager, query } from '@/components/admin/parts';
import { Tag } from '@/components/ui/signs';
import { BOOST_STATUSES, type BoostStatus } from '@/db/schema';
import { formatDateTime, formatNumber, formatPriceFull } from '@/domain/format';
import { findBoosts, pageOf, redact, staffPage, type BoostRow } from '@/server/admin';
import { boostMode, monthSpend, type BoostMode } from '@/server/boost';
import { hrefOf, listingTitle } from '@/server/listings/card';
import { getSetting } from '@/server/settings';
import { haltBoost, rerunBoost } from '../actions';

const STATUS: Record<BoostStatus, string> = {
  queued: 'Дараалалд', dry_run: 'Туршилт', active: 'Явж байна', paused: 'Зогссон', completed: 'Дууссан', failed: 'Явсангүй',
};
const MODE: Record<BoostMode, [string, string]> = {
  off: ['Унтраалттай', 'Шинэ зар явахгүй.'],
  dry_run: ['Туршилтын горим', 'Facebook руу юу ч илгээхгүй, мөнгө зарцуулахгүй. Илгээх байсан хүсэлтийг доор харуулна.'],
  live: ['Жинхэнэ горим', 'Зар Facebook дээр явж, мөнгө зарцуулна.'],
};

export default async function FacebookPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const u = await staffPage('/admin/facebook');
  const sp = await searchParams;
  const status = BOOST_STATUSES.find((s) => s === sp.status);
  const [found, month, { enabled }] = await Promise.all([findBoosts(u, { status, page: pageOf(sp.page) }), monthSpend(), getSetting('boost')]);
  const mode = boostMode();
  const [modeName, modeText] = MODE[mode];
  const share = month.cap ? Math.min(100, Math.round((month.planned / month.cap) * 100)) : 100;
  return (
    <>
      <Heading title="Facebook">VIP зарын Facebook түгээлт.</Heading>
      <Box>
        <p className="flex flex-wrap items-center gap-2"><Tag tone={mode === 'live' ? 'good' : 'plain'}>{modeName}</Tag>{!enabled && <Tag tone="bad">Тохиргоонд зогсоосон</Tag>}</p>
        <p className="mt-2">{modeText}</p>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-3">
          <Figure label={mode === 'live' ? 'Энэ сард захиалсан' : 'Энэ сард (туршилтын дүнтэй)'} value={formatPriceFull(month.planned)} />
          <Figure label="Зарцуулсан" value={formatPriceFull(month.spent)} />
          <Figure label="Сарын дээд дүн" value={formatPriceFull(month.cap)} />
        </dl>
        <div role="meter" aria-label="Сарын дээд дүнгийн ашиглалт" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className="mt-3 h-3 rounded-full border border-line">
          <div className="h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
        </div>
      </Box>

      <div className="mt-4">
        <Filter label="Төлөв" items={[undefined, ...BOOST_STATUSES].map((s) => ({
          href: query('/admin/facebook', { status: s }), label: s ? STATUS[s] : 'Бүгд', on: s === status,
        }))} />
      </div>
      <p className="my-3 text-muted">{found.total} зар</p>
      {found.rows.length
        ? <ul className="grid grid-cols-1 gap-2.5">{found.rows.map((r) => <li key={r.boost.id}><Row r={r} admin={u.role === 'admin'} /></li>)}</ul>
        : <Empty>Facebook зар алга. VIP захиалга төлөгдөхөд энд гарна.</Empty>}
      <Pager {...found} href={(page) => query('/admin/facebook', { status, page })} />
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[.9375rem] text-muted">{label}</dt>
      <dd className="num text-xl">{value}</dd>
    </div>
  );
}

function Row({ r: { boost: b, make, model, series, year }, admin }: { r: BoostRow; admin: boolean }) {
  const car = make && model && year ? { id: b.listingId, makeName: make, modelName: model, series, year } : null;
  return (
    <Box>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <b className="num">№{b.id}</b>
            <Tag tone={b.status === 'active' ? 'good' : b.status === 'failed' ? 'bad' : 'plain'}>{STATUS[b.status]}</Tag>
          </p>
          <p>{car ? <Link href={hrefOf(car)} className="underline underline-offset-4">№{car.id} {listingTitle(car)}, {car.year}</Link> : 'Зар нь устсан'}</p>
          <p className="flex flex-wrap gap-x-3">
            <span>Төсөв <b className="num">{formatPriceFull(b.budget)}</b></span><span>Зарцуулсан <b className="num">{formatPriceFull(b.spend)}</b></span>
          </p>
          <p className="flex flex-wrap gap-x-3 text-[.9375rem] text-muted">
            <span>{formatNumber(b.impressions)} үзүүлсэн</span><span>{formatNumber(b.reach)} хүнд хүрсэн</span><span>{formatNumber(b.clicks)} дарсан</span><span>{b.days} хоног</span>
            {b.endsAt && <span>Дуусах {formatDateTime(b.endsAt)}</span>}
          </p>
          {b.error && <p className="mt-1 break-words text-stop">{redact(b.error)}</p>}
        </div>
        {admin && (
          <div className="flex flex-wrap gap-2">
            {['queued', 'dry_run', 'active'].includes(b.status) && (
              <ActionButton label="Зогсоох" kind="stop" action={haltBoost.bind(null, b.id)} done="Зогсоолоо."
                ask={{ title: `№${b.id} зарыг зогсоох уу?`, text: 'Facebook дээр явахаа болино. Сайт дээрх VIP хэвээр.', yes: 'Зогсоох' }} />
            )}
            {['failed', 'dry_run', 'paused'].includes(b.status) && (
              <ActionButton label="Дахин эхлүүлэх" action={rerunBoost.bind(null, b.id)} done="Дараалалд орууллаа."
                ask={{ title: `№${b.id} зарыг дахин эхлүүлэх үү?`, text: `Жинхэнэ горимд ${formatPriceFull(b.budget)} хүртэл мөнгө зарцуулна.`, yes: 'Дахин эхлүүлэх' }} />
            )}
          </div>
        )}
      </div>
      {b.calls.length > 0 && (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">Facebook руу явах хүсэлт ({b.calls.length})</summary>
          <pre tabIndex={0} className="max-h-80 overflow-auto rounded-md border border-line p-3 text-[.8125rem]">{redact(b.calls)}</pre>
        </details>
      )}
    </Box>
  );
}
