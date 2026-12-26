import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vercel-env-'));
  mkdirSync(join(dir, 'scripts'));
  copyFileSync('scripts/vercel-env.mjs', join(dir, 'scripts/vercel-env.mjs'));
  copyFileSync('.env.example', join(dir, '.env.example'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Жинхэнэ .env.local, хүний хуулсан зүйлд хүрэхгүй: хуулах команд нь файлд бичнэ. */
function run(env?: string) {
  if (env !== undefined) writeFileSync(join(dir, '.env.local'), env);
  const out = join(dir, 'huulsan');
  const fake = `import cp from 'node:child_process'; import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    cp.spawnSync = (name, { input }) => { fs.writeFileSync(${JSON.stringify(out)}, input); return { status: name === 'clip.exe' ? 0 : 1 }; }; syncBuiltinESMExports();`;
  const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(fake)}`, join(dir, 'scripts/vercel-env.mjs')], { encoding: 'utf8' });
  return { code: r.status, text: r.stdout + r.stderr, copied: existsSync(out) ? readFileSync(out, 'utf16le') : null };
}

it('бөглөсөн түлхүүрийг л хуулна, утгыг нь дэлгэцэд гаргахгүй', () => {
  const env = `${readFileSync('.env.example', 'utf8')}
GOOGLE_CLIENT_ID=id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET="NUUTS"
DATABASE_URL=postgres://localhost/NUUTS
POSTGRES_URL=postgres://localhost/NUUTS
SUPABASE_SECRET_KEY=NUUTS
NEXT_PUBLIC_SUPABASE_URL=https://a.supabase.co
CLAUDE_LOGIN=1
BANK_OWNER=Бат Дорж
QPAY_CLIENT_ID=""
`.replace(/\n/g, '\r\n');
  const r = run(env);
  expect(r.code).toBe(0);
  expect(r.copied).toBe('GOOGLE_CLIENT_ID=id.apps.googleusercontent.com\r\nGOOGLE_CLIENT_SECRET="NUUTS"\r\nBANK_OWNER=Бат Дорж');
  expect(r.text).toContain('Хууллаа: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BANK_OWNER\n');
  expect(r.text).not.toMatch(/NUUTS|googleusercontent|Дорж/);
});

it('файл байхгүй, түлхүүр бөглөөгүй бол юу ч хуулахгүй', () => {
  expect(run()).toMatchObject({ code: 1, copied: null, text: expect.stringContaining('алга') });
  expect(run(readFileSync('.env.example', 'utf8'))).toMatchObject({ code: 1, copied: null, text: expect.stringContaining('алга') });
});
