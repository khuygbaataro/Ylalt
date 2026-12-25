import { site } from '@/config/site';

/**
 * Зурсан нэр «ЯЛАЛТ». Эхний «Л» нь Victory-гийн «V»-г хөмөрсөн хэлбэр, дундуур нь тэнгэрийн хаяа руу явах шар зам: icon.svg-тэй адил.
 * Үсгийг хэсэгчлэн өөр өнгөөр будахгүй: «ЯЛ» гэж тусдаа уншигдана.
 * Нэрээ дахин сольвол энэ зураг, src/app/icon.svg хоёрыг шинээр зурж, scripts/brand.mjs ажиллуулна.
 */
const LETTERS = [
  [0, 'M84 0V100H58V63H56L31 100H0L29 60C11 56 0 46 0 31.5C0 11 14 0 36 0ZM58 21H39C30.5 21 26.5 25 26.5 31.5C26.5 38.5 30.5 42 39 42H58Z'],
  [91, 'M37 0H67L104 100H76L52 34L28 100H0Z'],
  [200, 'M37 0H67L104 100H76L70.5 85H33.5L28 100H0ZM52 34L40.7 65H63.3Z'],
  [309, 'M37 0H67L104 100H76L52 34L28 100H0Z'],
  [394, 'M0 0H90V21.5H58V100H32V21.5H0Z'],
] as const;

export function Logo({ className = 'h-7' }: { className?: string }) {
  return (
    <span className="inline-block">
      <span className="sr-only">{site.name}</span>
      <svg viewBox="0 0 484 100" aria-hidden className={`block w-auto ${className}`} fill="currentColor" fillRule="evenodd">
        <path className="fill-brand" d="M143 34L167 100H119Z" />
        {LETTERS.map(([x, d]) => <path key={x} transform={`translate(${x} 0)`} d={d} />)}
      </svg>
    </span>
  );
}
