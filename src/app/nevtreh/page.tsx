import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { OpenOutside } from '@/components/site/open-outside';
import { Button } from '@/components/ui/button';
import { site } from '@/config/site';
import { inApp } from '@/lib/in-app';
import { safeNext } from '@/lib/next-path';
import { connected, isLocal, localLoginAllowed } from '@/server/env';
import { getUser } from '@/server/session';
import { googleLogin, testLogin } from './actions';

export const metadata: Metadata = { title: 'Нэвтрэх', robots: { index: false } };

const WHY = new Map([
  ['access_denied', 'Google дээр цуцалсан байна. Нэвтрэх бол доорх товчийг дахин дарна уу.'],
  ['state_mismatch', 'Нэвтрэх хугацаа дууссан байна. Дахин оролдоно уу.'],
  ['BANNED', 'Энэ бүртгэлийг хаасан тул нэвтрэх боломжгүй.'],
]);
if (isLocal) WHY.set('invalid_code', 'Google түлхүүрийг зөвшөөрсөнгүй. .env.local файлын GOOGLE_CLIENT_SECRET-ийг шалгаарай.');

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; error?: string | string[] }> }) {
  const { next: raw, error } = await searchParams;
  const next = safeNext(raw);
  if (await getUser()) redirect(next);
  const selling = next.startsWith('/zar-oruulah');
  const agent = (await headers()).get('user-agent') ?? '';
  return (
    <div className="wrap grid min-h-[70vh] place-items-center py-10">
      <div className="w-full max-w-md rounded-board border border-line bg-plate p-5 sm:p-9">
        <h1 className="text-[1.625rem]!">{selling ? 'Нэвтрээд зараа нэмээрэй' : 'Нэвтрэх'}</h1>
        <p className="mt-2 text-muted">Gmail хаягаараа нэг дарж орно. Шинэ нууц үг хэрэггүй.</p>
        {error && <p role="alert" className="mt-4 rounded-box bg-stop-soft p-3 font-semibold text-stop">{WHY.get([error].flat()[0]) ?? 'Нэвтэрч чадсангүй. Дахин оролдоно уу.'}</p>}
        {inApp(agent) ? <div className="mt-6"><OpenOutside path={`/nevtreh?next=${encodeURIComponent(next)}`} agent={agent} /></div> : <form action={googleLogin} className="mt-6">
          <input type="hidden" name="next" value={next} />
          <Button type="submit" kind="plain" size="lg" disabled={!connected.google()} className="w-full border-ink! px-3! whitespace-normal!"><Google />Google-ээр үргэлжлүүлэх</Button>
        </form>}
        {!connected.google() && !localLoginAllowed() && <p className="mt-3 text-muted">Google нэвтрэлтийг тохируулж байна.</p>}
        {localLoginAllowed() && (
          <form action={testLogin} className="mt-6 rounded-box border-2 border-dashed border-line p-4">
            <input type="hidden" name="next" value={next} />
            <p className="font-semibold">Туршилтын нэвтрэлт</p>
            <p className="mb-3 text-[.9375rem] leading-snug text-muted">Google-ийн түлхүүр оруулаагүй тул энэ компьютер дээр ингэж орно. Нийтэд гаргахад энэ хэсэг байхгүй.</p>
            <div className="grid gap-2 sm:grid-cols-2"><Button type="submit" name="role" value="user">Хэрэглэгчээр</Button><Button type="submit" name="role" value="admin" kind="plain">Админаар</Button></div>
          </form>
        )}
        <p className="mt-6 text-[.9375rem] leading-snug text-muted">Нэвтэрснээр {site.nameOf} <Link href="/nuhtsul" className="underline underline-offset-4">үйлчилгээний нөхцөл</Link>, <Link href="/nuutslal" className="underline underline-offset-4">нууцлалын бодлогыг</Link> зөвшөөрнө. Утас, байршлыг тань зар нийтлэх үед тусад нь асууна.</p>
      </div>
    </div>
  );
}

const Google = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-5"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.500 5.500 0 0 1-2.400 3.600v3h3.900c2.200-2.100 3.500-5.200 3.500-8.800Z" /><path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3a7.200 7.200 0 0 1-10.800-3.800H1.300v3.100A12 12 0 0 0 12 24Z" /><path fill="#FBBC05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600h-4a12 12 0 0 0 0 10.800l4-3.100Z" /><path fill="#EA4335" d="M12 4.800c1.800 0 3.400.6 4.600 1.800L20 3.200A12 12 0 0 0 1.300 6.600l4 3.100A7.200 7.200 0 0 1 12 4.800Z" /></svg>
);
