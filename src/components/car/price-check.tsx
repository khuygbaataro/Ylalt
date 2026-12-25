import { formatDate, formatPrice } from '@/domain/format';
import { RATING_LABELS, type Valuation } from '@/domain/valuation';
import { Tag } from '../ui/signs';

const TONE = { low: 'good', fair: 'plain', high: 'plain', too_low: 'bad' } as const;

export const RatingTag = ({ market }: { market: Valuation }) => (market.rating ? <Tag tone={TONE[market.rating]}>{RATING_LABELS[market.rating]}</Tag> : null);

/** Энэ үнэ ижил машинуудын хаана байгааг нэг шугам дээр харуулна. */
export function PriceCheck({ price, market: m, title, history }: { price: number; market: Valuation; title: string; history: { price: number; at: Date }[] }) {
  const min = Math.min(m.low, price) * 0.94;
  const max = Math.max(m.high, price) * 1.06;
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`;
  return (
    <div className="rounded-box border border-line bg-plate p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <RatingTag market={m} />
        <p>Ижил {m.count} зарын дундаж үнэ <b className="whitespace-nowrap">{formatPrice(m.median)}</b></p>
      </div>
      <div aria-hidden className="relative mx-1 mt-12 mb-9 h-3 rounded-full bg-gravel">
        <span className="absolute inset-y-0 rounded-full bg-brand/70" style={{ left: at(m.low), right: `calc(100% - ${at(m.high)})` }} />
        <span className="num absolute top-5 -translate-x-1/2 text-muted" style={{ left: at(m.low) }}>{formatPrice(m.low).replace(' сая ₮', '')}</span>
        {m.high - m.low > (max - min) * 0.12 && <span className="num absolute top-5 -translate-x-1/2 text-muted" style={{ left: at(m.high) }}>{formatPrice(m.high).replace(' сая ₮', '')}</span>}
        <span className="absolute -top-1.5 h-6 w-1 -translate-x-1/2 rounded bg-ink" style={{ left: at(price) }} />
        <span className="num absolute -top-9 -translate-x-1/2 rounded-plate bg-ink px-2 whitespace-nowrap text-white" style={{ left: `clamp(2.5rem, ${at(price)}, calc(100% - 2.5rem))` }}>{formatPrice(price)}</span>
      </div>
      <p className="text-[.9375rem] leading-snug text-muted">{title} машины сүүлийн {m.days} хоногийн {m.count} зар, {m.sellers} зарагч. Зарын үнэ, зарагдсан үнэ биш. Машины байдал, тоноглолоос хамаарч өөр байж болно.</p>
      {history.length > 1 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3>Энэ зарын үнийн өөрчлөлт</h3>
          <ul className="mt-2 grid gap-1">{history.map((h) => <li key={+h.at} className="flex justify-between"><span className="text-muted">{formatDate(h.at)}</span><b>{formatPrice(h.price)}</b></li>)}</ul>
        </div>
      )}
    </div>
  );
}
