'use client';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="wrap grid min-h-[60vh] content-center justify-items-start gap-4 py-12">
      <h1>Хуудсыг нээж чадсангүй</h1>
      <p className="max-w-prose">Манай талд саатал гарлаа. Дахин оролдоод болохгүй бол хэсэг хугацааны дараа нээгээрэй.</p>
      <Button onClick={retry}>Дахин оролдох</Button>
    </div>
  );
}
