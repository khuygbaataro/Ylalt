import Link from 'next/link';
import { site } from '@/config/site';
import { formatPhone } from '@/domain/format';
import { Logo } from './logo';

const GROUPS = [
  { title: 'Машин авах', links: [['/mashin', 'Бүх машин'], ['/zuvluh', 'AI зөвлөх'], ['/unelgee', 'Үнийн лавлах'], ['/hudaldaa', 'Авто худалдаа']] },
  { title: 'Машин зарах', links: [['/zar-oruulah', 'Зар нэмэх'], ['/minii', 'Миний зарууд'], ['/tuslamj#vip', 'VIP зар гэж юу вэ?'], ['/hugjuulegch', 'API холболт']] },
  { title: 'Тусламж', links: [['/tuslamj', 'Түгээмэл асуулт'], ['/tuslamj#ayulgui', 'Луйвраас сэргийлэх'], ['/nuhtsul', 'Үйлчилгээний нөхцөл'], ['/nuutslal', 'Нууцлалын бодлого']] },
] as const;

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="wrap grid grid-cols-2 gap-x-4 gap-y-8 py-10 sm:grid-cols-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-lg:col-span-full">
          <Logo className="h-7" />
          <p className="mt-2 max-w-xs text-muted">{site.slogan}</p>
          {(site.supportPhone || site.supportEmail) && (
            <p className="mt-3">
              {site.supportPhone && <a href={`tel:${site.supportPhone}`} className="block font-semibold hover:underline">{formatPhone(site.supportPhone)}</a>}
              {site.supportEmail && <a href={`mailto:${site.supportEmail}`} className="block hover:underline">{site.supportEmail}</a>}
            </p>
          )}
        </div>
        {GROUPS.map((g) => (
          <nav key={g.title} aria-label={g.title} className="max-sm:last:col-span-full">
            <h2 className="text-base!">{g.title}</h2>
            <ul className="mt-2">
              {g.links.map(([href, label]) => <li key={href}><Link href={href} className="inline-block py-1.5 text-muted hover:text-ink hover:underline">{label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
