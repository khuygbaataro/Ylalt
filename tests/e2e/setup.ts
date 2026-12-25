import { rm } from 'node:fs/promises';
import type { FullConfig } from '@playwright/test';

/** Хоосон сан дээр Victory Car-ын машинууд өөрөө орж иртэл хүлээнэ: автомат импортын тест ч мөн. */
export default async function setup(config: FullConfig) {
  const url = `${config.projects[0].use.baseURL}/api/v1/listings?per_page=1`;
  const total = async () => ((await (await fetch(url)).json()) as { total: number }).total;
  for (let i = 0; !(await total()); i++) {
    if (i === 60) throw new Error('Victory Car-ын машин 60 секундэд орж ирсэнгүй. Интернэт, victorycar.mn-ийг шалгаарай.');
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  // Энэ build туршилтын хаягтай тул дараа нь андуурч `npm start`-аар нийтэд гаргуулахгүй.
  return () => rm('.next/BUILD_ID', { force: true });
}
