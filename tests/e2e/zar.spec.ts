import { expect, test } from '@playwright/test';
import { freshUser, looksWhole, mileage, open, phone, photos, upload, watch } from './helpers';

test('зар нэмж, засаж, үнэ буулгаж, буулгаж, сэргээж, зарагдсан болгоно', async ({ page, baseURL }) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  await freshUser(page, baseURL!);
  const km = mileage();
  const tel = phone();
  const ad = `Приус 41, 2012/2023 он, ${km} км явсан, цагаан өнгө, 23.8 сая, автомат, хайбрид, баруун хүрд, Баянзүрх дүүрэг, утас ${tel}`;

  await open(page, '/zar-oruulah');
  await upload(page, await photos(3));
  await expect(page.getByRole('button', { name: /зургийг устгах/ })).toHaveCount(3);
  await page.getByText('Бичсэн зар байгаа бол хуулаад бөглүүлэх').click();
  await page.getByRole('textbox', { name: 'Зарын бичвэр' }).fill(ad);
  await page.getByRole('button', { name: 'Маягтыг бөглүүлэх' }).click();
  await expect(page.getByLabel('Гүйлт, км')).toHaveValue(km.toLocaleString('en-US'));
  await expect(page.getByLabel('Үйлдвэрлэсэн он')).toHaveValue('2012');
  await expect(page.getByLabel('Орж ирсэн он')).toHaveValue('2023');
  await expect(page.getByLabel('Загвар', { exact: true })).toHaveValue('prius');
  await looksWhole(page);
  const next = page.getByRole('button', { name: 'Үргэлжлүүлэх' });
  await next.click();
  await expect(page.getByLabel('Үнэ', { exact: true })).toHaveValue('23,800,000');
  await expect(page.getByLabel('Тайлбар')).not.toHaveValue(new RegExp(tel));
  await looksWhole(page);
  await next.click();
  await expect(page.getByLabel('Утас', { exact: true })).toHaveValue(tel);
  await expect(page.getByLabel('Дүүрэг')).not.toHaveValue('');
  await page.getByRole('checkbox', { name: /зөвшөөрч байна/ }).check();
  await looksWhole(page);
  await page.getByRole('button', { name: 'Үнэгүй нийтлэх' }).click();
  await expect(page.getByRole('heading', { name: 'Зар нийтлэгдлээ' })).toBeVisible({ timeout: 20_000 });

  await page.getByRole('link', { name: 'Зараа харах' }).click();
  await page.waitForURL(/\/zar\/.+/);
  const href = new URL(page.url()).pathname;
  const id = href.match(/^\/zar\/(\d+)-/)![1];
  try {
    await expect(page.getByText('Таны зар. Бусдад харагдаж байна.')).toBeVisible();
    await looksWhole(page);

    await page.getByRole('main').getByRole('link', { name: 'Засах' }).click();
    await page.waitForURL(/zar-oruulah\?id=/);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Үнэ', exact: true }).click();
    await page.getByLabel('Үнэ', { exact: true }).fill('22.8');
    await page.getByRole('button', { name: 'Хадгалах', exact: true }).click();
    await expect(page.getByText('Өөрчлөлтийг хадгаллаа.')).toBeVisible();

    await open(page, href);
    await expect(page.locator('main aside s')).toContainText('23.8');
    await expect(page.locator('main aside')).toContainText('22.8 сая');

    const row = page.getByRole('listitem').filter({ has: page.locator(`a[href^="/zar/${id}-"]`) });
    await open(page, '/minii');
    await looksWhole(page);
    await row.getByRole('button', { name: 'Буулгах' }).click();
    await expect(page.getByText('Зарыг буулгалаа.')).toBeVisible();
    await expect(row).toHaveCount(0);
    await open(page, '/minii?tab=duussan');
    await row.getByRole('button', { name: 'Дахин нийтлэх' }).click();
    await expect(page.getByText('Зарыг дахин нийтэллээ.')).toBeVisible();
    await open(page, '/minii');
    await row.getByRole('button', { name: 'Зарагдсан' }).click();
    await page.getByRole('button', { name: 'Тийм, зарагдсан' }).click();
    await expect(page.getByText('Зарагдсан гэж тэмдэглэлээ.')).toBeVisible();
    await open(page, href);
    await expect(page.getByText('Энэ машин зарагдсан.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Утас харах' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'AI зөвлөхөөс асуух' })).toHaveCount(0);
    await open(page, `/zuvluh?listing=${id}`);
    await expect(page.getByText('Энэ зар идэвхгүй болсон байна.')).toBeVisible();
  } finally {
    // Туршилт дундаас унасан ч нүүрэнд хуурамч зар үлдээхгүй.
    await open(page, '/minii');
    const left = page.getByRole('button', { name: 'Буулгах' });
    if (await left.count()) { await left.first().click(); await expect(left).toHaveCount(0); }
  }
  expect(problems).toEqual([]);
});
