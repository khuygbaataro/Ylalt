import { expect, test } from '@playwright/test';
import { freshUser, looksWhole, open, phone, testLogin, upload } from './helpers';

const XSS = '"><script>window.__xss=1</script><img src=x onerror="window.__xss=1">';
const injected = () => (window as unknown as { __xss?: number }).__xss ?? 0;

test('өөр хүний зар засах, байхгүй зар', async ({ page, browser, baseURL }) => {
  await testLogin(page, 'admin', '/zar-oruulah');
  await page.waitForLoadState('networkidle');
  const next = page.getByRole('button', { name: 'Үргэлжлүүлэх' });
  await next.click();
  await page.getByText('Toyota', { exact: true }).click();
  await page.getByLabel('Загвар', { exact: true }).selectOption('prius');
  await page.getByLabel('Үйлдвэрлэсэн он').selectOption('2011');
  await page.getByLabel('Гүйлт, км').fill('111111');
  await next.click();
  await page.waitForURL(/zar-oruulah\?id=\d+/);
  const id = new URL(page.url()).searchParams.get('id')!;

  const other = await browser.newContext({ baseURL });
  const stranger = await other.newPage();
  await freshUser(stranger, baseURL!);
  for (const path of [`/zar-oruulah?id=${id}`, `/zar/${id}`, '/zar/999999999', '/zar/abc', '/zar-oruulah?id=999999999', '/hudaldaa/bhgui', '/mashin/a/b/c/d']) {
    const res = await open(stranger, path);
    expect(res!.status(), path).toBe(404);
    await expect(stranger.getByRole('main').getByRole('link').first(), path).toBeVisible();
    await looksWhole(stranger);
  }
  await other.close();

  await open(page, '/minii?tab=noorog');
  const row = page.getByRole('listitem').filter({ has: page.locator(`a[href="/zar-oruulah?id=${id}"]`) });
  await row.getByRole('button', { name: 'Устгах' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Устгах' }).click();
  await expect(row).toHaveCount(0);
});

test('хоосон маягт, буруу файл, зураггүй нийтлэх, script бичвэр', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const crashed: string[] = [];
  page.on('pageerror', (e) => crashed.push(String(e)));
  page.on('dialog', (d) => { crashed.push('alert'); void d.dismiss(); });
  await freshUser(page, baseURL!);
  await open(page, '/zar-oruulah');

  await upload(page, [{ name: 'tom.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(21 * 1024 * 1024, 7) }]);
  await expect(page.getByText('Зураг 20 МБ-аас бага байна.')).toBeVisible({ timeout: 30_000 });
  await upload(page, [{ name: 'zurag-bish.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('энэ бол зураг биш') }]);
  await expect(page.getByText('Энэ зургийг нээж чадсангүй.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /зургийг устгах/ })).toHaveCount(0);

  const next = page.getByRole('button', { name: 'Үргэлжлүүлэх' });
  await next.click();
  await next.click();
  for (const why of ['Маркаа сонгоно уу', 'Үйлдвэрлэсэн оноо сонгоно уу', 'Гүйлтээ оруулна уу']) {
    await expect(page.getByRole('alert').filter({ hasText: why }).first()).toBeVisible();
  }
  await page.getByText('Toyota', { exact: true }).click();
  await next.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Загвараа сонгоно уу' }).first()).toBeVisible();
  await page.getByLabel('Загвар', { exact: true }).selectOption('prius');
  await page.getByLabel('Үйлдвэрлэсэн он').selectOption('2012');
  await page.getByLabel('Гүйлт, км').fill('133000');
  await next.click();
  await next.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Үнээ оруулна уу' }).first()).toBeVisible();
  await page.getByLabel('Үнэ', { exact: true }).fill('23');
  await page.getByLabel('Тайлбар').fill(XSS);
  await next.click();
  await page.getByRole('button', { name: 'Үнэгүй нийтлэх' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Дүүргээ сонгоно уу' }).first()).toBeVisible();
  await page.getByLabel('Дүүрэг').selectOption({ index: 1 });
  await page.getByLabel('Утас', { exact: true }).fill(phone());
  await page.getByLabel('Нэр', { exact: true }).fill('<script>window.__xss=1</script>');
  await page.getByRole('checkbox', { name: /зөвшөөрч байна/ }).check();
  await page.getByRole('button', { name: 'Үнэгүй нийтлэх' }).click();
  // Зураггүй: эхний алхам руу буцааж, юу дутууг хэлнэ.
  await expect(page.getByRole('alert').filter({ hasText: 'Дор хаяж 3 зураг' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Зураг сонгох' })).toBeVisible();

  const id = new URL(page.url()).searchParams.get('id')!;
  await open(page, `/zar/${id}`);
  await expect(page.getByRole('main')).toContainText('<script>window.__xss=1</script>');
  expect(await page.evaluate(injected)).toBe(0);
  await looksWhole(page);

  for (const path of [`/mashin?q=${encodeURIComponent(XSS)}`, `/unelgee?car=${encodeURIComponent(XSS)}`, `/nevtreh?next=${encodeURIComponent('javascript:window.__xss=1')}`]) {
    await open(page, path);
    expect(await page.evaluate(injected), path).toBe(0);
    await looksWhole(page);
  }

  await open(page, '/minii?tab=noorog');
  await page.getByRole('button', { name: 'Устгах', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Устгах' }).click();
  await expect(page.getByText('Дутуу орхисон зар алга.')).toBeVisible();
  expect(crashed).toEqual([]);
});

test('чат дээр script бичихэд бичвэр хэвээр харагдана', async ({ page }) => {
  await open(page, '/messenger');
  const box = page.getByRole('textbox', { name: 'Мессеж' });
  await box.fill(XSS);
  await box.press('Enter');
  await expect(page.getByRole('region', { name: 'Туршилтын чат' })).toContainText('<script>');
  expect(await page.evaluate(injected)).toBe(0);
  await looksWhole(page);
});

test('чатад 20 МБ-аас том зураг явуулбал чимээгүй алга болохгүй', async ({ page }) => {
  await open(page, '/messenger');
  await upload(page, [{ name: 'tom.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(21 * 1024 * 1024, 7) }]);
  await expect(page.getByText('Зураг 20 МБ-аас бага байна.')).toBeVisible();
});
