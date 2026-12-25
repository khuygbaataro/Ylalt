import type { ReactNode } from 'react';

/** Урт бичвэртэй хуудас: тусламж, нөхцөл, нууцлал. */
export function Prose({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <article className="wrap max-w-3xl! py-6 sm:py-9">
      <h1>{title}</h1>
      {intro && <div className="mt-2 text-lg">{intro}</div>}
      <div className="mt-8 grid gap-9 [&_a]:link [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_section]:scroll-mt-24 [&_section>*+*]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">{children}</div>
    </article>
  );
}

export const Draft = () => <p className="rounded-box border-2 border-dashed border-line p-3 text-[.9375rem] text-muted">Ноорог. Компанийн нэр, регистр, хаягаа нэмж, хуульчаар шалгуулсны дараа нийтэд гаргана.</p>;
