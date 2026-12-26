import 'server-only';
import { isIP } from 'node:net';
import { sign } from './env';
import { today } from './stats';

/** Хүсэлт илгээгчийг нэргүйгээр таних. IP хаяг санд, логт хэзээ ч орохгүй: зөвхөн эндээс гарсан тэмдгийг ашиглана. */

type Head = Pick<Headers, 'get'>;
const lastOf = (value: string | null) => value?.split(',').at(-1)?.trim() ?? '';

/**
 * IP толгойг хэн ч хуурамчаар бичиж чадна. Тиймээс байршуулсан газрын өөрөө тавьдаг ганц толгойг,
 * эсвэл хамгийн сүүлчийн proxy-гийн нэмсэн баруун захын хаягийг л уншина.
 */
function ipOf(h: Head): string {
  const name = process.env.CLIENT_IP_HEADER?.trim() || (process.env.VERCEL ? 'x-real-ip' : 'x-forwarded-for');
  const ip = [lastOf(h.get(name)), lastOf(h.get('x-forwarded-for'))].find((v) => isIP(v)) ?? '';
  const v4 = /^::ffff:([\d.]+)$/i.exec(ip)?.[1];
  if (v4 || !ip.includes(':')) return v4 ?? ip;
  // IPv6-д нэг хүн /64 бүлгийг бүхэлд нь авдаг: эхний хагасаар нь тоолно.
  const [head, tail] = ip.toLowerCase().split('::').map((side) => side.split(':').filter(Boolean));
  const all = tail ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  return all.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

/** Нэг сүлжээний тэмдэг. Өдөр бүр солигдоно, буцааж тайлах боломжгүй. */
export const markOf = (h: Head): string => sign('visitor', `${today()}|${ipOf(h)}`).slice(0, 16);

/** Нэг зочны тэмдэг: гар утасны сүлжээний олон хүн нэг IP-тэй тул browser-ээр нь ялгана. Хүнийг үүгээр, роботыг сүлжээгээр нь хязгаарлана. */
export const visitorOf = (h: Head): string => sign('visitor', `${markOf(h)}|${h.get('user-agent') ?? ''}`).slice(0, 16);

export const MARK_HEADER = 'x-client-mark';

/** Better Auth зөвхөн IP хэлбэртэй утга авч, санд бичдэг. Жинхэнэ хаягийн оронд тэмдгээ тийм хэлбэрт оруулж өгнө. */
export function hideIp(req: Request): Request {
  const headers = new Headers(req.headers);
  const hex = Buffer.from(markOf(req.headers), 'base64url').toString('hex');
  headers.set(MARK_HEADER, `${hex.slice(0, 16).replace(/(.{4})(?=.)/g, '$1:')}::1`);
  return new Request(req, { headers });
}
