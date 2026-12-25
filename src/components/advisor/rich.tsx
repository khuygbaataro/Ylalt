import Link from 'next/link';
import type { ReactNode } from 'react';

/** Зөвлөхийн бичвэр: догол мөр, жагсаалт, **тод**, зөвхөн сайтын доторх [холбоос](/зам). Бусад нь энгийн бичвэр хэвээр. */
export function Rich({ text }: { text: string }) {
  return text.trim().split(/\n{2,}/).map((block, i) => {
    const lines = block.split('\n');
    const from = lines.findIndex((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l));
    if (from === -1) return <p key={i} className="whitespace-pre-line not-first:mt-3">{inline(block)}</p>;
    return (
      <div key={i} className="not-first:mt-3">
        {from > 0 && <p>{inline(lines.slice(0, from).join('\n'))}</p>}
        <ul className="mt-1.5 list-disc pl-5">{lines.slice(from).map((l, j) => <li key={j} className="mt-1">{inline(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))}</li>)}</ul>
      </div>
    );
  });
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(\/(?!\/)[^)\s]*\))/).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <b key={i}>{part.slice(2, -2)}</b>;
    const link = /^\[([^\]]+)\]\((\/[^)]*)\)$/.exec(part);
    return link ? <Link key={i} href={link[2]} className="link">{link[1]}</Link> : part;
  });
}
