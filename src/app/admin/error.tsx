'use client';
import { Button } from '@/components/ui/button';

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid justify-items-start gap-4 py-6">
      <h1>Мэдээллийг уншиж чадсангүй</h1>
      <p className="max-w-prose">Сервер эсвэл өгөгдлийн сантай холбогдоход алдаа гарлаа. Дахин оролдоод болохгүй бол серверийн бүртгэлийг шалгана уу.</p>
      <Button onClick={reset}>Дахин оролдох</Button>
    </div>
  );
}
