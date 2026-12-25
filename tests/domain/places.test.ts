import { expect, it } from 'vitest';
import { AIMAGS, CENTERS } from '@/domain/places';

it('аймаг бүр Монгол дотор байршилтай', () => {
  expect(Object.keys(CENTERS).sort()).toEqual(AIMAGS.map((a) => a.value).sort());
  for (const [lat, lng] of Object.values(CENTERS)) {
    expect(lat).toBeGreaterThan(41.5);
    expect(lat).toBeLessThan(52.2);
    expect(lng).toBeGreaterThan(87.7);
    expect(lng).toBeLessThan(120);
  }
});
