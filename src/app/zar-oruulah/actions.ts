'use server';
import { listingInput, listingPatch } from '@/domain/listing-input';
import type { Result } from '@/lib/result';
import { act } from '@/server/http';
import { limit } from '@/server/limits';
import { hrefOf } from '@/server/listings/card';
import { createListing, publishListing, updateListing } from '@/server/listings/service';
import { needUser } from '@/server/session';

const newListing = listingInput.partial().required({ brand: true, model: true, year: true });

export async function saveListing(id: number | null, raw: unknown): Promise<Result<{ id: number; href: string; status: string }>> {
  return act(async () => {
    const u = await needUser();
    if (id) {
      const l = await updateListing(u, id, listingPatch.parse(raw));
      return { id: l.id, href: hrefOf(l), status: l.status };
    }
    const input = newListing.parse(raw);
    await limit(`draft:${u.id}`, 40, 86_400);
    const l = await createListing({ userId: u.id, dealerId: u.dealerId ?? null }, input, 'web');
    return { id: l.id, href: hrefOf(l), status: l.status };
  });
}

export async function publish(id: number, consent: boolean): Promise<Result<{ id: number; href: string; status: string }>> {
  return act(async () => {
    const l = await publishListing(await needUser(), id, { consent });
    return { id: l.id, href: hrefOf(l), status: l.status };
  });
}
