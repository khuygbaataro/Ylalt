import type { Metadata } from 'next';
import { AdminNav } from '@/components/admin/nav';
import { getUser, isStaff } from '@/server/session';

export const metadata: Metadata = { title: 'Админ', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const LINKS = [
  { href: '/admin', label: 'Хянах' },
  { href: '/admin/zaruud', label: 'Зарууд' },
  { href: '/admin/tolbor', label: 'Төлбөр', admin: true },
  { href: '/admin/facebook', label: 'Facebook' },
  { href: '/admin/import', label: 'Импорт' },
  { href: '/admin/humuus', label: 'Хүмүүс', admin: true },
  { href: '/admin/tohirgoo', label: 'Тохиргоо', admin: true },
];

/** Эрхийг хуудас бүр өөрөө шалгана: layout зөвхөн цэсээ зурна. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await getUser();
  if (!u || !isStaff(u)) return children;
  return (
    <div className="mx-auto w-full max-w-7xl lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-6 lg:px-4">
      <div className="border-b border-line bg-plate lg:sticky lg:top-22 lg:self-start lg:border-b-0 lg:bg-transparent lg:pt-6">
        <AdminNav links={LINKS.filter((l) => !l.admin || u.role === 'admin').map(({ href, label }) => ({ href, label }))} />
      </div>
      <div className="min-w-0 px-4 py-5 lg:px-0 lg:py-6">{children}</div>
    </div>
  );
}
