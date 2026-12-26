import 'server-only';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { site } from '@/config/site';
import { db } from '@/db';
import { account, rateLimit, session, user, verification } from '@/db/schema';
import { MARK_HEADER } from './client';
import { appSecret, connected, isLocal, localLoginAllowed } from './env';
import { ready } from './ready';

const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

const make = () => betterAuth({
  appName: site.name,
  baseURL: site.url,
  secret: appSecret(),
  database: drizzleAdapter(db, { provider: 'pg', schema: { user, session, account, verification, rateLimit } }),
  socialProviders: connected.google()
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          prompt: 'select_account',
        },
      }
    : {},
  // Нууц үгээр нэвтрэх нь зөвхөн локал туршилтын хэрэглэгчид хэрэгтэй.
  emailAndPassword: { enabled: localLoginAllowed(), autoSignIn: true },
  user: {
    additionalFields: {
      role: { type: 'string', defaultValue: 'user', input: false },
      phone: { type: 'string', required: false, input: false },
      phoneVerifiedAt: { type: 'date', required: false, input: false },
      dealerId: { type: 'number', required: false, input: false },
      banned: { type: 'boolean', defaultValue: false, input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
  account: { encryptOAuthTokens: true },
  rateLimit: { enabled: true, storage: 'database', modelName: 'rateLimit' },
  // Хугацаа дууссан мэт алдаанд сангийн өөрийнх нь англи хуудас биш, нэвтрэх хуудас гарна.
  onAPIError: { errorURL: '/nevtreh' },
  advanced: {
    useSecureCookies: !isLocal,
    // Google дээр нууц үг, утасны баталгаа удаж болно. Сангийн 5 минутыг сервер талын бүртгэлтэй нь (10 минут) тэнцүүлнэ.
    cookies: { state: { attributes: { maxAge: 60 * 10 } } },
    database: { generateId: () => crypto.randomUUID() },
    ipAddress: { ipAddressHeaders: [MARK_HEADER] },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (data) => ({
          data: {
            ...data,
            role: data.emailVerified && adminEmails().includes(data.email.toLowerCase()) ? 'admin' : 'user',
          },
        }),
      },
    },
    session: {
      create: {
        before: async (data) => {
          const [u] = await db.select().from(user).where(eq(user.id, data.userId));
          if (u?.banned) throw new APIError('FORBIDDEN', { code: 'BANNED', message: 'Таны бүртгэлийг хаасан байна.' });
          // ADMIN_EMAILS-д бүртгүүлсний дараа нэмсэн ч дараагийн нэвтрэлтээр үйлчилнэ.
          if (u && u.role !== 'admin' && u.emailVerified && adminEmails().includes(u.email.toLowerCase())) {
            await db.update(user).set({ role: 'admin' }).where(eq(user.id, u.id));
          }
          return { data: { ...data, ipAddress: null, userAgent: null } };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
let made: ReturnType<typeof make> | undefined;

/** Анх хэрэглэхэд л үүсгэнэ: нууц түлхүүр сервер ассаны дараа л бэлэн болдог. */
export async function auth(): Promise<ReturnType<typeof make>> {
  await ready();
  return (made ??= make());
}
