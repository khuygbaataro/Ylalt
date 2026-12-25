import type { Metadata } from 'next';
import Link from 'next/link';
import { SavedList } from '@/components/my/saved-list';
import { getUser } from '@/server/session';

export const metadata: Metadata = { title: 'Хадгалсан машин', robots: { index: false } };

export default async function SavedPage() {
  const user = await getUser();
  return (
    <div className="wrap py-6 sm:py-9">
      <h1>Хадгалсан машин</h1>
      {!user && <p className="mt-1 text-muted">Одоогоор зөвхөн энэ төхөөрөмж дээр хадгалагдана. <Link href="/nevtreh?next=/hadgalsan" className="link">Нэвтэрвэл</Link> бусад төхөөрөмжөөс ч харагдана.</p>}
      <SavedList />
    </div>
  );
}
