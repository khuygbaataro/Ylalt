import Link from 'next/link';
import type { ComponentProps } from 'react';

/** Гол үйлдэл `main` (шар), хажууд нь бас чухал бол `dark` (хар). Хар дээр шар бичиг зөвхөн `vip`. */
const KINDS = {
  main: 'bg-brand text-ink hover:bg-brand-dark',
  dark: 'bg-ink text-white hover:bg-ink/85',
  plain: 'border border-line bg-plate text-ink hover:border-ink',
  quiet: 'text-ink hover:bg-ink/6',
  stop: 'bg-stop text-white hover:bg-stop/90',
  vip: 'bg-ink text-brand hover:bg-ink/85',
} as const;
const SIZES = { sm: 'min-h-9 px-3 text-[.875rem]', md: 'min-h-11 px-4 text-[.9375rem]', lg: 'min-h-13 px-6 text-base' } as const;
type Look = { kind?: keyof typeof KINDS; size?: keyof typeof SIZES };

export const buttonClass = ({ kind = 'main', size = 'md' }: Look = {}, extra = '') =>
  `inline-flex shrink-0 items-center justify-center gap-2 rounded-box font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 ${KINDS[kind]} ${SIZES[size]} ${extra}`;

export function Button({ kind, size, className, type = 'button', busy, children, ...rest }: ComponentProps<'button'> & Look & { busy?: boolean }) {
  return (
    <button type={type} className={buttonClass({ kind, size }, className)} aria-busy={busy} disabled={busy || rest.disabled} {...rest}>
      {busy && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {children}
    </button>
  );
}

export function ButtonLink({ kind, size, className, ...rest }: ComponentProps<typeof Link> & Look) {
  return <Link className={buttonClass({ kind, size }, className)} {...rest} />;
}
