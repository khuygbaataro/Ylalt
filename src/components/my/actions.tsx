'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { changeListing, changeSearch, saveProfile } from '@/app/minii/actions';
import { Button } from '../ui/button';
import { Field, Input } from '../ui/field';
import { Sheet } from '../ui/sheet';
import { safe } from '../site/net';
import { useToast } from '../ui/toast';

type What = 'sold' | 'archive' | 'renew' | 'delete';
const DONE: Record<What, string> = {
  sold: 'Зарагдсан гэж тэмдэглэлээ.', archive: 'Зарыг буулгалаа. Дараа дахин нийтэлж болно.', renew: 'Зарыг дахин нийтэллээ.', delete: 'Ноорогийг устгалаа.',
};
type Ask = Partial<Record<What, { title: string; text: string; yes: string }>>;
const ASK: Ask = {
  sold: { title: 'Машин зарагдсан уу?', text: 'Зар хайлтаас гарна.', yes: 'Тийм, зарагдсан' },
  delete: { title: 'Ноорогийг устгах уу?', text: 'Оруулсан зураг, мэдээлэл бүрмөсөн устана.', yes: 'Устгах' },
};
/** Төлсөн VIP-тэй зарыг буулгахад юу болохыг урьдчилж хэлнэ. */
const ASK_VIP: Ask = {
  ...ASK,
  sold: { title: 'Машин зарагдсан уу?', text: 'Зар хайлтаас гарч, Facebook түгээлт байвал зогсоно.', yes: 'Тийм, зарагдсан' },
  archive: { title: 'VIP зараа буулгах уу?', text: 'Facebook түгээлт байвал зогсоно. VIP хоног цааш тоологдоно. Дахин нийтэлбэл үлдсэн хоног, түгээлт нь үргэлжилнэ.', yes: 'Буулгах' },
};

/** Зарын төлвөөс хамаарах товчнууд. Буцаах боломжгүйг нь асууж байж хийнэ. */
export function ListingButtons({ id, can, vip }: { id: number; can: { what: What; label: string }[]; vip: boolean }) {
  const [asked, setAsked] = useState<What | null>(null);
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (what: What) => start(async () => {
    const r = await safe(changeListing(id, what));
    setAsked(null);
    toast(!r.ok ? r.message : r.data.pending ? 'Зарыг шалгаж байна. Зөвшөөрмөгц нийтлэгдэнэ.' : DONE[what], { bad: !r.ok });
    if (r.ok) router.refresh();
  });
  const questions = vip ? ASK_VIP : ASK;
  const ask = asked && questions[asked];
  return (
    <>
      {can.map(({ what, label }) => <Button key={what} kind="plain" size="sm" disabled={busy} onClick={() => (questions[what] ? setAsked(what) : run(what))}>{label}</Button>)}
      <Sheet open={!!ask} onClose={() => setAsked(null)} title={ask?.title ?? ''} footer={<div className="flex gap-2.5"><Button kind="plain" onClick={() => setAsked(null)}>Болих</Button><Button kind={asked === 'delete' ? 'stop' : 'main'} busy={busy} className="flex-1" onClick={() => asked && run(asked)}>{ask?.yes}</Button></div>}>
        <p>{ask?.text}</p>
      </Sheet>
    </>
  );
}

export function SearchButtons({ id, notify }: { id: number; notify: boolean }) {
  const [busy, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (what: 'on' | 'off' | 'delete', text: string) => start(async () => {
    const r = await safe(changeSearch(id, what));
    toast(r.ok ? text : r.message, { bad: !r.ok });
    if (r.ok) router.refresh();
  });
  return (
    <>
      <Button kind="plain" size="sm" disabled={busy} onClick={() => run(notify ? 'off' : 'on', notify ? 'Мэдэгдлийг зогсоолоо.' : 'Шинэ зар гарвал мэдэгдэнэ.')}>{notify ? 'Мэдэгдэл зогсоох' : 'Мэдэгдэл авах'}</Button>
      <Button kind="quiet" size="sm" disabled={busy} onClick={() => run('delete', 'Хайлтыг устгалаа.')}>Устгах</Button>
    </>
  );
}

export function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, start] = useTransition();
  const toast = useToast();
  return (
    // action= биш onSubmit: action дууссаны дараа React маягтыг цэвэрлэж, алдаатай бичсэнийг нь арчдаг.
    <form className="grid max-w-md gap-4" onSubmit={(e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      start(async () => {
        const r = await safe(saveProfile(form));
        setErrors(r.ok ? {} : r.fields);
        toast(r.ok ? 'Хадгаллаа.' : r.message, { bad: !r.ok });
      });
    }}>
      <Field id="name" label="Нэр" error={errors.name}><Input id="name" name="name" defaultValue={name} error={errors.name} /></Field>
      <Field id="phone" label="Утас" error={errors.phone} hint="Шинэ зар нэмэхэд өөрөө бөглөгдөнө"><Input id="phone" name="phone" type="tel" defaultValue={phone} error={errors.phone} /></Field>
      <p className="text-muted">Нэвтэрдэг хаяг: {email}</p>
      <Button type="submit" busy={busy} className="justify-self-start">Хадгалах</Button>
    </form>
  );
}
