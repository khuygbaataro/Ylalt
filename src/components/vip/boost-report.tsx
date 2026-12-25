import type { Boost } from '@/db/schema';
import { formatDate, formatDateTime, formatNumber, formatPriceFull } from '@/domain/format';
import { boostMode, boostsOf, WHY } from '@/server/boost';
import { statsOf, today } from '@/server/stats';
import { Tag } from '../ui/signs';

const SOURCE = { direct: 'Шууд', facebook: 'Facebook', messenger: 'Messenger', google: 'Google', ai: 'AI зөвлөх', other: 'Бусад' } as const;
const DAYS = 14;
/** Зар үүсэхээс өмнөх хоосон өдрийг тайланд оруулахгүй. */
const daysSince = (at: Date) => Math.min(DAYS, Math.round((Date.parse(today()) - Date.parse(today(at))) / 86_400_000) + 1);

/** Эзэнд нь харуулах төлөв. Дотоод алдааг биш, юу болж байгааг хэлнэ. */
export function boostState(b: Boost): { label: string; text: string; tone: 'good' | 'plain' | 'bad' } {
  if (b.status === 'active') return { label: 'Явж байна', tone: 'good', text: b.endsAt ? `${formatDate(b.endsAt)} хүртэл Facebook дээр харагдана.` : '' };
  if (b.status === 'completed') return { label: 'Дууссан', tone: 'plain', text: 'Facebook тоогоо 2–3 хоног засдаг тул бага зэрэг өөрчлөгдөж болно.' };
  if (b.status === 'dry_run' || (b.status === 'queued' && boostMode() !== 'live')) return { label: 'Туршилт', tone: 'plain', text: 'Facebook холбогдоогүй тул зар бодитоор яваагүй, мөнгө зарцуулаагүй.' };
  if (b.status === 'paused') {
    const text = b.error === WHY.checking ? 'Зарыг дахин шалгаж байна. Зөвшөөрмөгц үргэлжилнэ.'
      : b.error === WHY.sold || b.error === WHY.gone ? `${b.error}. Зараа дахин нийтэлбэл үргэлжилнэ.`
      : b.error === WHY.refunded ? `${b.error}.` : 'Дэлгэрэнгүйг бидэнтэй холбогдож лавлана уу.';
    return { label: 'Зогссон', tone: 'plain', text };
  }
  if (b.status === 'failed') {
    return { label: 'Яваагүй', tone: 'bad', text: b.error?.startsWith(WHY.rejected) ? `${b.error} Зураг, мэдээллээ засаад бидэнд хэлээрэй.` : 'Facebook-т илгээж чадсангүй. Бид шалгаж байна.' };
  }
  if (b.error === WHY.cap) return { label: 'Хүлээж байна', tone: 'plain', text: 'Энэ сарын Facebook-ийн дүн дүүрсэн. Нээгдмэгц эхэлнэ.' };
  return b.adId ? { label: 'Шалгаж байна', tone: 'plain', text: 'Facebook зарыг ихэвчлэн 24 цагт шалгадаг.' } : { label: 'Бэлдэж байна', tone: 'plain', text: 'Хэдэн минутын дараа Facebook руу илгээнэ.' };
}

/** VIP юу өгснийг эзэнд нь: өдрөөр үзэлт, холбогдолт, Facebook-ийн бодит зарцуулалт. */
export async function BoostReport({ listingId, since }: { listingId: number; since: Date }) {
  const days = daysSince(since);
  const [list, stats] = await Promise.all([boostsOf(listingId), statsOf(listingId, days)]);
  const most = Math.max(1, ...stats.byDay.map((d) => d.views));
  const total = stats.byDay.reduce((s, d) => ({ views: s.views + d.views, contacts: s.contacts + d.contacts }), { views: 0, contacts: 0 });
  return (
    <div className="grid gap-7">
      {list.map(({ boost: b, amount, method }) => {
        const state = boostState(b);
        const money: [string, string][] = [
          ...(amount !== null ? [[method === 'test' ? 'Туршилтаар, мөнгө аваагүй' : 'Таны төлсөн', formatPriceFull(amount)], ['Манай үйлчилгээ', formatPriceFull(amount - b.budget)]] as [string, string][] : []),
          ['Facebook-ийн зард', formatPriceFull(b.budget)], ['Одоогоор зарцуулсан', formatPriceFull(b.spend)],
        ];
        const numbers: [string, number][] = [['Зарыг харсан хүн', b.reach], ['Дэлгэцэнд гарсан', b.impressions], ['Холбоос дарсан', b.clicks]];
        return (
          <section key={b.id} aria-label={`Facebook зар, ${b.days} хоног`} className="rounded-box border border-line bg-plate p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="text-xl!">Facebook зар, {b.days} хоног</h2><Tag tone={state.tone}>{state.label}</Tag></div>
            {state.text && <p className="mt-1.5">{state.text}</p>}
            <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {money.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-2"><dt className="text-muted">{k}</dt><dd className="font-semibold whitespace-nowrap tabular-nums">{v}</dd></div>)}
            </dl>
            {b.startsAt && (
              <>
                <dl className="mt-4 grid grid-cols-3 gap-3">
                  {numbers.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-[.9375rem] leading-snug text-muted">{k}</dt><dd className="num text-2xl leading-tight">{formatNumber(v)}</dd></div>)}
                </dl>
                {b.syncedAt && <p className="mt-3 text-[.9375rem] text-muted">Facebook-ийн тоо, {formatDateTime(b.syncedAt)}-д шинэчилсэн.</p>}
              </>
            )}
          </section>
        );
      })}
      <section>
        <h2 className="text-xl!">Манай сайтад, {days > 1 ? `сүүлийн ${days} хоног` : 'өнөөдөр'}</h2>
        {total.views + total.contacts === 0 ? <p className="mt-1">Үзсэн хүн алга байна. Хэдэн хүн үзэж, утас харсныг энд өдрөөр нь харуулна.</p> : <>
        <p className="mt-1">{formatNumber(total.views)} удаа үзсэн, {formatNumber(total.contacts)} удаа утас харсан.{stats.bySource.length > 0 && ` Хаанаас: ${stats.bySource.map((s) => `${SOURCE[s.source]} ${formatNumber(s.views)}`).join(', ')}.`}</p>
        <table className="mt-3 w-full border-collapse text-[.9375rem]">
          <thead><tr className="border-b border-line text-left text-muted"><th scope="col" className="py-2 pr-3 font-medium">Өдөр</th><th scope="col" className="w-full py-2 font-medium">Үзсэн</th><th scope="col" className="py-2 pl-3 text-right font-medium whitespace-nowrap">Утас харсан</th></tr></thead>
          <tbody>
            {stats.byDay.toReversed().map((d) => (
              <tr key={d.day} className="border-b border-line/70">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal whitespace-nowrap tabular-nums">{d.day.slice(5).replace('-', '.')}</th>
                <td className="py-1.5"><span className="flex items-center gap-2">{d.views > 0 && <span aria-hidden className="h-3 rounded-r-sm bg-brand" style={{ width: `${(d.views / most) * 78}%` }} />}<span className="tabular-nums">{formatNumber(d.views)}</span></span></td>
                <td className="py-1.5 pl-3 text-right tabular-nums">{formatNumber(d.contacts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </>}
      </section>
    </div>
  );
}
