import 'server-only';
import { lookup as dnsLookup } from 'node:dns';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { isLocal } from './env';
import { AppError } from './errors';

/**
 * Хэрэглэгчийн өгсөн хаяг руу хандах цорын ганц зам (webhook, дилерийн feed, API-аар ирсэн зураг).
 * Дотоод сүлжээ рүү хандуулах оролдлогыг холболт тогтоох агшинд нь IP-гээр хаана.
 */
const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7],
  ['fe80::', 10], ['ff00::', 8],
] as const) blocked.addSubnet(net, bits, 'ipv6');

export function isPrivateAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return blocked.check(mapped[1], 'ipv4');
  if (/^::ffff:/i.test(ip)) return true;
  return blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}

const guardedLookup: LookupFunction = (host, options, done) => {
  dnsLookup(host, { ...options, all: true }, (err, found) => {
    if (err) return done(err, '', 0);
    const list = found.filter((a) => !isPrivateAddress(a.address));
    if (!list.length) return done(new Error('Дотоод хаяг руу хандахгүй'), '', 0);
    if (options.all) (done as unknown as (e: null, list: typeof found) => void)(null, list);
    else done(null, list[0].address, list[0].family);
  });
};

export type SafeResponse = { status: number; headers: Record<string, string | string[] | undefined>; body: Buffer };

export async function safeFetch(
  target: string,
  options: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number; maxBytes?: number; redirects?: number } = {},
): Promise<SafeResponse> {
  const { method = 'GET', headers = {}, body, timeoutMs = 10_000, maxBytes = 5 * 1024 * 1024, redirects = 2 } = options;
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw new AppError('Хаяг буруу байна.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // Локал туршилтад өөрийн компьютер дээрх сервер рүү хандаж болно.
  const local = isLocal && (host === 'localhost' || host === '127.0.0.1');
  if (!local && url.protocol !== 'https:') throw new AppError('Зөвхөн https хаяг зөвшөөрнө.');
  if (!local && isIP(host) && isPrivateAddress(host)) throw new AppError('Энэ хаяг руу хандах боломжгүй.');
  if (url.username || url.password) throw new AppError('Хаягт нэр, нууц үг бичихгүй.');

  const res = await new Promise<SafeResponse>((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = send(url, {
      method, headers: { 'user-agent': 'ylalt-bot/1.0', ...(body ? { 'content-length': String(Buffer.byteLength(body)) } : {}), ...headers },
      lookup: local ? undefined : guardedLookup, signal: AbortSignal.timeout(timeoutMs),
    }, (r) => {
      const chunks: Buffer[] = [];
      let size = 0;
      r.on('data', (c: Buffer) => {
        size += c.length;
        if (size > maxBytes) req.destroy(new Error('Хариу хэт том байна'));
        else chunks.push(c);
      });
      r.on('end', () => resolve({ status: r.statusCode ?? 0, headers: r.headers, body: Buffer.concat(chunks) }));
      r.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });

  const next = res.headers.location;
  if (res.status >= 300 && res.status < 400 && typeof next === 'string' && method === 'GET' && redirects > 0) {
    return safeFetch(new URL(next, url).href, { ...options, redirects: redirects - 1 });
  }
  return res;
}
