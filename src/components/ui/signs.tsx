/** Замын тэмдэг, дугаараас санаа авсан жижиг тэмдгүүд. */

/** Он: 2012/2026. Улсын дугаар шиг. */
export function Plate({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-plate border border-ink/35 bg-plate px-1.5 text-[.875rem] leading-normal font-medium whitespace-nowrap ${className}`}>
      {children}
    </span>
  );
}

/** "Гол зам" ромбо, хар дээр шар. Зөвхөн VIP зард: сайтын үндсэн шар өнгөтэй андуурагдахгүй. */
export function VipSign({ size = 44, label }: { size?: number; label?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="shrink-0 drop-shadow-sm">
      <rect x="8" y="8" width="32" height="32" rx="4" transform="rotate(45 24 24)" className="fill-ink stroke-white" strokeWidth="1.5" />
      <rect x="12" y="12" width="24" height="24" rx="2" transform="rotate(45 24 24)" className={size >= 30 ? 'fill-none stroke-brand' : 'fill-brand'} strokeWidth="1.75" />
      {size >= 30 && <text x="24" y="28.6" textAnchor="middle" fontSize="13" className="num fill-brand">VIP</text>}
    </svg>
  );
}

const TONES = {
  good: 'bg-good-soft text-good', plain: 'bg-ink/7 text-ink', bad: 'bg-stop-soft text-stop', vip: 'bg-ink text-brand',
} as const;

export function Tag({ tone = 'plain', children, className = '' }: { tone?: keyof typeof TONES; children: React.ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-plate px-2 py-0.5 text-[.8125rem] font-medium ${TONES[tone]} ${className}`}>{children}</span>;
}
