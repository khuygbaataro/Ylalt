'use client';
import { Copy, ExternalLink } from 'lucide-react';
import { inApp, outsideLink } from '@/lib/in-app';
import { absoluteUrl } from '@/config/site';
import { Button, buttonClass } from '../ui/button';
import { useToast } from '../ui/toast';

/** Facebook мэтийн дотор Google нэвтрэлт ажилладаггүй: яг энэ хуудсыг утасны браузераар нээлгэнэ. */
export function OpenOutside({ path, agent }: { path: string; agent: string }) {
  const toast = useToast();
  const url = absoluteUrl(path);
  const link = outsideLink(url, agent);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Холбоосыг хууллаа. Chrome эсвэл Safari-д тавиад нээгээрэй.');
    } catch {
      toast('Хуулж чадсангүй. Дэлгэцийн буланд байгаа «…» цэсээр нээгээрэй.', { bad: true });
    }
  };
  return (
    <div className="grid gap-3">
      <p><b>{inApp(agent) ?? 'Энэ програм'} дотор Google-ээр нэвтрэх боломжгүй.</b> Chrome эсвэл Safari-аар нээгээд үргэлжлүүлээрэй.</p>
      {/* iPhone дээрх Facebook ийм холбоосыг зөвхөн window.open-оор нээдэг. */}
      {link && <a href={link} onClick={(e) => { if (link.startsWith('x-safari')) { e.preventDefault(); window.open(link); } }} className={buttonClass({ size: 'lg' }, 'w-full')}><ExternalLink aria-hidden className="size-5" />Браузераар нээх</a>}
      <p className="text-[.9375rem] leading-snug text-muted">{link ? 'Нээгдэхгүй бол дэлгэцийн' : 'Дэлгэцийн'} буланд байгаа «…» дээр дараад Chrome эсвэл Safari-аар нээхийг сонгоно.</p>
      <Button kind="plain" onClick={copy}><Copy aria-hidden className="size-5" />Холбоос хуулах</Button>
    </div>
  );
}
