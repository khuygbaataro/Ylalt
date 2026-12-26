import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV !== 'production';

// Vercel дээр хаягаа тавиагүй, эсвэл .env.local-ийн localhost хаяг хуулагдсан бол Vercel-ийн өгсөн хаягийг авна.
const own = process.env.NEXT_PUBLIC_SITE_URL ?? '';
const given = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const url = given && (!own || own.includes('//localhost')) ? `https://${given}` : own;

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://res.cloudinary.com https://lh3.googleusercontent.com",
  "font-src 'self'",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  "frame-src https://www.youtube-nocookie.com",
  "media-src 'self' https://res.cloudinary.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_SITE_URL: url },
  // Сервер асахдаа хүснэгтээ эндээс үүсгэдэг. Кодоос шууд дууддаггүй тул Vercel өөрөө олж хуулахгүй.
  outputFileTracingIncludes: { '/*': ['src/db/migrations/**/*'] },
  // Эдгээр нь өөрийн файл, WASM ачаалдаг тул багцлахгүй.
  serverExternalPackages: ['@electric-sql/pglite', 'sharp'],
  // Давхар зэргэлдээ Next төсөл байсан ч зөвхөн энэ хавтсыг үндэс болгоно.
  turbopack: { root: process.cwd() },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=()' },
        ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]),
      ],
    },
  ],
};

export default config;
