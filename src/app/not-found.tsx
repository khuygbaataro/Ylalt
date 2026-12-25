import { ButtonLink } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="wrap grid min-h-[60vh] content-center justify-items-start gap-4 py-12">
      <h1>Энэ хуудас алга</h1>
      <p className="max-w-prose">Зар нь зарагдсан эсвэл хаяг нь өөрчлөгдсөн байж магадгүй.</p>
      <div className="flex flex-wrap gap-2.5"><ButtonLink href="/mashin">Машин хайх</ButtonLink><ButtonLink href="/" kind="plain">Нүүр хуудас</ButtonLink></div>
    </div>
  );
}
