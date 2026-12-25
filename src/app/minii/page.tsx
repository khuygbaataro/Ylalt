import { Eye, Heart, Phone } from 'lucide-react';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { after } from 'next/server';
import { logout } from '@/app/nevtreh/actions';
import { ListingButtons, ProfileForm, SearchButtons } from '@/components/my/actions';
import { Button, ButtonLink } from '@/components/ui/button';
import { Check } from '@/components/ui/field';
import { Photo } from '@/components/ui/photo';
import { Tag, VipSign } from '@/components/ui/signs';
import { db } from '@/db';
import { type Listing, notifications, savedSearches } from '@/db/schema';
import { parseFilters } from '@/domain/filters';
import { formatAgo, formatDate, formatNumber, formatPrice } from '@/domain/format';
import { hasVipDays, hrefOf, isVip, listingTitle, vipNote } from '@/server/listings/card';
import { countListings } from '@/server/listings/search';
import { myListings } from '@/server/listings/service';
import { requireUser } from '@/server/session';
import { deleteAccount } from './actions';

export const metadata: Metadata = { title: 'Миний зарууд', robots: { index: false } };

const TABS = [['', 'Идэвхтэй'], ['noorog', 'Ноорог'], ['duussan', 'Дууссан'], ['hailt', 'Хадгалсан хайлт'], ['tohirgoo', 'Тохиргоо']] as const;
type Tab = (typeof TABS)[number][0];
const WHICH = { '': 'live', noorog: 'draft', duussan: 'done' } as const;
const EMPTY = {
  '': 'Идэвхтэй зар алга. Машинаа үнэгүй зарлаарай.', noorog: 'Дутуу орхисон зар алга.', duussan: 'Зарагдсан, буулгасан зар алга.',
};
const STATUS: Partial<Record<Listing['status'], { text: string; tone: 'good' | 'plain' | 'bad' }>> = {
  active: { text: 'Харагдаж байна', tone: 'good' }, pending: { text: 'Шалгаж байна', tone: 'plain' }, rejected: { text: 'Нийтлээгүй', tone: 'bad' },
  draft: { text: 'Ноорог', tone: 'plain' }, sold: { text: 'Зарагдсан', tone: 'plain' }, expired: { text: 'Хугацаа дууссан', tone: 'plain' }, archived: { text: 'Буулгасан', tone: 'plain' },
};

export default async function MyPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const raw = (await searchParams).tab ?? '';
  const tab: Tab = TABS.find(([t]) => t === raw)?.[0] ?? '';
  const u = await requireUser(tab ? `/minii?tab=${tab}` : '/minii');
  const unread = and(eq(notifications.userId, u.id), isNull(notifications.readAt));
  const news = await db.select().from(notifications).where(unread).orderBy(desc(notifications.createdAt)).limit(8);
  if (news.length) after(() => db.update(notifications).set({ readAt: new Date() }).where(unread));
  return (
    <div className="wrap max-w-5xl! py-6 sm:py-9">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>Миний зарууд</h1><ButtonLink href="/zar-oruulah">Зар нэмэх</ButtonLink></div>
      {news.length > 0 && (
        <section aria-label="Шинэ мэдэгдэл" className="mt-5 rounded-box bg-brand-soft p-4">
          <ul className="grid gap-2.5">
            {news.map((n) => <li key={n.id}><b>{n.href ? <Link href={n.href} className="underline underline-offset-4">{n.title}</Link> : n.title}</b> <span className="text-[.9375rem] whitespace-nowrap text-muted">{formatAgo(n.createdAt)}</span>{n.body && <p className="leading-snug">{n.body}</p>}</li>)}
          </ul>
        </section>
      )}
      <nav aria-label="Хэсэг" className="no-bar -mx-4 mt-5 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {TABS.map(([t, label]) => <Link key={t} href={t ? `/minii?tab=${t}` : '/minii'} aria-current={t === tab ? 'page' : undefined} className="-mb-px flex min-h-11 items-center border-b-3 border-transparent px-3 whitespace-nowrap text-muted hover:text-ink aria-[current]:border-brand aria-[current]:font-semibold aria-[current]:text-ink">{label}</Link>)}
      </nav>
      <div className="mt-5">
        {tab === 'hailt' ? <Searches userId={u.id} /> : tab === 'tohirgoo' ? <Settings name={u.name} phone={u.phone ?? ''} email={u.email} /> : <Listings rows={await myListings(u, WHICH[tab])} empty={EMPTY[tab]} />}
      </div>
    </div>
  );
}

function Listings({ rows, empty }: { rows: Listing[]; empty: string }) {
  if (!rows.length) return <p className="py-6">{empty}</p>;
  return (
    <ul className="grid gap-3">
      {rows.map((l) => {
        const state = STATUS[l.status]!;
        const live = l.status === 'active';
        const vip = isVip(l);
        const mine = l.source !== 'import';
        const can = [
          ...(live ? [{ what: 'sold' as const, label: 'Зарагдсан' }, { what: 'archive' as const, label: 'Буулгах' }] : []),
          ...(['expired', 'archived', 'sold'].includes(l.status) ? [{ what: 'renew' as const, label: 'Дахин нийтлэх' }] : []),
          ...(l.status === 'draft' ? [{ what: 'delete' as const, label: 'Устгах' }] : []),
        ];
        return (
          <li key={l.id} className="grid gap-x-4 gap-y-3 rounded-box border border-line bg-plate p-3 sm:grid-cols-[11rem_1fr] sm:p-4">
            <Link href={hrefOf(l)} tabIndex={-1} className="block overflow-hidden rounded-plate bg-gravel max-sm:aspect-2/1 sm:aspect-4/3">{l.photos[0] && <Photo src={l.photos[0].src} alt="" sizes="(min-width:640px) 11rem, 90vw" className="size-full object-cover" />}</Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><Tag tone={state.tone}>{state.text}</Tag>{vip && <Tag tone="vip">VIP, {formatDate(l.vipUntil!)} хүртэл</Tag>}{!mine && <Tag>Автоматаар орж ирсэн</Tag>}</div>
              <p className="mt-2 leading-snug font-medium"><Link href={hrefOf(l)} className="hover:underline">{listingTitle(l)}, {l.year}</Link></p>
              <p className="num text-xl">{l.status === 'draft' && !l.price ? 'Үнэ бичээгүй' : formatPrice(l.price)}</p>
              {l.rejectReason && l.status !== 'pending' && <p className="mt-1 text-stop">{l.rejectReason}</p>}
              {!live && hasVipDays(l) && <p className="mt-1">{vipNote(l)}</p>}
              {l.publishedAt && (
                <p className="mt-1 flex flex-wrap gap-x-4 text-muted">
                  <span className="inline-flex items-center gap-1.5"><Eye aria-hidden className="size-4.5" />{formatNumber(l.views)} үзсэн</span>
                  <span className="inline-flex items-center gap-1.5"><Phone aria-hidden className="size-4" />{formatNumber(l.contacts)} утас харсан</span>
                  <span className="inline-flex items-center gap-1.5"><Heart aria-hidden className="size-4.5" />{formatNumber(l.favorites)} хадгалсан</span>
                  {live && l.expiresAt && <span>{formatDate(l.expiresAt)} хүртэл харагдана</span>}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {live && !vip && <ButtonLink href={`/vip/${l.id}`} kind="vip" size="sm"><VipSign size={22} />VIP болгох</ButtonLink>}
                {l.vipUntil && (vip || !live) && <ButtonLink href={`/vip/${l.id}`} kind="plain" size="sm">VIP-ийн үр дүн</ButtonLink>}
                {mine && l.status !== 'sold' && <ButtonLink href={`/zar-oruulah?id=${l.id}`} kind={l.status === 'draft' ? 'main' : 'plain'} size="sm">{l.status === 'draft' ? 'Үргэлжлүүлэх' : 'Засах'}</ButtonLink>}
                {mine && <ListingButtons id={l.id} can={can} vip={vip} />}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

async function Searches({ userId }: { userId: string }) {
  const rows = await db.select().from(savedSearches).where(eq(savedSearches.userId, userId)).orderBy(desc(savedSearches.id));
  if (!rows.length) return <p className="py-6">Хадгалсан хайлт алга. <Link href="/mashin" className="link">Машин хайгаад</Link> «Хайлтыг хадгалах» дарвал шинэ зар гарахад энд мэдэгдэнэ.</p>;
  const counts = await Promise.all(rows.map((r) => countListings(parseFilters(new URLSearchParams(r.query)))));
  return (
    <ul className="grid gap-3">
      {rows.map((r, i) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-box border border-line bg-plate p-4">
          <Link href={`/mashin?${r.query}`} className="min-w-0 hover:underline"><b className="block">{r.name}</b><span className="text-muted">Одоо {counts[i]} зар</span></Link>
          <span className="flex flex-wrap gap-2"><SearchButtons id={r.id} notify={r.notify} /></span>
        </li>
      ))}
    </ul>
  );
}

function Settings(p: { name: string; phone: string; email: string }) {
  return (
    <div className="grid gap-9">
      <ProfileForm {...p} />
      <form action={logout}><Button type="submit" kind="plain">Гарах</Button></form>
      <details className="max-w-xl rounded-box border border-line bg-plate p-4">
        <summary className="min-h-7 cursor-pointer font-semibold">Бүртгэлээ устгах</summary>
        <form action={deleteAccount} className="mt-3 grid justify-items-start gap-3">
          <p>Зарууд буулгагдаж, нэр, утас, зураг, хадгалсан машин, хайлт бүгд устана. Буцаах боломжгүй.</p>
          <Check name="sure" required>Ойлгосон, устгахыг зөвшөөрч байна</Check>
          <Button type="submit" kind="stop">Бүртгэлийг бүрмөсөн устгах</Button>
        </form>
      </details>
    </div>
  );
}
