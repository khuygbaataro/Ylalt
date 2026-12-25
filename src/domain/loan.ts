/** Зээлийн тооцоо. Сар бүр тэнцүү төлөлт (аннуитет). */

export const LOAN_TERMS = [12, 24, 36, 48, 60] as const;
export const DEFAULT_TERM = 48;

/** Сард төлөх дүн = L · r / (1 − (1+r)^−n) */
export function monthlyPayment(principal: number, monthlyRatePercent: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = monthlyRatePercent / 100;
  if (r === 0) return Math.round(principal / months);
  return Math.round((principal * r) / (1 - (1 + r) ** -months));
}

/** Сард төлж чадах дүнгээс авч болох зээлийг буцааж олно. */
export function principalFor(monthly: number, monthlyRatePercent: number, months: number): number {
  if (monthly <= 0 || months <= 0) return 0;
  const r = monthlyRatePercent / 100;
  if (r === 0) return monthly * months;
  return Math.floor((monthly * (1 - (1 + r) ** -months)) / r);
}

export type LoanQuote = {
  price: number;
  down: number;
  principal: number;
  rate: number;
  months: number;
  monthly: number;
  total: number;
  overpay: number;
};

export function quoteLoan(input: {
  price: number;
  downPercent: number;
  rate: number;
  months: number;
}): LoanQuote {
  const down = Math.round((input.price * Math.min(100, Math.max(0, input.downPercent))) / 100);
  const principal = Math.max(0, input.price - down);
  const monthly = monthlyPayment(principal, input.rate, input.months);
  const total = monthly * input.months;
  return {
    price: input.price,
    down,
    principal,
    rate: input.rate,
    months: input.months,
    monthly,
    total,
    overpay: Math.max(0, total - principal),
  };
}

/** Дилерийн хүү урьдчилгаанаас хамаарна: урьдчилгаа их бол хүү бага. */
export function rateFor(bands: { minDown: number; rate: number }[], downPercent: number): number | null {
  const band = [...bands].sort((a, b) => b.minDown - a.minDown).find((b) => downPercent >= b.minDown);
  return band?.rate ?? null;
}
