import type { ComponentProps, ReactNode } from 'react';

const BOX = 'w-full rounded-box border bg-plate px-3 text-ink transition-colors focus-visible:outline-offset-0 disabled:opacity-60';
export const inputClass = (error?: boolean) => `${BOX} min-h-11 ${error ? 'border-stop' : 'border-line hover:border-ink/50'}`;

/** Нэр, тайлбар, алдаатай талбар. Дотор нь input-ийг id, aria-describedby-тай нь өгнө. */
export function Field({ id, label, hint, error, children, className = '' }: {
  id: string; label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-[.9375rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-[.9375rem] font-medium text-stop">{error}</p>}
    </div>
  );
}

type Own = { error?: string | boolean };
export function Input({ error, className = '', ...rest }: ComponentProps<'input'> & Own) {
  return <input aria-invalid={!!error} aria-describedby={error ? `${rest.id}-error` : undefined} className={`${inputClass(!!error)} ${className}`} {...rest} />;
}
export function Select({ error, className = '', ...rest }: ComponentProps<'select'> & Own) {
  return <select aria-invalid={!!error} className={`${inputClass(!!error)} chevron pr-9 ${className}`} {...rest} />;
}
export function Textarea({ error, className = '', ...rest }: ComponentProps<'textarea'> & Own) {
  return <textarea aria-invalid={!!error} className={`${inputClass(!!error)} py-2.5 ${className}`} {...rest} />;
}

/** Нэг товшоод сонгох сонголт. type="radio" бол нэгийг, "checkbox" бол олныг. */
export function Chip({ children, className = '', ...rest }: Omit<ComponentProps<'input'>, 'size'>) {
  return (
    <label className={`inline-flex min-h-11 items-center rounded-box border border-line bg-plate px-3.5 font-medium transition-colors select-none hover:border-ink/50 has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink has-disabled:opacity-50 ${className}`}>
      <input className="sr-only" {...rest} />
      {children}
    </label>
  );
}

export function Check({ children, className = '', ...rest }: ComponentProps<'input'>) {
  return (
    <label className={`flex min-h-10 items-start gap-2.5 py-1.5 ${className}`}>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-ink" {...rest} />
      <span>{children}</span>
    </label>
  );
}
