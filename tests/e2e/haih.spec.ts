import { expect, test } from '@playwright/test';
import { filtersToParams } from '../../src/domain/filters';
import { looksWhole, open, watch } from './helpers';

test('нүүрний марк, загвар, он, үнээр сонгож тохирох машинуудыг үзнэ', async ({ page }) => {
  const problems = watch(page);
  await open(page, '/');
  const main = page.getByRole('main');
  await main.getByRole('combobox', { name: 'Марк' }).selectOption('toyota');
  const model = main.getByRole('combobox', { name: 'Загвар' });
  await expect(model.locator('optgroup')).toHaveCount(1);
  await model.selectOption('toyota.prius');
  await main.getByRole('combobox', { name: 'Үйлдвэрлэсэн он' }).selectOption('2010');
  await main.getByRole('combobox', { name: 'Үнэ' }).selectOption('30000000');
  const { count } = await (await page.request.get(`/api/count?${filtersToParams({ cars: ['toyota.prius'], yearMin: 2010, priceMax: 30_000_000 })}`)).json();
  const go = main.getByRole('button', { name: `${count} машин үзэх` });
  await go.click();
  await page.waitForURL(/\/mashin\?.*toyota\.prius/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`${count} зар`);
  // Маркаа өөрчилбөл өмнөх загвар нь үлдэхгүй.
  await open(page, '/');
  await main.getByRole('combobox', { name: 'Марк' }).selectOption('toyota');
  await model.selectOption('toyota.prius');
  await main.getByRole('combobox', { name: 'Марк' }).selectOption('');
  await expect(model).toHaveValue('');
  expect(problems).toEqual([]);
});

test('нүүрнээс хайж, шүүж, дугаар харж, хадгалж, харьцуулж, AI-аас асууна', async ({ page }, info) => {
  const problems = watch(page);
  const phoneSize = info.project.name === 'utas';
  await open(page, '/');
  const q = page.getByRole('searchbox', { name: 'Марк, загвар, үнэ, он' });
  await q.fill('prius 25 саяас доош');
  await q.press('Enter');
  await page.waitForURL(/\/mashin\?.*toyota\.prius/);
  const chips = page.getByRole('list', { name: 'Сонгосон шүүлтүүр' });
  await expect(chips.getByRole('link', { name: /25 сая.*хасах/ })).toBeVisible();
  await expect(chips.getByRole('link', { name: /Prius.*хасах/ })).toBeVisible();

  // Шүүлтүүр нэмэх: утсанд доороос гарах цонх, компьютерт зүүн тал.
  const panel = phoneSize ? page.getByRole('dialog', { name: 'Шүүлтүүр' }) : page.getByRole('complementary', { name: 'Шүүлтүүр' });
  if (phoneSize) await page.getByRole('button', { name: /^Шүүлтүүр/ }).click();
  await panel.locator('summary', { hasText: 'Хөдөлгүүр' }).click();
  await panel.getByText('Хайбрид', { exact: true }).click();
  if (phoneSize) await panel.getByRole('button', { name: /зар харуулах/ }).click();
  await page.waitForURL(/hybrid/);
  await chips.getByRole('link', { name: /Хайбрид.*хасах/ }).click();
  await page.waitForURL((u) => !u.search.includes('hybrid'));
  await expect(chips.getByRole('link', { name: /Хайбрид/ })).toHaveCount(0);
  await looksWhole(page);

  // Victory Car-ын машин: өөр тест өөрийн зараа яг энэ үед «зарагдсан» болгодог.
  const cards = page.locator('main article').filter({ hasText: 'Баянгол' }).locator('h3 a');
  const first = await cards.nth(0).getAttribute('href');
  const second = await cards.nth(1).getAttribute('href');
  await cards.nth(0).click();
  await page.waitForURL(`**${first}`);
  await page.waitForLoadState('networkidle');
  const save = page.getByRole('main').getByRole('button', { name: 'Хадгалах', exact: true }).first();
  await save.click();
  await expect(page.getByRole('main').getByRole('button', { name: 'Хадгалсан', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
  await looksWhole(page);

  await open(page, second!);
  await page.getByRole('main').getByRole('button', { name: 'Хадгалах', exact: true }).first().click();

  await open(page, '/hadgalsan');
  const boxes = page.getByRole('checkbox', { name: 'Харьцуулах' });
  await expect(boxes).toHaveCount(2);
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await page.getByRole('link', { name: '2 машиныг харьцуулах' }).click();
  await expect(page.getByRole('heading', { name: '2 машины харьцуулалт' })).toBeVisible();
  await looksWhole(page);

  await open(page, first!);
  await page.getByRole('link', { name: 'AI зөвлөхөөс асуух' }).click();
  await page.waitForURL(/zuvluh\?listing=/);
  await page.waitForLoadState('networkidle');
  const ask = page.getByRole('textbox', { name: 'Асуултаа бичнэ үү' });
  await ask.fill('Үнэ нь боломжийн юу?');
  await ask.press('Enter');
  await expect(page.getByRole('main').locator('ul[aria-live] > li').nth(1)).toContainText(/сая|үнэ/i, { timeout: 20_000 });
  await looksWhole(page);
  // Дугаарыг хамгийн сүүлд: утсанд tel: руу шилжсэний дараа headless browser дараагийн даралтыг авдаггүй.
  await open(page, first!);
  await page.getByRole('button', { name: 'Утас харах' }).filter({ visible: true }).first().click();
  await expect(page.locator('a[href^="tel:"]').filter({ visible: true }).first()).toBeVisible();
  expect(problems).toEqual([]);
});
