import { expect, test } from '@playwright/test';
import { looksWhole, open, unreadable, watch } from './helpers';

const PAGES = ['/', '/mashin', '/mashin/toyota/prius', '/zuvluh', '/unelgee', '/hudaldaa', '/hadgalsan', '/haritsuulah', '/tuslamj', '/nuhtsul', '/nuutslal', '/nevtreh', '/messenger', '/hugjuulegch'];

test('нийтийн хуудас бүр бүтэн, алдаагүй', async ({ page }) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  const seen = new Set<string>();
  const shared = new Set<string>();
  const check = async (path: string) => {
    const res = await open(page, path);
    expect.soft(res!.status(), path).toBe(200);
    await expect.soft(page.locator('h1'), path).toHaveCount(1);
    await looksWhole(page).catch((e: Error) => expect.soft(e.message, path).toBe(''));
    expect.soft(await unreadable(page), `${path}: уншихад хэцүү бичвэр`).toEqual([]);
    shared.add((await page.locator('meta[property="og:image"]').first().getAttribute('content'))!);
    for (const href of await page.locator('a[href^="/"]').evaluateAll((list) => list.map((a) => a.getAttribute('href')!))) seen.add(href.split(/[?#]/)[0]);
  };
  for (const path of PAGES) await check(path);
  for (const start of ['/zar/', '/hudaldaa/']) {
    const found = [...seen].find((h) => h.startsWith(start));
    if (found) await check(found);
  }
  // Facebook-т хуваалцахад гарах зураг бүр үнэхээр нээгддэг эсэх.
  for (const src of shared) {
    const r = await page.request.get(src);
    expect.soft(`${r.status()} ${r.headers()['content-type']}`, src).toMatch(/^200 image\//);
  }
  // Хуудсууд дээрх дотоод холбоос бүр нээгддэг эсэх.
  const dead: string[] = [];
  for (const href of seen) {
    const r = await page.request.get(href);
    if (r.status() >= 400) dead.push(`${r.status()} ${href}`);
  }
  expect.soft(dead, 'үхмэл холбоос').toEqual([]);
  expect.soft(problems).toEqual([]);
});

/** Tab дарсаар нэрээр нь элемент хүртэл очиж, фокус нүдэнд харагдаж байгааг шалгана. */
const FLOWS: [string, RegExp[]][] = [
  ['/', [/^Үндсэн хэсэг/, /^Марк, загвар/, /^Хайх/, /^Загвар/, /машин үзэх$/]],
  ['/mashin', [/^Марк, загвар/, /^Эрэмбэ/, /^Ийм зар гарвал/]],
  ['zar', [/^Хадгалах/, /^Хуваалцах/, /^AI зөвлөхөөс асуух/]],
  ['/zuvluh', [/^30 сая/, /^Асуултаа бичнэ/]],
  ['/nevtreh', [/^Хэрэглэгчээр/]],
  ['/unelgee', [/^Загвар/, /^Үнийг харах/]],
];

test('гарын Tab-аар үндсэн товчнуудад хүрч, фокус харагдана', async ({ page }) => {
  test.setTimeout(90_000);
  for (const [path, names] of FLOWS) {
    if (path === 'zar') { await open(page, '/mashin'); await open(page, (await page.locator('main article h3 a').first().getAttribute('href'))!); }
    else await open(page, path);
    const left = [...names];
    for (let i = 0; i < 90 && left.length; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => {
        const e = document.activeElement as HTMLInputElement;
        const name = (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent || '').trim();
        // Фокусын хүрээ өөр дээр нь, хүрээлэгч эсвэл картын давхаргад нь байж болно.
        const ring = (s: CSSStyleDeclaration) => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
        let seen = ring(getComputedStyle(e)) || ring(getComputedStyle(e, '::after'));
        for (let p = e.parentElement; p && p !== document.body && !seen; p = p.parentElement) seen = ring(getComputedStyle(p));
        return { name, seen };
      });
      const found = left.findIndex((n) => n.test(at.name));
      if (found >= 0) {
        expect.soft(at.seen, `${path}: «${at.name}» фокус харагдахгүй`).toBe(true);
        left.splice(found, 1);
      }
    }
    expect.soft(left.map(String), `${path}: Tab-аар хүрээгүй`).toEqual([]);
  }
});

test('гараар: шүүлтүүрийн цонх Enter-ээр нээгдэж Esc-ээр хаагдана', async ({ page }, info) => {
  test.skip(info.project.name !== 'utas', 'цонх зөвхөн утсанд');
  await open(page, '/mashin');
  const button = page.getByRole('button', { name: /^Шүүлтүүр/ });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Шүүлтүүр' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Шүүлтүүр' })).toBeHidden();
  await expect(button).toBeFocused();
});
