import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { OpenOutside } from '@/components/site/open-outside';
import { Button, ButtonLink } from '@/components/ui/button';
import { Photo } from '@/components/ui/photo';
import { formatKm, formatPrice, formatYears } from '@/domain/format';
import { inApp } from '@/lib/in-app';
import { readToken } from '@/server/env';
import { AppError } from '@/server/errors';
import { claimDraft, getListing } from '@/server/listings/service';
import { getUser, requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Чатаар бэлдсэн зар', robots: { index: false }, referrer: 'no-referrer' };

export default async function ClaimPage({ searchParams }: { searchParams: Promise<{ t?: string; error?: string }> }) {
  const { t = '', error } = await searchParams;
  const id = Number(readToken('claim', t));
  const [l, u, agent] = await Promise.all([id ? getListing(id) : null, getUser(), headers().then((h) => h.get('user-agent') ?? '')]);
  if (l && u && l.userId === u.id) redirect(l.status === 'draft' ? `/zar-oruulah?id=${l.id}` : '/minii');
  if (!l || l.userId || l.status !== 'draft') {
    return (
      <div className="wrap grid max-w-2xl! justify-items-start gap-4 py-12">
        <h1>Холбоос ажиллахгүй байна</h1>
        <p>{l?.userId ? 'Энэ зарыг өөр бүртгэлээр авсан байна. Тэр бүртгэлээрээ нэвтэрч «Миний зарууд»-аас үзээрэй.' : 'Холбоосын хугацаа дууссан, эсвэл бүрэн хуулагдаагүй байна. Чатаар дахин бичихэд шинэ холбоос гарна.'}</p>
        <ButtonLink href={l?.userId ? '/minii' : '/zar-oruulah'}>{l?.userId ? 'Миний зарууд' : 'Зар нэмэх'}</ButtonLink>
      </div>
    );
  }

  async function take() {
    'use server';
    const claimed = Number(readToken('claim', t));
    const here = `/messenger/zar?t=${encodeURIComponent(t)}`;
    const user = await requireUser(here);
    try {
      await claimDraft(user, claimed);
    } catch (e) {
      if (e instanceof AppError) redirect(`${here}&error=1`);
      throw e;
    }
    redirect(`/zar-oruulah?id=${claimed}`);
  }

  return (
    <div className="wrap grid max-w-2xl! gap-5 py-7 sm:py-10">
      <h1>Чатаар бэлдсэн зар тань</h1>
      <div className="flex gap-4 rounded-box border border-line bg-plate p-3">
        {l.photos[0] && <Photo src={l.photos[0].src} alt="" sizes="9rem" className="h-24 w-32 shrink-0 rounded-plate object-cover" />}
        <div className="min-w-0"><p className="text-lg font-semibold">{l.makeName} {l.modelName}</p><p className="num text-2xl">{formatPrice(l.price)}</p><p>{[formatYears(l.year, l.importYear), l.mileage !== null && formatKm(l.mileage), `${l.photos.length} зураг`].filter(Boolean).join(', ')}</p></div>
      </div>
      {error && <p role="alert" className="font-semibold text-stop">Зарыг авч чадсангүй. Дахин оролдоно уу.</p>}
      {!u && inApp(agent)
        ? <div className="rounded-box border-2 border-ink bg-plate p-4"><OpenOutside path={`/messenger/zar?t=${encodeURIComponent(t)}`} agent={agent} /></div>
        : <form action={take}><Button type="submit" size="lg">{u ? 'Зараа шалгаад нийтлэх' : 'Нэвтрээд нийтлэх'}</Button></form>}
      <p className="text-muted">Дараагийн хуудсанд бүх мэдээллээ шалгаж, засаад нийтэлнэ. Та зөвшөөрөх хүртэл хэнд ч харагдахгүй.</p>
    </div>
  );
}
