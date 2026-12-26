import { expect, test, type Page } from '@playwright/test';
import { freshUser, open, photos, upload, watch } from './helpers';

/** Удаан, тасардаг гар утасны интернэт. */
const slow = (page: Page, ms: number) => page.route('**/*', async (route) => {
  if (route.request().method() === 'POST') await new Promise((ok) => setTimeout(ok, ms));
  await route.fallback().catch(() => {});
});
const offline = (page: Page) => page.route('**/*', (route) => (route.request().method() === 'GET' ? route.fallback() : route.abort('internetdisconnected')));
const english = /failed to fetch|unexpected token|networkerror|load failed/i;

test('удаан сүлжээнд давхар дарахад нэг л ноорог үүснэ', async ({ page, baseURL }) => {
  const problems = watch(page);
  await freshUser(page, baseURL!);
  await open(page, '/zar-oruulah');
  await slow(page, 2500);
  const next = page.getByRole('button', { name: 'Үргэлжлүүлэх' });
  await upload(page, await photos(1));
  await expect(page.getByText('Зураг орж байна').first()).toBeAttached();
  await expect(page.getByRole('button', { name: /зургийг устгах/ })).toHaveCount(1, { timeout: 20_000 });
  await next.click();
  await page.getByText('Toyota', { exact: true }).click();
  await page.getByLabel('Загвар', { exact: true }).selectOption('prius');
  await page.getByLabel('Үйлдвэрлэсэн он').selectOption('2012');
  await page.getByLabel('Гүйлт, км').fill('144000');
  await next.click();
  await expect(next).toBeDisabled();
  await next.click({ force: true });
  await page.waitForURL(/zar-oruulah\?id=\d+/, { timeout: 20_000 });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await open(page, '/minii?tab=noorog');
  await expect(page.getByRole('button', { name: 'Устгах', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Устгах', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Устгах' }).click();
  await expect(page.getByText('Дутуу орхисон зар алга.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('хадгалсан машиныг уншиж чадаагүй бол хоосон гэж хэлэхгүй, дахин оролдуулна', async ({ page }) => {
  await open(page, '/mashin');
  await page.getByRole('main').getByRole('button', { name: 'Хадгалах', exact: true }).first().click();
  await page.route('**/api/cards*', (route) => route.fulfill({ status: 429, json: { message: 'Олон удаа хүсэлт илгээлээ.' } }));
  await open(page, '/hadgalsan');
  await expect(page.getByText('Олон удаа хүсэлт илгээлээ.')).toBeVisible();
  await expect(page.getByText('зүрхийг дарахад энд хадгалагдана')).toHaveCount(0);
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Дахин оролдох' }).click();
  await expect(page.getByRole('checkbox', { name: 'Харьцуулах' })).toHaveCount(1);
});

test('сүлжээ тасрахад монголоор хэлж, хуудас унахгүй', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await freshUser(page, baseURL!);
  const toast = page.locator('[role="status"] > p');
  const saysWhy = async (where: string) => {
    await expect(toast, where).toContainText(/интернэт|холболт/i);
    await expect(toast, where).not.toContainText(english);
  };

  await open(page, '/zar-oruulah');
  await offline(page);
  await upload(page, await photos(1));
  await saysWhy('зураг нэмэх');

  await page.unrouteAll();
  await open(page, '/mashin?car=toyota.prius');
  await offline(page);
  await page.getByRole('button', { name: 'Ийм зар гарвал мэдэгдэх' }).click();
  await saysWhy('хайлт хадгалах');

  await page.unrouteAll();
  await open(page, '/minii?tab=tohirgoo');
  await offline(page);
  await page.getByRole('button', { name: 'Хадгалах', exact: true }).click();
  await saysWhy('тохиргоо хадгалах');
  await expect(page.getByLabel('Нэр', { exact: true })).toBeVisible();

  await page.unrouteAll();
  await open(page, '/mashin?car=toyota.prius');
  await page.locator('main article h3 a').first().click();
  await page.waitForURL(/\/zar\//);
  await page.waitForLoadState('networkidle');
  await offline(page);
  await page.getByRole('button', { name: 'Утас харах' }).filter({ visible: true }).first().click();
  await saysWhy('утас харах');

  await page.unrouteAll();
  await open(page, '/zuvluh');
  await offline(page);
  const ask = page.getByRole('textbox', { name: 'Асуултаа бичнэ үү' });
  await ask.fill('25 саяд ямар машин байна?');
  await ask.press('Enter');
  await saysWhy('AI зөвлөх');
  await expect(ask).toHaveValue('25 саяд ямар машин байна?');

  await page.unrouteAll();
  await open(page, '/messenger');
  await offline(page);
  await page.getByRole('textbox', { name: 'Мессеж' }).fill('сайн уу');
  await page.getByRole('textbox', { name: 'Мессеж' }).press('Enter');
  await saysWhy('чат');
  await expect(page.getByRole('textbox', { name: 'Мессеж' })).toHaveValue('сайн уу');
});
