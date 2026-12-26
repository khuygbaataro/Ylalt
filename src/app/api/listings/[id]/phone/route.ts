import { z } from 'zod';
import { formatPhone } from '@/domain/format';
import { markOf, visitorOf } from '@/server/client';
import { notFound } from '@/server/errors';
import { readJson, route } from '@/server/http';
import { limit } from '@/server/limits';
import { getDetail } from '@/server/listings/detail';
import { toSource, track } from '@/server/stats';

const body = z.object({ source: z.string().max(20).optional() });

/** Утас хуудсан дээр нуугдмал: зөвхөн хүн дарахад өгнө. Робот бөөнөөр нь цуглуулахаас хамгаална. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { source } = await readJson(req, body, 1000);
  const visitor = visitorOf(req.headers);
  await limit(`phone:${visitor}`, 40, 3600);
  // Browser-ээ солиод үргэлжлүүлэх роботыг сүлжээгээр нь барина. Гар утасны сүлжээний олон хүн нэг IP-тэй тул уужим.
  await limit(`phone-day:${markOf(req.headers)}`, 2000, 86_400);
  const found = await getDetail(Number((await params).id) || 0);
  if (!found || found.listing.status !== 'active') throw notFound('Энэ зар идэвхгүй болсон байна.');
  const phones = found.listing.phone ? [found.listing.phone] : (found.dealer?.phones ?? []);
  if (!phones.length) throw notFound('Зарагч утсаа оруулаагүй байна.');
  await track('contacts', found.listing.id, visitor, toSource(source));
  return { phones: phones.map((p) => ({ tel: p, label: formatPhone(p) })) };
});
