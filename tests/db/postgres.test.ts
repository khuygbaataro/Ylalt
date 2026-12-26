import net from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, db, migrate, parseAddress } from '@/db';
import { user } from '@/db/schema';
import { pooler } from './pooler';

/** Vercel хариугаа өгсний дараа ч эдгээрийг дуустал серверийг унтраахгүй. */
const awake = vi.hoisted(() => [] as Promise<void>[]);
vi.mock('next/server', () => ({ after: (until: Promise<void>) => awake.push(until) }));

/** Нийтэд гарсан сайтын зам: жинхэнэ драйвер, Supabase шиг сервер. Бусад тест санах ойн сантай ажилладаг. */
let lite: PGlite;
let server: Awaited<ReturnType<typeof pooler>>;
const person = (id: string) => ({ id, name: 'Тест', email: `${id}@test.local` });

beforeAll(async () => {
  lite = new PGlite();
  server = await pooler(lite);
  vi.stubEnv('DATABASE_URL', `postgresql://postgres.abcdef:nuuts%40ug@127.0.0.1:${server.port}/postgres?sslmode=disable&supa=base-pooler.x&pgbouncer=true`);
  // Хоёр сервер зэрэг асахад.
  await Promise.all([migrate(), migrate()]);
});
afterAll(async () => { await closeDb(); await server.close(); await lite.close(); });

describe('хаяг', () => {
  it('Supabase-ийн хаягийг задалж, сан таньдаггүй тохиргоог нь хаяна', () => {
    expect(parseAddress('postgres://postgres.abcdef:a%40b%23c%2F@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x'))
      .toEqual({ host: 'aws-1-ap-southeast-1.pooler.supabase.com', port: 6543, user: 'postgres.abcdef', password: 'a@b#c/', database: 'postgres', ssl: { rejectUnauthorized: false } });
    expect(Object.keys(server.startup).sort()).toEqual(['client_encoding', 'database', 'user']);
  });

  it('гаднын сантай заавал шифрлэж холбогдоно', () => {
    expect(parseAddress('postgresql://a:b@db.example.com/x')).toMatchObject({ port: 5432, ssl: { rejectUnauthorized: false } });
    expect(parseAddress('postgresql://a:b@db.example.com/x?sslmode=verify-full').ssl).toEqual({ rejectUnauthorized: true });
    expect(parseAddress('postgres://localhost/ylalt')).toMatchObject({ database: 'ylalt', ssl: false });
  });

  it.each(['postgres://u:NUUTS#1@db.example.com/x', 'postgres://u:NUUTS/2@db.example.com/x', 'postgres://u:NUUTS%@db.example.com/x', 'postgres://db.example.com/x',
    'https://u:NUUTS@db.example.com', 'NUUTS'])('буруу хаягийг засахыг хэлнэ, нууц үгийг гаргахгүй: %s', (url) => {
    let error = {} as Error & { digest?: string };
    try { parseAddress(url); } catch (e) { error = e as typeof error; }
    expect(error.digest).toBe('WRONG_DATABASE');
    expect(`${error.stack}`).not.toContain('NUUTS');
  });
});

describe('Supabase шиг сан', () => {
  it('хүснэгтээ нэг л удаа үүсгэнэ, дараа нь ассан сервер бусдыгаа хүлээхгүй', async () => {
    const saved = () => lite.query('select * from drizzle.__drizzle_migrations order by id').then((r) => r.rows);
    const before = await saved();
    expect(new Set(before.map((r) => (r as { hash: string }).hash)).size).toBe(before.length);
    server.asked = '';
    await migrate();
    expect(server.asked).toContain('__drizzle_migrations');
    expect(server.asked).not.toContain('pg_advisory');
    expect(await saved()).toEqual(before);
  });

  it('интернэтээс уншдаг хаягт хүснэгт бүр хаалттай, сервер өөрөө хэвийн ажиллана', async () => {
    await db.insert(user).values(person('huvi'));
    const { rows: [{ all, open }] } = await lite.query<{ all: number; open: number }>(`select count(*)::int as all, count(*) filter (where not relrowsecurity)::int as open
      from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace`);
    expect(all).toBeGreaterThan(25);
    expect(open).toBe(0);
    // Supabase шинэ хүснэгт бүрт anon-д бүрэн эрх өгдөг.
    await lite.exec('create role anon; grant usage on schema public to anon; grant all on all tables in schema public to anon');
    await lite.transaction(async (tx) => {
      await tx.exec('set local role anon');
      expect((await tx.query('select * from "user"')).rows).toEqual([]);
      expect((await tx.query(`update "user" set role = 'admin'`)).affectedRows).toBe(0);
      await expect(tx.query(`insert into settings (key, value) values ('x', '{}')`)).rejects.toThrow(/row-level security/);
      await tx.rollback();
    });
    expect(await db.$count(user, eq(user.role, 'user'))).toBe(1);
  });

  it('бүтэлгүйтсэн гүйлгээг буцаана, тоог тоогоор нь өгнө', async () => {
    await expect(db.transaction(async (tx) => {
      await tx.insert(user).values(person('butehgui'));
      throw new Error('болсонгүй');
    })).rejects.toThrow('болсонгүй');
    expect(await db.select().from(user).where(eq(user.id, 'butehgui'))).toEqual([]);
    const { rows } = await db.execute<{ n: number }>(sql`select count(*) as n from "user"`);
    expect(rows).toEqual([{ n: 1 }]);
  });

  it('тасарсан холболтоос болж дараагийн гүйлгээ унахгүй', async () => {
    await Promise.all(Array.from({ length: 5 }, () => db.$count(user)));
    server.drop();
    expect(await db.transaction((tx) => tx.$count(user))).toBe(1);
  });

  it('олон асуулга зэрэг ирсэн ч нэг холболтоор давхар илгээхгүй', async () => {
    expect(await Promise.all(Array.from({ length: 40 }, (_, i) => db.execute<{ i: number }>(sql`select ${i}::int as i`).then((r) => r.rows[0].i))))
      .toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(await db.transaction((tx) => Promise.all([tx.$count(user), tx.$count(user)]))).toEqual([1, 1]);
    expect(server.most).toBeLessThanOrEqual(5);
    expect(server.overlaps).toBe(0);
  });

  it('сан дүүрсэн үед алдаа өгөхгүй, зай гартал хүлээнэ', async () => {
    await closeDb();
    await vi.waitFor(() => expect(server.open()).toBe(0));
    const guest = net.connect(server.port, '127.0.0.1');
    await vi.waitFor(() => expect(server.open()).toBe(1));
    server.limit = 1;
    const answers = Promise.all([db.$count(user), db.transaction((tx) => tx.$count(user))]);
    await vi.waitFor(() => expect(server.full).toBeGreaterThan(2));
    server.limit = 2;
    expect(await answers).toEqual([1, 1]);
    guest.destroy();
    server.limit = Infinity;
  });

  it('Vercel-ийн сервер хоёроос илүү холболт нээхгүй, сул холболтоо хаатал унтахгүй', async () => {
    await closeDb();
    await vi.waitFor(() => expect(server.open()).toBe(0));
    vi.stubEnv('VERCEL', '1');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    Object.assign(server, { most: 0 });
    awake.length = 0;
    expect(await Promise.all(Array.from({ length: 20 }, () => db.$count(user)))).toEqual(Array(20).fill(1));
    expect(server.most).toBe(2);
    expect(awake).toHaveLength(1);
    const asleep = vi.fn();
    void awake[0].then(asleep);
    await vi.advanceTimersByTimeAsync(4_000);
    expect([server.open(), asleep.mock.calls.length]).toEqual([2, 0]);
    await vi.advanceTimersByTimeAsync(1_500);
    vi.useRealTimers();
    await awake[0];
    await vi.waitFor(() => expect(server.open()).toBe(0));
    expect(await db.$count(user)).toBe(1);
    vi.stubEnv('VERCEL', '');
  });

  it.each([['28P01', 'password authentication failed for user "postgres"'], ['XX000', '(ENOTFOUND) tenant/user postgres.abcdef not found'],
    ['XX000', '(ECIRCUITBREAKER) too many authentication failures, new connections are temporarily blocked']])('нэвтрүүлэхгүй бол эзэнд хэлэх тэмдэгтэй алдаа гарна: %s %s', async (code, why) => {
    await closeDb();
    server.refuse = [code, why];
    await expect(migrate()).rejects.toMatchObject({ digest: 'WRONG_DATABASE' });
    server.refuse = ['53300', 'sorry, too many clients already'];
    await expect(migrate()).rejects.not.toHaveProperty('digest');
    server.refuse = null;
    await expect(migrate()).resolves.toBeUndefined();
  });
});
