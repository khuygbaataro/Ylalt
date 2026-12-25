import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChatTest } from '@/components/messenger/chat-test';
import { connected, isLocal } from '@/server/env';

export const metadata: Metadata = { title: 'Messenger туршилт', robots: { index: false } };

export default function MessengerTestPage() {
  if (!isLocal) notFound();
  return (
    <div className="wrap max-w-2xl! py-6">
      <h1>Messenger туршилт</h1>
      <p className="mt-1.5">Facebook хуудасны чатанд бичсэнтэй адил ажиллана. Зөвхөн энэ компьютер дээр, Facebook руу юу ч явахгүй. {connected.messenger() ? 'Жинхэнэ хуудас холбогдсон.' : 'Жинхэнэ хуудас одоогоор холбогдоогүй.'}</p>
      <ChatTest />
    </div>
  );
}
