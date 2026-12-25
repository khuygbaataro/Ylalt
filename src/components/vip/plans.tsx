'use client';
import { useState, useTransition } from 'react';
import { buyVip } from '@/app/vip/actions';
import type { PayMethod } from '@/db/schema';
import { formatPriceFull } from '@/domain/format';
import { Button } from '../ui/button';
import { Chip } from '../ui/field';
import { useToast } from '../ui/toast';

export type PlanView = { id: string; name: string; price: number; adBudget: number; adDays: number; days: number };
const METHOD: Record<PayMethod, string> = { qpay: 'QPay', bank: 'Банкны шилжүүлэг', test: 'Туршилтын төлбөр' };

/** Багц, төлбөрийн арга, нэг товч. Дүн нь зөвхөн харуулах зориулалттай: сервер өөрөө бодно. */
export function VipPlans({ listingId, plans, methods, blocked }: { listingId: number; plans: PlanView[]; methods: PayMethod[]; blocked: boolean }) {
  const [plan, setPlan] = useState(plans[Math.floor(plans.length / 2)]?.id ?? '');
  const [method, setMethod] = useState(methods[0]);
  const [busy, start] = useTransition();
  const toast = useToast();
  const chosen = plans.find((p) => p.id === plan);
  const buy = () => start(async () => {
    const r = await buyVip({ listingId, plan, method });
    if (r && !r.ok) toast(r.message, { bad: true });
  });
  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-2.5">
        <legend className="sr-only">Хэдэн хоног</legend>
        {plans.map((p) => (
          <label key={p.id} className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 rounded-box border-2 border-line bg-plate p-4 transition-colors hover:border-ink/50 has-checked:border-ink has-checked:bg-gravel has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
            <input type="radio" name="plan" value={p.id} checked={p.id === plan} onChange={() => setPlan(p.id)} className="mt-1 size-5 accent-ink focus-visible:outline-none" />
            <span className="num text-lg leading-tight">{p.name}</span>
            <span className="num text-xl leading-tight">{formatPriceFull(p.price)}</span>
            <span className="col-span-2 col-start-2 mt-2 grid gap-0.5 text-[.9375rem] leading-snug">
              {p.adBudget > 0 ? (
                <>
                  <span className="flex justify-between gap-3"><span>Facebook-ийн зард{p.adDays < p.days && `, ${p.adDays} хоног`}</span><span className="whitespace-nowrap tabular-nums">{formatPriceFull(p.adBudget)}</span></span>
                  <span className="flex justify-between gap-3"><span>Манай үйлчилгээ</span><span className="whitespace-nowrap tabular-nums">{formatPriceFull(p.price - p.adBudget)}</span></span>
                </>
              ) : <span>Манай сайт дээр VIP. Facebook түгээлт ороогүй.</span>}
            </span>
          </label>
        ))}
      </fieldset>
      {methods.length > 1 && (
        <fieldset>
          <legend className="mb-2 font-semibold">Яаж төлөх вэ?</legend>
          <div className="flex flex-wrap gap-2">{methods.map((m) => <Chip key={m} type="radio" name="method" value={m} checked={m === method} onChange={() => setMethod(m)}>{METHOD[m]}</Chip>)}</div>
        </fieldset>
      )}
      {methods.length > 0 && !blocked && chosen && (
        <div>
          <Button size="lg" busy={busy} onClick={buy} className="w-full">{formatPriceFull(chosen.price)} төлөх</Button>
          <p className="mt-2 text-[.9375rem] text-muted">{method === 'test' ? 'Туршилтын горим: мөнгө хөдлөхгүй.' : 'Дараагийн хуудсанд төлбөрөө хийнэ. Төлбөр ормогц VIP эхэлнэ.'}</p>
        </div>
      )}
    </div>
  );
}
