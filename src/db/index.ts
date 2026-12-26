import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { drizzle as drizzlePostgres } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { after } from 'next/server';
import pg from 'pg';
import * as schema from './schema';

/**
 * DATABASE_URL байвал жинхэнэ Postgres, байхгүй бол .data/db доторх PGlite.
 * PGlite-ийг зэрэг нэг л процесс нээж болно: сервер ажиллаж байхад скриптээр бүү нээ.
 * Vercel-ийн диск рүү бичиж болдоггүй тул тэнд заавал Postgres хэрэгтэй.
 */
export type Db = PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

type Connection = { db: Db; migrate: () => Promise<void>; close: () => Promise<void>; used?: number };

/** Эзэн засах ёстой саатал. digest нь browser хүртэл очдог тул global-error.tsx юу хийхийг эзэнд хэлж өгнө. */
export class DatabaseSetup extends Error {
  constructor(readonly digest: 'NO_DATABASE' | 'WRONG_DATABASE', message: string) {
    super(message);
  }
}

const MIGRATIONS = path.join(/* turbopackIgnore: true */ process.cwd(), 'src/db/migrations');
const store = globalThis as unknown as { __db?: Connection };

function connect(): Connection {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('Build хийх үед өгөгдлийн сан нээхгүй. Энэ хуудсыг dynamic болго.');
  }
  // Vercel-ээс холбосон Supabase хаягаа POSTGRES_URL нэрээр өгдөг.
  const url = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  if (url) return fromPostgres(url);
  if (process.env.VERCEL) throw new DatabaseSetup('NO_DATABASE', 'Өгөгдлийн сан холбоогүй байна: DATABASE_URL алга.');
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), process.env.DATA_DIR ?? '.data', 'db');
  mkdirSync(dir, { recursive: true });
  return fromPglite(new PGlite(dir));
}

/**
 * Сангийн хаягийг задална. Supabase, Vercel хаягийн ард нэмдэг тохиргоог (supa, pgbouncer …) сан өөрөө таньдаггүй
 * тул sslmode-оос бусдыг нь хаяна. Буруу хаягийг алдаанд бичихгүй: дотор нь нууц үг бий.
 */
export function parseAddress(url: string): pg.PoolConfig {
  try {
    const at = new URL(url);
    const host = at.hostname.replace(/^\[|\]$/g, '');
    const local = ['localhost', '127.0.0.1', '::1'].includes(host);
    const mode = at.searchParams.get('sslmode') ?? (local ? 'disable' : 'require');
    if (/^postgres(ql)?:$/.test(at.protocol) && host && (local || (at.username && at.password))) {
      return {
        host, port: Number(at.port || 5432), user: decodeURIComponent(at.username) || undefined, password: decodeURIComponent(at.password),
        database: decodeURIComponent(at.pathname.slice(1)) || 'postgres',
        // Supabase гэрчилгээгээ өөрөө гаргадаг тул "require" нь зөвхөн шифрлэнэ, гэрчилгээг нь шалгахгүй.
        ssl: mode !== 'disable' && { rejectUnauthorized: mode.startsWith('verify') },
      };
    }
  } catch { /* Доорх алдаа юу хийхийг хэлнэ. */ }
  throw new DatabaseSetup('WRONG_DATABASE', 'DATABASE_URL буруу бичигдсэн. Нууц үгэнд @ # / ? % байвал %40 %23 %2F %3F %25 гэж бичнэ.');
}

// Локал сантай ижил утга өгнө: тоолсон дүн бичвэр биш тоо байна.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

function fromPostgres(url: string): Connection {
  // Supabase-ийн "transaction pooler" нэг холболтоор хэдэн асуулга зэрэг илгээвэл хариуг нь хольж болзошгүй.
  // pg өмнөхийнхөө хариуг авсны дараа л дараагийнхаа илгээдэг: түүний "pipeline" тохиргоог асааж болохгүй.
  // Vercel дээр олон хүн зэрэг ороход хэдэн арван сервер асдаг: тус бүр нь цөөн холболт нээж, сул үед нь даруй хаана.
  const [most, idle] = process.env.VERCEL ? [2, 5_000] : [5, 30_000];
  const pool = new pg.Pool({
    ...parseAddress(url), max: Number(process.env.DATABASE_POOL ?? most),
    idleTimeoutMillis: idle, connectionTimeoutMillis: 15_000, query_timeout: 30_000, keepAlive: true,
  });
  waitForRoom(pool);
  // Холболт тасрахыг сонсох хүнгүй бол сервер бүхэлдээ унадаг. Яг тэр үед явж байсан асуулга алдаагаа өөрөө мэдээлнэ.
  pool.on('error', () => {});
  pool.on('connect', (client) => client.on('error', () => {}));
  // Хоёр драйверын асуулгын бичлэг ижил тул нэг төрлөөр ашиглана.
  const db = drizzlePostgres(pool, { schema }) as unknown as Db;
  db.transaction = async (run, config) => {
    const client = await liveClient(pool);
    try {
      const result = await (drizzlePostgres(client, { schema }) as unknown as Db).transaction(run, config);
      client.release();
      return result;
    } catch (e) {
      client.release(true); // Тасарсан, эсвэл дутуу гүйлгээтэй үлдсэн байж болзошгүй тул дахин ашиглахгүй.
      throw e;
    }
  };
  return { db, migrate: () => migratePostgres(db), close: () => pool.end() };
}

/**
 * Supabase-ийн үнэгүй сан нэг дор 200 холболт л авдаг. Дүүрсэн үед хуудас алдаа өгөхгүй: бусад сервер холболтоо
 * хаатал хүлээгээд дахин оролдоно.
 */
function waitForRoom(pool: pg.Pool): void {
  const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>;
  const awake = process.env.VERCEL ? stayAwake(pool) : () => {};
  const patient = async () => {
    for (const end = Date.now() + 15_000; ;) {
      try {
        const client = await connect();
        awake();
        return client;
      } catch (e) {
        if (!/max.client/i.test((e as Error).message) || Date.now() > end) throw e;
        await new Promise((ok) => setTimeout(ok, 100 + Math.random() * 400));
      }
    }
  };
  // pool.query() нь дотроо connect-ийг callback-тай дууддаг.
  pool.connect = ((done?: (e?: Error, client?: pg.PoolClient, release?: () => void) => void) => {
    const client = patient();
    if (!done) return client;
    client.then((c) => done(undefined, c, c.release), (e) => done(e, undefined, () => {}));
  }) as typeof pool.connect;
}

/**
 * Vercel хариугаа өгсөн серверийг царцаадаг, тэгэхэд нээлттэй холболт нь хаагдахгүй, сангийн зайг эзэлсээр үлддэг.
 * Тиймээс сүүлийн асуулгаас хойш холболтууд хаагдтал серверийг сэрүүн байлгана. Хүний авах хариу үүнийг хүлээхгүй.
 */
function stayAwake(pool: pg.Pool): () => void {
  let since = 0;
  let end = () => {};
  pool.on('remove', () => { if (!pool.totalCount) { since = 0; end(); } });
  return () => {
    if (Date.now() - since < 1_000) return;
    let close = () => {};
    const closed = new Promise<void>((ok) => { close = ok; });
    try { after(closed); } catch { return; } // Сервер асах үед хүсэлт байхгүй.
    setTimeout(close, 20_000).unref();
    end(); // Өмнөх хүсэлт дангаараа хүлээх шаардлагагүй.
    end = close;
    since = Date.now();
  };
}

/** Гүйлгээг тасарсан холболтоор эхлүүлэхгүй: дуудаж үзээд, хариугүй бол хаяад дараагийнхыг авна. */
async function liveClient(pool: pg.Pool): Promise<pg.PoolClient> {
  for (let old = pool.totalCount; ; old--) {
    const client = await pool.connect().catch((e: Error & { code?: string }) => {
      // Нууц үг, хаяг буруу, эсвэл Supabase төсөл зогссон. Сан түр ажиллахгүй байгаатай андуурахгүй.
      if (!/^(28P01|28000|3D000|ENOTFOUND|ENETUNREACH)$/.test(e.code ?? '') && !/tenant|authentication (fail|error)/i.test(e.message)) throw e;
      throw new DatabaseSetup('WRONG_DATABASE', `Өгөгдлийн санд нэвтэрч чадсангүй: ${e.message}`);
    });
    try {
      await client.query({ text: 'select 1', query_timeout: 3_000 } as pg.QueryConfig);
      return client;
    } catch (e) {
      client.release(true);
      if (old <= 0) throw e;
    }
  }
}

/**
 * Drizzle-ийн migrate()-тэй ижил хүснэгт, ижил дараалал. Ялгаа нь: Vercel дээр хэдэн сервер зэрэг асдаг тул
 * эхнийх нь дуустал бусад нь хүлээнэ, бүгд нэг transaction тул тал дутуу үлдэхгүй. Хийх зүйлгүй бол хэнийг ч хүлээхгүй.
 */
async function migratePostgres(db: Db): Promise<void> {
  const files = readMigrationFiles({ migrationsFolder: MIGRATIONS });
  await db.transaction(async (tx) => {
    const left = async () => {
      const { rows: [last] } = await tx.execute<{ at: number | null }>(sql`select max(created_at) as at from drizzle.__drizzle_migrations`);
      return files.filter((f) => f.folderMillis > (last.at ?? 0));
    };
    const { rows: [old] } = await tx.execute<{ ok: boolean }>(sql`select to_regclass('drizzle.__drizzle_migrations') is not null as ok`);
    if (old.ok && !(await left()).length) return;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ylalt migrations'))`);
    await tx.execute(sql.raw(`create schema if not exists drizzle;
      create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`));
    for (const file of await left()) {
      await tx.execute(sql.raw(file.sql.join('\n')));
      await tx.execute(sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${file.hash}, ${file.folderMillis})`);
    }
  });
}

function fromPglite(client: PGlite): Connection {
  const db = drizzlePglite(client, { schema });
  return {
    db,
    migrate: () => migratePglite(db, { migrationsFolder: MIGRATIONS }),
    close: () => client.close(),
  };
}

function connection(): Connection {
  // Vercel ажилгүй серверээ царцаадаг, тэр хооронд сангийн холболт тасардаг. Удсан бол шинээр холбогдоно.
  if (process.env.VERCEL && store.__db?.used && Date.now() - store.__db.used > 30_000) {
    void store.__db.close().catch(() => {}); // Дуусаагүй асуулга байвал дуустал нь хүлээгээд хаана.
    store.__db = undefined;
  }
  store.__db ??= connect();
  store.__db.used = Date.now();
  return store.__db;
}

/** Анх хандах үед л холбогдоно. */
export const db: Db = new Proxy({} as Db, {
  get(_, key) {
    const target = connection().db;
    const value = Reflect.get(target, key);
    return typeof value === 'function' ? value.bind(target) : value;
  },
});

export const migrate = (): Promise<void> => connection().migrate();

export async function closeDb(): Promise<void> {
  await store.__db?.close();
  store.__db = undefined;
}

/** Тестэд: санах ойд түр сан үүсгэнэ. */
export async function useMemoryDb(): Promise<void> {
  await closeDb();
  store.__db = fromPglite(new PGlite());
  await store.__db.migrate();
}

export { schema };
