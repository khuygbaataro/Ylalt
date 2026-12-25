import { expect, test } from '@playwright/test';
import { looksWhole, mileage, open, phone, photos, upload, watch } from './helpers';

// Google нэвтрэлт Facebook, Messenger-ийн дотор ажилладаггүй тул утасны browser руу гаргана.
const FACEBOOK = 'Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0;]';

test('Facebook дотроос нэвтрэхэд яг тэр хуудсыг утасны browser-т нээлгэнэ', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, userAgent: FACEBOOK, viewport: { width: 360, height: 740 } });
  const problems = watch(page);
  await open(page, '/zar-oruulah');
  await expect(page.getByText('Facebook дотор Google-ээр нэвтрэх боломжгүй.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Браузераар нээх' })).toHaveAttribute('href', 'intent://localhost:3100/nevtreh?next=%2Fzar-oruulah#Intent;scheme=http;end');
  await expect(page.getByRole('button', { name: /Google-ээр/ })).toHaveCount(0);
  await looksWhole(page);
  expect(problems).toEqual([]);
  await page.close();
});

test('чатаар зураг, мэдээллээ явуулаад ноорогоо засах хуудсанд авна', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  await open(page, '/messenger');
  const chat = page.getByRole('region', { name: 'Туршилтын чат' });
  await chat.getByRole('button', { name: 'Эхлэх', exact: true }).click();
  await expect(chat.getByText(/автомат туслах/)).toBeVisible();
  await upload(page, await photos(3));
  await expect(chat.getByText(/3 зураг авлаа/)).toBeVisible({ timeout: 20_000 });
  await chat.getByRole('textbox', { name: 'Мессеж' }).fill(`Приус 41 зарна, 2013/2023 он, ${Math.round(mileage() / 1000)} мянган км, 23.8 сая, утас ${phone()}`);
  await chat.getByRole('textbox', { name: 'Мессеж' }).press('Enter');
  await expect(chat.getByText(/Шалгаарай\./)).toContainText('23.8 сая');
  await looksWhole(page);
  await chat.getByRole('button', { name: 'Зөв байна' }).last().click();
  await chat.getByRole('link', { name: 'Нийтлэх' }).click();

  await expect(page.getByRole('heading', { name: 'Чатаар бэлдсэн зар тань' })).toBeVisible();
  await looksWhole(page);
  const inside = await browser.newPage({ userAgent: FACEBOOK, viewport: { width: 360, height: 740 } });
  await open(inside, page.url());
  await expect(inside.getByRole('link', { name: 'Браузераар нээх' })).toHaveAttribute('href', `${page.url().replace('http', 'intent')}#Intent;scheme=http;end`);
  await expect(inside.getByRole('button', { name: 'Нэвтрээд нийтлэх' })).toHaveCount(0);
  await looksWhole(inside);
  await inside.close();
  await page.getByRole('button', { name: 'Нэвтрээд нийтлэх' }).click();
  await page.waitForURL(/\/nevtreh/);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Хэрэглэгчээр' }).click();
  // Нэвтэрсний дараа чатын хуудас руу буцаад, нэг дарж зараа авна.
  await page.getByRole('button', { name: 'Зараа шалгаад нийтлэх' }).click();
  await page.waitForURL(/zar-oruulah\?id=\d+/);
  const id = new URL(page.url()).searchParams.get('id')!;
  await expect(page.getByRole('button', { name: /зургийг устгах/ })).toHaveCount(3);

  await open(page, '/minii?tab=noorog');
  const row = page.getByRole('listitem').filter({ has: page.locator(`a[href="/zar-oruulah?id=${id}"]`) });
  await row.getByRole('button', { name: 'Устгах' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Устгах' }).click();
  await expect(row).toHaveCount(0);
  expect(problems).toEqual([]);
});
