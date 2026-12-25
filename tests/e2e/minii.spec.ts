import { expect, test } from '@playwright/test';
import { freshUser, looksWhole, open, phone, watch } from './helpers';

test('хадгалсан хайлт, тохиргоо, ноорог', async ({ page, baseURL }) => {
  const problems = watch(page);
  await freshUser(page, baseURL!);

  await open(page, '/mashin?car=toyota.prius');
  await page.getByRole('button', { name: 'Ийм зар гарвал мэдэгдэх' }).click();
  await expect(page.getByText('Ийм зар гарвал мэдэгдэнэ.')).toBeVisible();
  await open(page, '/minii?tab=hailt');
  await looksWhole(page);
  await page.getByRole('button', { name: 'Мэдэгдэл зогсоох' }).click();
  await expect(page.getByRole('button', { name: 'Мэдэгдэл авах' })).toBeVisible();
  await page.getByRole('button', { name: 'Устгах', exact: true }).click();
  await expect(page.getByText('Хадгалсан хайлт алга.')).toBeVisible();

  await open(page, '/minii?tab=tohirgoo');
  await looksWhole(page);
  const tel = phone();
  const name = page.getByLabel('Нэр', { exact: true });
  const phoneField = page.getByLabel('Утас', { exact: true });
  const save = page.getByRole('button', { name: 'Хадгалах', exact: true });
  await phoneField.fill('123');
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: '8 оронтой' }).first()).toBeVisible();
  await expect(phoneField).toHaveValue('123');
  await name.fill('<b>Бат</b>');
  await phoneField.fill(tel);
  await save.click();
  await expect(page.getByText('Хадгаллаа.')).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue('<b>Бат</b>');
  await expect(phoneField).toHaveValue(tel);

  await open(page, '/zar-oruulah');
  const next = page.getByRole('button', { name: 'Үргэлжлүүлэх' });
  await next.click();
  await page.getByText('Toyota', { exact: true }).click();
  await page.getByLabel('Загвар', { exact: true }).selectOption('prius');
  await page.getByLabel('Үйлдвэрлэсэн он').selectOption('2012');
  await page.getByLabel('Гүйлт, км').fill('150000');
  await next.click();
  await page.waitForURL(/zar-oruulah\?id=/);
  await open(page, '/minii?tab=noorog');
  await page.getByRole('button', { name: 'Устгах', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Устгах' }).click();
  await expect(page.getByText('Дутуу орхисон зар алга.')).toBeVisible();
  expect(problems).toEqual([]);
});
