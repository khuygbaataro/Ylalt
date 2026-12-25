// Хуудсыг жинхэнэ browser-оор нээж зураг авна, алдааг хэлнэ. Edge ашиглана, юу ч татахгүй.
//   node scripts/shot.mjs minii --as user --width 375 --out .data/tmp/minii.png
// --as user|admin  туршилтын хэрэглэгчээр нэвтэрнэ (зөвхөн энэ компьютер дээр)
// --full           хуудсыг бүтнээр нь
// --click "Текст"  зураг авахын өмнө товч дарна (олон удаа бичиж болно)
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, other) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : other);
const all = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const BASE = process.env.SITE ?? 'http://localhost:3000';
// Git Bash "/minii"-г "C:/Program Files/Git/minii" болгодог тул эхний зураасгүй бичнэ.
const path = `/${(args[0]?.startsWith('--') ? '' : args[0] ?? '').replace(/^[A-Z]:.*?\/Git\//, '').replace(/^\//, '')}`;
const role = opt('as');
const width = Number(opt('width', '375'));
const out = opt('out', '.data/tmp/shot.png');
const state = role && `.data/tmp/login-${role}.json`;

const browser = await chromium.launch({ channel: 'msedge' });
const context = await browser.newContext({
  baseURL: BASE, viewport: { width, height: width < 700 ? 812 : 900 }, hasTouch: width < 700, isMobile: width < 700, locale: 'mn-MN', timezoneId: 'Asia/Ulaanbaatar',
  ...(state && existsSync(state) && { storageState: state }),
});
const page = await context.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => problems.push(`алдаа: ${String(e).slice(0, 300)}`));
page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url().slice(0, 160)}`));
if (role) {
  await page.goto('/minii');
  if (page.url().includes('/nevtreh')) {
    await page.locator(`button[name="role"][value="${role}"], form:has(input[name="role"][value="${role}"]) button`).first().click();
    await page.waitForURL((u) => !u.pathname.startsWith('/nevtreh'));
    mkdirSync(dirname(state), { recursive: true });
    await context.storageState({ path: state });
  }
}
const res = await page.goto(path, { waitUntil: 'networkidle' }).catch(() => page.goto(path));
for (const text of all('click')) { await page.getByText(text, { exact: true }).first().click(); await page.waitForTimeout(900); }
await page.waitForTimeout(300);
mkdirSync(dirname(out), { recursive: true });
await page.screenshot({ path: out, fullPage: args.includes('--full') });
const facts = await page.evaluate(() => ({
  title: document.title, h1: document.querySelector('h1')?.innerText ?? null,
  overflow: document.documentElement.scrollWidth > innerWidth ? `${document.documentElement.scrollWidth}px` : 'үгүй',
  brokenImages: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src).map((i) => i.src).slice(0, 5),
  smallTargets: [...document.querySelectorAll('main button, main a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && r.height < 32 && getComputedStyle(e).display !== 'inline'; }).length,
}));
console.log(JSON.stringify({ url: page.url(), status: res?.status(), ...facts, problems, out }, null, 1));
await browser.close();
