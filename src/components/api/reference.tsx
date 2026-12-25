import type { ReactNode } from 'react';
import type { Access, ObjectSchema, OpenApi, Operation, Prop } from '@/server/api/openapi';
import { Tag } from '../ui/signs';

/** Лавлах хэсэг бүхэлдээ OpenAPI тодорхойлолтоос гарна: гараар бичсэн талбар энд байхгүй. */

const TYPES: Record<string, string> = { string: 'бичвэр', integer: 'бүхэл тоо', number: 'тоо', boolean: 'тийм эсвэл үгүй', array: 'жагсаалт', object: 'объект', null: 'хоосон' };
const ACCESS: Record<Access, string> = { open: 'Түлхүүргүй ч болно', read: 'Унших түлхүүр', write: 'Бичих эрхтэй түлхүүр' };
/** Олон газар давтагддаг том хэлбэрүүдийг доор нь нэг л удаа харуулна. */
const SHARED: Record<string, string> = { ListingInput: 'Зар нэмэх, засах талбарууд', Listing: 'Зарын хариу', OwnListing: 'Өөрийн зарын нэмэлт талбарууд' };
const LINK: Record<string, string> = { ListingPatch: 'ListingInput' };

function typeOf(p: Prop): string {
  if (p.$ref) return TYPES.object;
  const parts = [p.type, ...((p.anyOf as Prop[] | undefined) ?? []).map((x) => x.type)].flat().filter((t): t is string => !!t);
  return [...new Set(parts)].map((t) => TYPES[t] ?? t).join(' эсвэл ') || TYPES.string;
}

function Fields({ rows }: { rows: { name: string; type: string; must?: boolean; text?: string }[] }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map((r) => (
        <div key={r.name} className="py-2 sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
          <dt><code className="font-semibold break-all">{r.name}</code><span className="block text-sm text-muted">{r.type}{r.must && <b className="text-ink">, заавал</b>}</span></dt>
          <dd className="text-[.9375rem] leading-snug break-words">{r.text}</dd>
        </div>
      ))}
    </dl>
  );
}

const rowsOf = (s: ObjectSchema, must: boolean, skip: string[] = []) => Object.entries(s.properties).filter(([n]) => !skip.includes(n))
  .map(([name, p]) => ({ name, type: typeOf(p), text: p.description, must: must && s.required?.includes(name) }));

const refName = (o: unknown): string | null => /#\/components\/schemas\/(\w+)/.exec(JSON.stringify(o ?? ''))?.[1] ?? null;

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mt-4"><h4 className="mb-1.5 font-semibold">{title}</h4>{children}</div>;
}

function Shape({ doc, name, must }: { doc: OpenApi; name: string; must: boolean }) {
  const shared = LINK[name] ?? name;
  if (SHARED[shared]) return <p><a href={`#${shared}`}>{SHARED[shared]}</a>{LINK[name] && '. Зөвхөн өөрчлөх талбараа илгээнэ.'}</p>;
  return <Fields rows={rowsOf(doc.components.schemas[name], must)} />;
}

const BOX = 'rounded-box border border-line bg-plate [&[open]>summary]:border-b';
const HEAD = 'flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 border-line px-4 py-2.5 hover:bg-ink/4';

function Endpoint({ doc, path, method, op }: { doc: OpenApi; path: string; method: string; op: Operation }) {
  const sent = refName(op.requestBody);
  const back = refName(Object.entries(op.responses).find(([c]) => c.startsWith('2'))?.[1]);
  return (
    <details className={BOX}>
      <summary className={HEAD}><Tag tone={method === 'get' ? 'good' : 'plain'}>{method.toUpperCase()}</Tag><code className="font-semibold break-all">{path}</code><span className="text-muted">{op.summary}</span></summary>
      <div className="p-4">
        {op.description && <p>{op.description}</p>}
        <p className="text-muted">{ACCESS[op['x-access']]}</p>
        {op.parameters && <Part title="Параметр"><Fields rows={op.parameters.map((p) => ({ name: p.name, type: typeOf(p.schema), must: p.required, text: p.description }))} /></Part>}
        {sent && <Part title="Илгээх нь"><Shape doc={doc} name={sent} must /></Part>}
        {back && <Part title="Хариу"><Shape doc={doc} name={back} must={false} /></Part>}
      </div>
    </details>
  );
}

export function Reference({ doc }: { doc: OpenApi }) {
  const base = Object.keys(doc.components.schemas.Listing.properties);
  return (
    <div className="grid gap-2.5 *:min-w-0">
      {Object.entries(doc.paths).flatMap(([path, ops]) => Object.entries(ops).map(([method, op]) => <Endpoint key={method + path} {...{ doc, path, method, op }} />))}
      <h3 className="mt-5">Талбарууд</h3>
      {Object.entries(SHARED).map(([name, title]) => (
        <details key={name} id={name} className={`${BOX} scroll-mt-24`}>
          <summary className={HEAD}><span className="font-semibold">{title}</span><code className="text-muted">{name}</code></summary>
          <div className="p-4"><Fields rows={rowsOf(doc.components.schemas[name], name === 'ListingInput', name === 'OwnListing' ? base : [])} /></div>
        </details>
      ))}
    </div>
  );
}

export function Errors({ codes }: { codes: Record<number, { code: string; help: string }> }) {
  return <Fields rows={Object.entries(codes).map(([status, { code, help }]) => ({ name: code, type: status, text: help }))} />;
}
