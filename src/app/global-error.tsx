'use client';
import { Logo } from '@/components/site/logo';
import { Button } from '@/components/ui/button';
import { site } from '@/config/site';
import './globals.css';

/** Сайтын эзэн л засаж чадах саатал (src/db/index.ts, DatabaseSetup): юу хийхийг нь хэлж өгнө. */
const OWNER: Record<string, { title: string; text: string }> = {
  NO_DATABASE: {
    title: 'Сайтыг бэлтгэж байна',
    text: 'Сайтын эзэнд: өгөгдлийн сан холбоогүй байна. Vercel дээр төслөө нээж, «Storage» хэсэгт Supabase сан үүсгээд холбоно. Байршлыг нь Dublin, Ireland гэж сонгоно. Дараа нь «Deployments» хэсгийн хамгийн дээд мөрийн гурван цэг дээр дарж «Redeploy» сонгоно.',
  },
  WRONG_DATABASE: {
    title: 'Сайт түр нээгдэхгүй байна',
    text: 'Сайтын эзэнд: өгөгдлийн сан сайтыг оруулсангүй. Supabase дээр төслөө нээнэ. Зогссон байвал «Resume project» дарна. Ажиллаж байвал «Connect», «Transaction pooler» хэсгийн хаягийг хуулж, Vercel дээрх сангийн хаягийг солино. Нууц үгээ хаяг дотор нь бичсэн эсэхээ шалгаад «Redeploy» хийнэ.',
  },
};

/** Дээд цэс нь ч зурагдаагүй үед бүх хуудсыг орлоно: ихэвчлэн санд холбогдож чадаагүй байдаг. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { title, text } = OWNER[error.digest ?? ''] ?? {
    title: 'Сайтыг нээж чадсангүй', text: 'Манай талд саатал гарлаа. Дахин оролдоод болохгүй бол хэсэг хугацааны дараа нээгээрэй.',
  };
  return (
    <html lang="mn">
      <body className="wrap grid min-h-dvh content-center justify-items-start gap-4 py-12">
        <title>{`${title} | ${site.name}`}</title>
        <Logo className="mb-4 h-8" />
        <h1>{title}</h1>
        <p className="max-w-prose">{text}</p>
        <Button onClick={retry}>Дахин оролдох</Button>
      </body>
    </html>
  );
}
