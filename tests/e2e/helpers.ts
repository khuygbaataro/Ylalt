import { randomBytes, randomInt } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import sharp from 'sharp';

/** Туршилт бүр өөр дугаар, гүйлт хэрэглэнэ: давхардсан зар, "өөр хүний утас" гэсэн тэмдэглэгээ гарахгүй. */
export const phone = () => `9900${randomInt(1000, 10_000)}`;
export const mileage = () => randomInt(90_000, 260_000);

/** Өөр өөр өнгө, хэлбэртэй зургууд: ижил хурууны хээтэй бол систем хуулбар гэж үзнэ. */
export async function photos(n: number) {
  return Promise.all(Array.from({ length: n }, async (_, i) => {
    const color = () => `#${randomBytes(3).toString('hex')}`;
    const shapes = Array.from({ length: 14 }, () => `<rect x="${randomInt(700)}" y="${randomInt(500)}" width="${randomInt(60, 400)}" height="${randomInt(60, 300)}" fill="${color()}"/>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${color()}"/>${shapes}</svg>`;
    return { name: `mashin${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: await sharp(Buffer.from(svg)).jpeg().toBuffer() };
  }));
}

/** Хөгжүүлэлтийн серверт товч дарахаас өмнө хуудас бүрэн ажиллаж эхлэхийг хүлээнэ. */
export async function open(page: Page, path: string) {
  const res = await page.goto(path);
  await page.waitForLoadState('networkidle');
  return res;
}

/**
 * Зөвхөн энэ компьютер дээр: шинэ туршилтын бүртгэл. Нэг хүний өдрийн 5 зарын хязгаарт тулахгүй.
 * Тест бүр өөр хаягтай зочин: зэрэг ажиллахад «нэг хаягаас хэт олон бүртгэл» гэсэн хязгаарт хүрэхгүй.
 */
export async function freshUser(page: Page, baseURL: string) {
  expect(new URL(baseURL).hostname).toBe('localhost');
  const tag = randomBytes(6).toString('hex');
  const data = { email: `e2e-${tag}@ylalt.test`, password: randomBytes(18).toString('base64url'), name: `Туршилт ${tag.slice(0, 4)}` };
  const visitor = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  const r = await page.request.post('/api/auth/sign-up/email', { data, headers: { origin: baseURL, 'x-forwarded-for': visitor } });
  expect(r.status()).toBe(200);
  return data;
}

export async function testLogin(page: Page, role: 'user' | 'admin', next = '/minii') {
  await open(page, `/nevtreh?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: role === 'admin' ? 'Админаар' : 'Хэрэглэгчээр' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/nevtreh'));
}

/** Console алдаа, кодын алдаа, серверийн 4xx/5xx-ийг цуглуулна. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => problems.push(`алдаа: ${String(e).slice(0, 300)}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  return problems;
}

/** Хэвтээ гүйлт, эвдэрсэн зураг байхгүй. Залхуу ачаалдаг зургийг доош гүйлгэж ачаална. */
export async function looksWhole(page: Page) {
  const facts = await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((ok) => setTimeout(ok, 40)); }
    await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((ok) => { i.onload = i.onerror = ok; setTimeout(ok, 4000); }))));
    scrollTo(0, 0);
    return {
      overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      broken: [...document.images].filter((i) => i.getAttribute('src') && i.complete && !i.naturalWidth).map((i) => i.src),
    };
  });
  expect(facts, page.url()).toEqual({ overflow: 0, broken: [] });
}

/**
 * Дэвсгэрээсээ ялгарахгүй бичвэр: жижиг нь 4.5, том нь 3-аас доош бол уншихад хэцүү (WCAG AA).
 * Гол өнгө шар тул дээр нь цагаан эсвэл саарал бичиг орвол шууд энд баригдана. Идэвхгүй товчийг алгасна.
 */
export const unreadable = (page: Page) => page.evaluate(() => {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  // Тунгалаг өнгүүдийг дарааллаар нь будаж, нүдэнд харагдах өнгийг авна.
  const light = (colors: string[]) => {
    for (const c of ['#fff', ...colors]) { pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); }
    const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  const found = new Set<string>();
  const check = (e: Element, color: string, text: string) => {
    const box = e.getBoundingClientRect(); const s = getComputedStyle(e);
    if (box.width < 2 || box.height < 2 || s.visibility === 'hidden') return;
    const back: string[] = [];
    for (let p: Element | null = e; p; p = p.parentElement) {
      const at = getComputedStyle(p);
      if (p.matches(':disabled') || at.opacity === '0' || at.backgroundImage !== 'none') return;
      back.unshift(at.backgroundColor);
    }
    const [under, over] = [light(back), light([...back, color])];
    const ratio = Math.max(under, over) / Math.min(under, over);
    const size = parseFloat(s.fontSize);
    if (ratio < (size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700) ? 3 : 4.5)) found.add(`${ratio.toFixed(1)} «${text.trim().slice(0, 40)}»`);
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement!;
    if (n.textContent!.trim() && !e.closest('script, style, noscript, select, textarea')) check(e, getComputedStyle(e).color, n.textContent!);
  }
  for (const e of document.querySelectorAll<HTMLInputElement>('select, textarea, input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=hidden])'))
    check(e, getComputedStyle(e, e.value ? null : '::placeholder').color, e.value || e.placeholder || '');
  return [...found];
});

export async function upload(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  await page.locator('input[type=file]').setInputFiles(files);
}
