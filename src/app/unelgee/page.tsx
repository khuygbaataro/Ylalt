import type { Metadata } from 'next';
import Link from 'next/link';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { formatDate, formatNumber, formatPrice, formatPriceRange } from '@/domain/format';
import { emptyFilters, searchHref } from '@/domain/filters';
import { type GuideCar, guideCars, priceGuide } from '@/server/listings/market';

type Props = { searchParams: Promise<{ car?: string }> };
const keyOf = (c: GuideCar) => [c.make, c.model, c.seriesKey].filter(Boolean).join('.');
const nameOf = (c: GuideCar) => [c.makeName, c.modelName, c.series].filter(Boolean).join(' ');

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { car } = await searchParams;
  const found = car ? (await guideCars()).find((c) => keyOf(c) === car) : undefined;
  return found
    ? { title: `${nameOf(found)} ямар үнэтэй вэ?`, description: `${nameOf(found)} машины он тус бүрийн дундаж үнэ. ${(await priceGuide(found)).count} зарын үнээс гаргав.`, alternates: { canonical: `/unelgee?car=${car}` } }
    : { title: 'Машины үнийн лавлах', description: 'Загвар, он тус бүрээр Монголд машин ямар үнэтэй зарагдаж байгааг зарын үнээс гаргав.', alternates: { canonical: '/unelgee' } };
}

export default async function GuidePage({ searchParams }: Props) {
  const { car } = await searchParams;
  const cars = await guideCars();
  const chosen = cars.find((c) => keyOf(c) === car) ?? cars[0];
  const guide = chosen ? await priceGuide(chosen) : null;
  const max = Math.max(1, ...(guide?.rows.map((r) => r.high) ?? []));
  const min = Math.min(max, ...(guide?.rows.map((r) => r.low) ?? []));
  const from = Math.max(0, min - (max - min) * 0.35 - 1e6);
  const at = (v: number) => ((v - from) / (max * 1.02 - from)) * 100;
  return (
    <div className="wrap max-w-5xl! py-6 sm:py-9">
      <h1>Машины үнийн лавлах</h1>
      <p className="mt-2 max-w-prose">Загвараа сонгоход он тус бүрээр хэдэн төгрөгөөр зарлаж байгааг харуулна. Машин авах, зарах үнээ эндээс баримжаалаарай.</p>
      {!chosen || !guide ? <p className="mt-6 text-muted">Харьцуулах хангалттай зар алга.</p> : (
        <>
          {/* Жагсаалтад тоо бичихгүй: тэр тоонд хуучин, хэт зөрүүтэй зар орсон тул доорх тоотой зөрдөг. */}
          <form key={keyOf(chosen)} className="mt-6 flex flex-wrap items-end gap-3">
            <Field id="car" label="Загвар" className="w-full max-w-sm"><Select id="car" name="car" defaultValue={keyOf(chosen)}>{cars.map((c) => <option key={keyOf(c)} value={keyOf(c)}>{nameOf(c)}</option>)}</Select></Field>
            <Button type="submit">Үнийг харах</Button>
          </form>
          <section className="mt-8 rounded-box border border-line bg-plate p-5 sm:p-7">
            <h2>{nameOf(chosen)}</h2>
            <table className="mt-4 w-full">
              <thead><tr className="text-left text-[.9375rem] text-muted"><th className="w-18 pb-2 font-normal">Он</th><th className="pb-2 font-normal">Үнийн хүрээ</th><th className="w-25 pb-2 text-right font-normal">Дундаж</th></tr></thead>
              <tbody>
                {guide.rows.map((r) => (
                  <tr key={r.year}>
                    <th scope="row" className="border-t border-line py-3 text-left font-normal"><span className="num block text-xl">{r.year}</span><span className="text-sm text-muted">{formatNumber(r.count)} зар</span></th>
                    <td className="border-t border-line py-3 pr-4">
                      <span aria-hidden className="relative block h-3 rounded-full bg-gravel">
                        <span className="absolute inset-y-0 rounded-full bg-brand/70" style={{ left: `${at(r.low)}%`, right: `${100 - at(r.high)}%` }} />
                        <span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded bg-ink" style={{ left: `${at(r.median)}%` }} />
                      </span>
                      <span className="mt-1.5 block text-sm text-muted">{formatPriceRange(r.low, r.high)}</span>
                    </td>
                    <td className="num border-t border-line py-3 text-right text-xl whitespace-nowrap">{formatPrice(r.median)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-[.9375rem] leading-snug text-muted">
              {formatNumber(guide.count)} зарын үнээс гаргав{guide.from && guide.to && ` (${formatDate(guide.from)}-${formatDate(guide.to)})`}. {guide.sellers === 1 ? 'Бүгд нэг худалдаачны зар тул зах зээлийн дундаж биш, баримжаа гэж үзээрэй.' : `${guide.sellers} зарагчийн зар.`} Зарын үнэ, зарагдсан үнэ биш.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <ButtonLink href={searchHref({ ...emptyFilters(), cars: [keyOf(chosen)] })}>{[chosen.modelName, chosen.series].filter(Boolean).join(' ')} зарууд</ButtonLink>
              <ButtonLink href="/zar-oruulah" kind="plain">Машинаа зарах</ButtonLink>
            </div>
          </section>
          <section className="mt-10">
            <h2>Бусад загвар</h2>
            <ul className="mt-3 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{cars.filter((c) => c !== chosen).map((c) => <li key={keyOf(c)} className="border-b border-line"><Link href={`/unelgee?car=${keyOf(c)}`} className="flex min-h-11 items-center hover:underline">{nameOf(c)}</Link></li>)}</ul>
          </section>
        </>
      )}
    </div>
  );
}
