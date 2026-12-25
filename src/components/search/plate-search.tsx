import { Search } from 'lucide-react';

/** Нүүрний хайлт. */
export function PlateSearch({ defaultValue = '' }: { defaultValue?: string }) {
  return (
    <form action="/mashin" role="search" className="flex items-center gap-2 rounded-[14px] border border-ink/30 bg-plate p-1 pl-4 hover:border-ink/60 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ink">
      <label htmlFor="q" className="sr-only">Марк, загвар, үнэ, он</label>
      <input id="q" name="q" type="search" required enterKeyHint="search" autoComplete="off" defaultValue={defaultValue} placeholder="Prius 41, 25 сая"
        className="min-h-12 w-full min-w-0 bg-transparent text-lg outline-none" />
      <button className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-box bg-brand px-4 font-semibold hover:bg-brand-dark sm:px-6">
        <Search aria-hidden className="size-5" /><span className="max-sm:sr-only">Хайх</span>
      </button>
    </form>
  );
}
