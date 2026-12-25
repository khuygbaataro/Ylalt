import { createHmac } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { closeDb, db, useMemoryDb } from '@/db';
import { listings, notifications, webhookDeliveries, webhooks, type User, type WebhookEvent } from '@/db/schema';
import { createHook, deleteHook, listHooks, resumeHook } from '@/server/api/hooks';
import { emitListing } from '@/server/events';
import { createListing, publishListing, setListingState, updateListing } from '@/server/listings/service';
import { deliverWebhooks, MAX_FAILURES, RETRY_MINUTES } from '@/server/webhooks';
import { car, makePhotos, makeUser } from './helpers';

const ALL: WebhookEvent[] = ['listing.created', 'listing.updated', 'listing.sold', 'listing.removed'];
let owner: User, web: Server, base: string, answer = 200;
let got: { headers: IncomingHttpHeaders; body: string }[] = [];

beforeAll(async () => {
  await useMemoryDb();
  owner = await makeUser({ phone: '99112233' });
  web = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c)).on('end', () => {
      got.push({ headers: req.headers, body });
      res.writeHead(answer, answer === 302 ? { location: '/uur' } : {}).end();
    });
  });
  await new Promise<void>((r) => web.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
});
beforeEach(async () => { got = []; answer = 200; await db.delete(webhooks); await db.delete(listings); });
afterAll(async () => { web.close(); await closeDb(); });

async function live() {
  const l = await createListing({ userId: owner.id }, car({ photos: await makePhotos(owner.id, 3), description: 'Утас 9911-2233' }));
  return publishListing(owner, l.id, { consent: true });
}
const deliveries = () => db.select().from(webhookDeliveries).orderBy(webhookDeliveries.id);
const rush = () => db.update(webhookDeliveries).set({ nextAt: sql`now()` });

it('нийтлэх, засах, зарахад гарын үсэгтэй илгээнэ, утас явуулахгүй', async () => {
  const hook = await createHook(owner.id, { url: `${base}/hook`, events: ALL });
  const l = await live();
  expect(await deliverWebhooks()).toEqual({ sent: 1, failed: 0 });
  await updateListing(owner, l.id, { price: 20_000_000 });
  await deliverWebhooks();
  await setListingState(owner, l.id, 'sold');
  await deliverWebhooks();
  expect(await deliverWebhooks()).toEqual({ sent: 0, failed: 0 });

  const bodies = got.map((g) => JSON.parse(g.body));
  expect(bodies.map((b) => [b.event, b.listing.id, b.listing.status, b.listing.price])).toEqual([
    ['listing.created', l.id, 'active', 23_800_000], ['listing.updated', l.id, 'active', 20_000_000], ['listing.sold', l.id, 'sold', 20_000_000],
  ]);
  for (const { headers, body } of got) {
    expect(body).not.toMatch(/9911-?2233|Бат|@test\.local/);
    expect(body).not.toContain(`"${owner.id}"`);
    const [, t, v1] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(String(headers['x-ylalt-signature']))!;
    expect(v1).toBe(createHmac('sha256', hook.secret).update(`${t}.${body}`).digest('hex'));
    expect(Math.abs(Date.now() / 1000 - Number(t))).toBeLessThan(30);
  }
  expect((await deliveries()).every((d) => d.status === 'ok' && d.responseCode === 200)).toBe(true);
});

it('бие нь илгээх үеийн мэдээлэл, буусан зарын мэдээллийг гаргахгүй', async () => {
  await createHook(owner.id, { url: base, events: ALL });
  const l = await live();
  await setListingState(owner, l.id, 'archive');
  await deliverWebhooks();
  expect(got.map((g) => JSON.parse(g.body).listing)).toEqual([{ id: l.id, status: 'removed' }, { id: l.id, status: 'removed' }]);
});

it('захиалаагүй үйл явдал явахгүй', async () => {
  await createHook(owner.id, { url: base, events: ['listing.sold'] });
  await live();
  expect(await deliveries()).toHaveLength(0);
});

it('алдвал 1, 5, 30 минут, 3, 12 цагийн дараа дахин оролдоод зогсоно', async () => {
  await createHook(owner.id, { url: base, events: ALL });
  await live();
  answer = 500;
  for (const minutes of RETRY_MINUTES) {
    expect(await deliverWebhooks()).toEqual({ sent: 0, failed: 1 });
    const [d] = await deliveries();
    expect(d).toMatchObject({ status: 'pending', responseCode: 500 });
    expect(Math.round((d.nextAt.getTime() - Date.now()) / 60_000)).toBe(minutes);
    // Хугацаа нь болоогүй бол дахин илгээхгүй.
    expect(await deliverWebhooks()).toEqual({ sent: 0, failed: 0 });
    await rush();
  }
  await deliverWebhooks();
  expect((await deliveries())[0]).toMatchObject({ status: 'failed', attempts: 6 });
  expect(got).toHaveLength(6);
});

it('дахин оролдоход амжилттай болбол алдааны тоо тэглэгдэнэ, чиглүүлэлтийг дагахгүй', async () => {
  await createHook(owner.id, { url: base, events: ALL });
  await live();
  answer = 302;
  await deliverWebhooks();
  expect(got).toHaveLength(1);
  expect((await db.select().from(webhooks))[0].failures).toBe(1);
  answer = 204;
  await rush();
  expect(await deliverWebhooks()).toEqual({ sent: 1, failed: 0 });
  expect((await db.select().from(webhooks))[0].failures).toBe(0);
});

it('зэрэг ажиллахад нэг мэдэгдлийг нэг л удаа илгээнэ', async () => {
  await createHook(owner.id, { url: base, events: ALL });
  await live();
  await Promise.all([deliverWebhooks(), deliverWebhooks(), deliverWebhooks()]);
  expect(got).toHaveLength(1);
});

it(`${MAX_FAILURES} удаа дараалан алдвал зогсоож, эзэнд нь мэдэгдэнэ`, async () => {
  const hook = await createHook(owner.id, { url: base, events: ALL });
  const l = await live();
  await emitListing('listing.updated', l.id);
  await db.update(webhooks).set({ failures: MAX_FAILURES - 2 });
  answer = 500;
  await deliverWebhooks();
  expect(await listHooks(owner.id)).toMatchObject([{ id: hook.id, active: false }]);
  expect((await deliveries()).map((d) => d.status)).toEqual(['failed', 'failed']);
  const notes = await db.select().from(notifications).where(eq(notifications.userId, owner.id));
  expect(notes.filter((n) => n.href === '/hugjuulegch')).toHaveLength(1);
  await rush();
  expect(await deliverWebhooks()).toEqual({ sent: 0, failed: 0 });
  await resumeHook(owner.id, hook.id);
  expect((await listHooks(owner.id))[0].active).toBe(true);
});

it.each([
  'http://example.com/hook', 'https://10.0.0.5/hook', 'https://169.254.169.254/latest', 'https://192.168.1.1', 'https://[::1]/', 'https://[::ffff:10.0.0.1]/',
  'https://intranet/hook', 'https://db.internal/x', 'https://a:b@example.com/', 'ftp://example.com', 'хаяг биш',
])('%s хаягийг авахгүй', async (url) => {
  await expect(createHook(owner.id, { url, events: ALL })).rejects.toMatchObject({ status: 422 });
});

it('санд дотоод хаяг орчихсон байсан ч илгээхгүй', async () => {
  await db.insert(webhooks).values({ userId: owner.id, url: 'https://10.0.0.5/hook', events: ALL, secret: 'x' });
  await live();
  expect(await deliverWebhooks()).toEqual({ sent: 0, failed: 1 });
  expect((await deliveries())[0]).toMatchObject({ status: 'pending', responseCode: null });
});

it('өөр хүний webhook устгахгүй, харахгүй', async () => {
  const hook = await createHook(owner.id, { url: base, events: ALL });
  const other = await makeUser();
  expect(await listHooks(other.id)).toEqual([]);
  await expect(deleteHook(other.id, hook.id)).rejects.toMatchObject({ status: 404 });
  await expect(resumeHook(other.id, hook.id)).rejects.toMatchObject({ status: 404 });
  expect(JSON.stringify(await listHooks(owner.id))).not.toContain(hook.secret);
  await deleteHook(owner.id, hook.id);
  expect(await listHooks(owner.id)).toEqual([]);
});
