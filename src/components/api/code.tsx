'use client';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui/button';
import { useToast } from '../ui/toast';

export function CopyButton({ text, label = 'Хуулах', small }: { text: string; label?: string; small?: boolean }) {
  const toast = useToast();
  return (
    <Button kind="plain" size="sm" className="min-h-11!" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Хууллаа.'), () => toast('Хуулж чадсангүй. Гараараа сонгож хуулна уу.', { bad: true }))}>
      <Copy aria-hidden className="size-4" /><span className={small ? 'max-sm:sr-only' : ''}>{label}</span>
    </Button>
  );
}

/** Жишээ код. Хэд хэдэн хэл байвал сонгож үзнэ. */
export function Code({ samples }: { samples: { name: string; code: string }[] }) {
  const [at, setAt] = useState(0);
  const { code } = samples[at];
  return (
    <div className="overflow-hidden rounded-box border border-line bg-plate">
      <div className="flex items-center justify-between gap-2 border-b border-line p-1.5 pl-2">
        <div className="flex flex-wrap gap-1">
          {samples.map((s, i) => (samples.length > 1
            ? <button key={s.name} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className="min-h-11 rounded-box px-3 font-semibold not-aria-pressed:hover:bg-ink/6 aria-pressed:bg-ink aria-pressed:text-white">{s.name}</button>
            : <span key={s.name} className="px-2 font-semibold">{s.name}</span>))}
        </div>
        <CopyButton text={code} small={samples.length > 1} />
      </div>
      <pre tabIndex={0} className="overflow-x-auto p-4 text-[.875rem] leading-relaxed"><code>{code}</code></pre>
    </div>
  );
}
