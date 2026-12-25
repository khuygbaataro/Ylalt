import 'server-only';
import { DrizzleQueryError } from 'drizzle-orm';

/**
 * Лог, админы дэлгэцэд гарах алдаа. Drizzle алдааныхаа бичвэрт асуулгын утгуудыг (утас, имэйл, чат) хамт
 * бичдэг тул тэр хэсгийг хэзээ ч гаргахгүй: зөвхөн асуулга, Postgres-ийн код, талбарын нэр.
 */
export function errorText(e: unknown): string {
  if (e instanceof DrizzleQueryError) {
    const why = e.cause as { code?: string; constraint?: string; constraint_name?: string; column?: string } | undefined;
    const facts = [why?.code, why?.constraint ?? why?.constraint_name, why?.column].filter(Boolean).join(' ');
    return `Сангийн алдаа${facts ? ` (${facts})` : ''}: ${e.query.slice(0, 200)}`;
  }
  return (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 500);
}

/** Гүн дэх шалтгаанд нь асуулга нуугдсан байж болно (Better Auth, transaction). */
function chain(e: unknown): string {
  const out: string[] = [];
  for (let at = e, i = 0; at && i < 4; i++) {
    out.push(errorText(at));
    if (at instanceof DrizzleQueryError) break;
    at = at instanceof Error ? at.cause : null;
  }
  return out.join(' < ');
}

const where = (e: unknown): string =>
  e instanceof Error ? (e.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 6).join('\n') : '';

export function logError(what: string, e: unknown): void {
  console.error(`[${what}] ${chain(e)}\n${where(e)}`.trimEnd());
}
