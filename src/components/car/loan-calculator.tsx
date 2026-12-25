'use client';
import { useState } from 'react';
import type { DealerLoan } from '@/db/schema';
import { quoteLoan, rateFor } from '@/domain/loan';
import { formatPrice, formatPriceFull } from '@/domain/format';
import { Chip } from '../ui/field';

/** Зөвхөн зарагчийн өөрийнх нь зарласан хүү, нөхцөлөөр тооцно. */
export function LoanCalculator({ price, loan, seller, down: start }: { price: number; loan: DealerLoan; seller: string; down: number }) {
  const [down, setDown] = useState(start);
  const [months, setMonths] = useState(Math.max(...loan.months));
  const rate = rateFor(loan.bands, down) ?? loan.bands[0].rate;
  const q = quoteLoan({ price, downPercent: down, rate, months });
  return (
    <div className="grid gap-6 rounded-box border border-line bg-plate p-5 sm:grid-cols-2 sm:p-6">
      <div className="grid content-start gap-5">
        <div>
          <label htmlFor="down" className="flex items-baseline justify-between font-semibold">Урьдчилгаа <span className="num text-lg">{down}%, {formatPrice(q.down)}</span></label>
          <input id="down" type="range" min={loan.minDown} max={80} step={5} value={down} onChange={(e) => setDown(Number(e.target.value))} className="mt-2 h-8 w-full accent-ink" />
        </div>
        <fieldset>
          <legend className="mb-2 font-semibold">Хугацаа</legend>
          <div className="flex flex-wrap gap-2">{loan.months.map((m) => <Chip key={m} type="radio" name="months" checked={m === months} onChange={() => setMonths(m)}>{m} сар</Chip>)}</div>
        </fieldset>
      </div>
      <div aria-live="polite" className="sm:border-l sm:border-line sm:pl-6">
        <p className="text-muted">Сард төлөх</p>
        <p className="num text-[1.75rem] leading-tight">{formatPriceFull(q.monthly)}</p>
        <dl className="mt-4 grid gap-1.5 [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&_dt]:text-muted [&_dd]:font-semibold">
          <div><dt>Сарын хүү</dt><dd>{rate}%</dd></div>
          <div><dt>Зээлэх дүн</dt><dd>{formatPriceFull(q.principal)}</dd></div>
          <div><dt>Хүүнд нийт төлөх</dt><dd>{formatPriceFull(q.overpay)}</dd></div>
        </dl>
        <p className="mt-4 text-[.9375rem] leading-snug text-muted">Ойролцоо тооцоо. Эцсийн нөхцөлийг {seller} гэрээгээр тогтооно.</p>
      </div>
    </div>
  );
}
