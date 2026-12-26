import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { hasContact, site } from '@/config/site';

/** Орчны тохиргоо. Түлхүүр байхгүй хэсэг нь унахгүй: туршилтын горимоор ажиллана. */

/** Vercel-ийн диск рүү бичиж болдоггүй, процесс нь байнга ажилладаггүй: зураг, нууц, давтан ажил тэнд өөр замтай. */
export const onVercel = !!process.env.VERCEL;
export const isLocal = !onVercel && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(site.url);
export const dataDir = path.join(/* turbopackIgnore: true */ process.cwd(), process.env.DATA_DIR ?? '.data');

const has = (...names: string[]) => names.every((n) => !!process.env[n]?.trim());

/** Аль холболт жинхэнээсээ ажиллах вэ. */
export const connected = {
  google: () => has('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'),
  claude: () => has('ANTHROPIC_API_KEY') || has('ANTHROPIC_AUTH_TOKEN') || (!onVercel && process.env.CLAUDE_LOGIN === '1'),
  qpay: () => has('QPAY_CLIENT_ID', 'QPAY_CLIENT_SECRET', 'QPAY_INVOICE_CODE'),
  bank: () => has('BANK_NAME', 'BANK_ACCOUNT', 'BANK_OWNER'),
  messenger: () => has('MESSENGER_PAGE_ACCESS_TOKEN', 'MESSENGER_APP_SECRET', 'MESSENGER_VERIFY_TOKEN'),
  facebookAds: () => has('FB_ADS_ACCESS_TOKEN', 'FB_AD_ACCOUNT_ID', 'FB_PAGE_ID'),
  /** Зургийн файлын сан. Өгөгдлийн сан нь тусдаа: src/db/index.ts. */
  supabase: () => has('SUPABASE_URL', 'SUPABASE_SECRET_KEY'),
  cloudinary: () => has('CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'),
  contact: () => hasContact,
};

/** Зөвхөн өөрийн компьютер дээр: туршилтын төлбөр мэт жинхэнэ биш зүйлс. */
export const localTrial = () => isLocal && (process.env.NODE_ENV !== 'production' || process.env.LOCAL_LOGIN === '1');
/** Туршилтын хэрэглэгчээр нэвтрэх. Google холбогдмогц хаагдана. */
export const localLoginAllowed = () => localTrial() && !connected.google();

const store = globalThis as unknown as { __secret?: string };

/** Нэвтрэлт, гарын үсэгтэй холбоосын нууц. Тохируулаагүй бол өөрөө үүсгэнэ: локал дээр файлд, сервер дээр санд (boot.ts). */
export function appSecret(): string {
  const known = process.env.BETTER_AUTH_SECRET?.trim() || store.__secret;
  if (known) return known;
  if (!isLocal) throw new Error('Нууц түлхүүр алга: BETTER_AUTH_SECRET тавиагүй, сангаас ч уншиж амжаагүй байна.');
  const file = path.join(dataDir, 'secret');
  if (!existsSync(file)) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
  }
  return (store.__secret = readFileSync(file, 'utf8').trim());
}

/** Нэг зорилгод зориулсан гарын үсэг: өөр газар дахин ашиглаж болохгүй. */
export function sign(purpose: string, value: string): string {
  return createHmac('sha256', appSecret()).update(`${purpose}\n${value}`).digest('base64url').slice(0, 32);
}

export function sameText(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Хугацаатай, засаж болохгүй тэмдэгт: "<өгөгдөл>.<дуусах сек>.<гарын үсэг>" */
export function makeToken(purpose: string, value: string, ttlSeconds: number): string {
  const body = `${Buffer.from(value).toString('base64url')}.${Math.floor(Date.now() / 1000) + ttlSeconds}`;
  return `${body}.${sign(purpose, body)}`;
}

export function readToken(purpose: string, token: string): string | null {
  const m = /^([\w-]+)\.(\d+)\.([\w-]+)$/.exec(token);
  if (!m || !sameText(m[3], sign(purpose, `${m[1]}.${m[2]}`))) return null;
  if (Number(m[2]) < Date.now() / 1000) return null;
  return Buffer.from(m[1], 'base64url').toString('utf8');
}
