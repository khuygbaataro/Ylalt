import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SellForm } from '@/components/sell/form';
import { blank, OTHER, type SellState } from '@/components/sell/state';
import { ButtonLink } from '@/components/ui/button';
import type { Listing } from '@/db/schema';
import { findMake, findModel } from '@/domain/cars';
import { formatNumber } from '@/domain/format';
import { UB } from '@/domain/places';
import { adsOpen } from '@/server/boost';
import { hrefOf } from '@/server/listings/card';
import { canEdit, getListing, hasConsent } from '@/server/listings/service';
import { isStaff, requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Зар нэмэх', robots: { index: false } };

export default async function SellPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const id = Number((await searchParams).id) || null;
  const user = await requireUser(id ? `/zar-oruulah?id=${id}` : '/zar-oruulah');
  const l = id ? await getListing(id) : null;
  if (id && (!l || !canEdit(l, user))) notFound();
  if (l?.source === 'import' && !isStaff(user)) {
    return <div className="wrap grid justify-items-start gap-4 py-12"><h1>Энэ зарыг эндээс засахгүй</h1><p>Өөр сайтаас автоматаар орж ирдэг. Эх сайт дээрээ засахад энд өөрөө шинэчлэгдэнэ.</p><ButtonLink href={hrefOf(l)}>Зараа харах</ButtonLink></div>;
  }
  const initial = l ? fromListing(l) : { ...blank, contactName: user.name, phone: user.phone ?? '' };
  return <div className="wrap max-w-4xl! py-6 sm:py-9"><SellForm key={id ?? 'new'} id={id} initial={initial} status={l?.status ?? null} consented={await hasConsent(user.id)} ads={await adsOpen()} /></div>;
}

function fromListing(l: Listing): SellState {
  const make = findMake(l.make);
  const model = make && findModel(l.make, l.model);
  const num = (n: number | null) => (n === null ? '' : String(n));
  return {
    photos: l.photos, make: make ? l.make : OTHER, makeText: make ? '' : l.makeName, model: model ? l.model : OTHER, modelText: model ? '' : l.modelName,
    series: l.seriesKey ?? '', trim: l.trim ?? '', year: String(l.year), importYear: num(l.importYear), mileage: l.mileage === null ? '' : formatNumber(l.mileage),
    price: l.price ? formatNumber(l.price) : '', onRequest: l.price === 0 && l.status !== 'draft', negotiable: l.negotiable, barter: l.barter, fuel: l.fuel ?? '', gearbox: l.gearbox ?? '',
    drive: l.drive ?? '', steering: l.steering ?? '', body: l.body ?? '', color: l.color ?? '', interior: l.interior ?? '', engine: l.engineCc ? String(l.engineCc / 1000) : '',
    seats: num(l.seats), plate: l.plate ?? '', plateRegion: l.plateRegion ?? '', leasing: l.leasing, downPercent: num(l.downPercent), features: l.features, description: l.description ?? '',
    aimag: l.aimag ?? UB, district: l.district ?? '', contactName: l.contactName ?? '', phone: l.phone ?? '',
  };
}
