import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * DATABASE_URL байвал жинхэнэ Postgres, байхгүй бол .data/db доторх PGlite.
 * PGlite-ийг зэрэг нэг л процесс нээж болно: сервер ажиллаж байхад скриптээр бүү нээ.
 */
export type Db = PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

type Connection = { db: Db; migrate: () => Promise<void>; close: () => Promise<void> };

const MIGRATIONS = path.join(/* turbopackIgnore: true */ process.cwd(), 'src/db/migrations');
const store = globalThis as unknown as { __db?: Connection };

function connect(): Connection {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('Build хийх үед өгөгдлийн сан нээхгүй. Энэ хуудсыг dynamic болго.');
  }
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, { max: Number(process.env.DATABASE_POOL ?? 5), prepare: false });
    const db = drizzlePostgres(client, { schema });
    return {
      // Хоёр драйверын асуулгын бичлэг ижил тул нэг төрлөөр ашиглана.
      db: db as unknown as Db,
      migrate: () => migratePostgres(db as PostgresJsDatabase<typeof schema>, { migrationsFolder: MIGRATIONS }),
      close: () => client.end(),
    };
  }
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), process.env.DATA_DIR ?? '.data', 'db');
  mkdirSync(dir, { recursive: true });
  return fromPglite(new PGlite(dir));
}

function fromPglite(client: PGlite): Connection {
  const db = drizzlePglite(client, { schema });
  return {
    db,
    migrate: () => migratePglite(db, { migrationsFolder: MIGRATIONS }),
    close: () => client.close(),
  };
}

const connection = (): Connection => (store.__db ??= connect());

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
