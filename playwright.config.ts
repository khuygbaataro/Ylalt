import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Бүх урсгалыг жинхэнэ browser-оор: `npm run test:e2e`. Windows-ийн Edge-г ашиглах тул юу ч татахгүй.
 *
 * Production build-ийг өөр порт, түр сан дээр асаадаг: таны `.data/db`-д туршилтын зар орохгүй,
 * `.env.local` доторх жинхэнэ түлхүүрээр (Claude, QPay, Facebook, Google) юу ч дуудагдахгүй.
 */
const url = 'http://localhost:3100';
const DATA = '.data/tmp/e2e-data';
const examples = [...readFileSync('.env.example', 'utf8').matchAll(/^([A-Z_]+)=(.*)$/gm)].map(([, key, value]) => [key, value.trim()]);

const channel = process.env.CI ? undefined : 'msedge';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: '.data/tmp/e2e',
  globalSetup: './tests/e2e/setup.ts',
  timeout: 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : '50%',
  reporter: 'list',
  use: { baseURL: url, channel, locale: 'mn-MN', timezoneId: 'Asia/Ulaanbaatar', screenshot: 'only-on-failure' },
  projects: [
    { name: 'utas', use: { ...devices['Pixel 7'], channel, viewport: { width: 375, height: 812 } } },
    { name: 'komputer', use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: {
    command: `node -e "require('fs').rmSync('${DATA}',{recursive:true,force:true})" && npm run build && npm start -- -p 3100`,
    url, timeout: 180_000, reuseExistingServer: false,
    env: {
      ...Object.fromEntries(examples), ANTHROPIC_AUTH_TOKEN: '', VERCEL: '', POSTGRES_URL: '',
      NEXT_PUBLIC_SITE_URL: url, DATA_DIR: DATA, LOCAL_LOGIN: '1', BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
    },
  },
});
