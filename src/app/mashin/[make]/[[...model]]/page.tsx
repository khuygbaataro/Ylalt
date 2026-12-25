import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Results, resultTitle } from '@/components/search/results';
import { emptyFilters, type Filters } from '@/domain/filters';
import { countListings } from '@/server/listings/search';

type Props = { params: Promise<{ make: string; model?: string[] }> };

/** Google-ээс "Prius 41 зарна" гэж хайсан хүн ирэх хуудас: /mashin/toyota/prius/41 */
async function read({ params }: Props): Promise<Filters> {
  const { make, model = [] } = await params;
  const parts = [make, ...model];
  if (parts.length > 3 || parts.some((p) => !/^[a-z0-9-]{1,60}$/.test(p))) notFound();
  return { ...emptyFilters(), cars: [parts.join('.')] };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const f = await read(props);
  const n = await countListings(f);
  const name = resultTitle(f);
  return {
    title: `${name} зарна, үнэ`,
    description: n ? `${name}: ${n} зар. Үнэ, он, гүйлтээр нь харьцуулж сонгоорой.` : `${name} машины зар, үнэ.`,
    alternates: { canonical: `/mashin/${f.cars[0].replaceAll('.', '/')}` },
    robots: n ? undefined : { index: false },
  };
}

export default async function CarPage(props: Props) {
  return <Results filters={await read(props)} />;
}
