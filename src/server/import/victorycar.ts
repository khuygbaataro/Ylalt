import 'server-only';
import type { ImportNote } from '@/db/schema';
import { fromVictory, originalImageUrl, type VictoryVehicle } from '@/domain/victorycar';
import type { ImportAdapter, ImportItem } from './index';

type Page = { success: boolean; data: { items: VictoryVehicle[]; pagination: { pages: number } } };

/** Victory Car-ын нээлттэй API. Нэг хуудсанд 50 машин. */
export const readVictoryCar: ImportAdapter = async (source) => {
  const vehicles = new Map<string, VictoryVehicle>();
  for (let page = 1, pages = 1; page <= pages && page <= 100; page++) {
    const res = await fetch(`${source.url}/vehicles?limit=50&page=${page}`, {
      headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000), cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Victory Car ${res.status} алдаа буцаалаа.`);
    const body = (await res.json()) as Page;
    if (!body.success || !Array.isArray(body.data?.items)) throw new Error('Victory Car-ын хариу танигдсангүй.');
    for (const v of body.data.items) vehicles.set(v._id, v);
    pages = body.data.pagination.pages;
  }

  const items: ImportItem[] = [];
  const notes: ImportNote[] = [];
  for (const v of vehicles.values()) {
    const name = `${v.brand} ${v.model}`;
    const car = fromVictory(v);
    if (!car) {
      notes.push({ externalId: v._id, name, note: 'Марк, загвар эсвэл он нь танигдсангүй. Алгаслаа.' });
      continue;
    }
    const sold = v.status === 'sold';
    items.push({
      externalId: v._id, name, sold, url: `https://www.victorycar.mn/vehicles/${v._id}`,
      publishedAt: new Date(v.createdAt), soldAt: sold ? new Date(v.updatedAt) : null,
      input: car.input,
      photos: (v.images ?? []).filter((u) => u.startsWith('https://')).map((u) => ({ src: source.cleanPhotos ? originalImageUrl(u) : u })),
      // Зарагдсан машины хуучин алдаа хэнд ч харагдахгүй тул шалгуулах шаардлагагүй.
      problems: sold ? [] : car.problems,
    });
  }
  return { items, notes };
};
