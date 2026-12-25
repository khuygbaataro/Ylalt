import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const BACK = 'http://localhost:3000/api/auth/callback/google';
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tulhuur-'));
  for (const d of ['scripts', 'Downloads']) mkdirSync(join(dir, d));
  copyFileSync('scripts/google.mjs', join(dir, 'scripts/google.mjs'));
  copyFileSync('.env.example', join(dir, '.env.example'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const env = () => readFileSync(join(dir, '.env.local'), 'utf8');
const download = (name: string, uris: string[], type = 'web', at = 1_700_000_000) => {
  const file = join(dir, 'Downloads', name);
  writeFileSync(file, JSON.stringify({ [type]: { client_id: `${name}.apps.googleusercontent.com`, client_secret: `NUUTS-${name}`, redirect_uris: uris } }));
  utimesSync(file, at, at);
  return file;
};
/** Жинхэнэ Google, жинхэнэ .env.local-д хүрэхгүй: түр хавтсанд, хуурамч хариутай. */
function run(typed = '\n', { answer = 'invalid_grant', args = [] as string[] } = {}) {
  const fake = `data:text/javascript,globalThis.fetch=async()=>Response.json({error:'${answer}'})`;
  const r = spawnSync(process.execPath, ['--import', fake, join(dir, 'scripts/google.mjs'), ...args], { cwd: tmpdir(), input: typed, encoding: 'utf8', env: { ...process.env, USERPROFILE: dir, HOME: dir } });
  expect(r.stdout + r.stderr).not.toContain('NUUTS');
  return { code: r.status, text: r.stdout + r.stderr };
}

it('энэ сайтын түлхүүрийг олж суулгана, админыг асууна, дахин ажиллуулахад бусад мөрөнд хүрэхгүй', () => {
  download('client_secret_1.json', [BACK]);
  download('client_secret_uur.json', ['https://uur-tusul.mn/callback'], 'web', 1_800_000_000);
  expect(run('buruu hayag\nEzen@Gmail.com\n')).toMatchObject({ code: 0, text: expect.stringContaining('Google түлхүүрийг зөвшөөрлөө') });
  expect(env()).toContain('\nGOOGLE_CLIENT_ID=client_secret_1.json.apps.googleusercontent.com\nGOOGLE_CLIENT_SECRET=NUUTS-client_secret_1.json\n');
  expect(env()).toContain('\nADMIN_EMAILS=ezen@gmail.com\n');

  writeFileSync(join(dir, '.env.local'), env().replace('ANTHROPIC_API_KEY=', 'ANTHROPIC_API_KEY=minii-$&-tulhuur').replace(/\n/g, '\r\n'));
  const before = env();
  download('client_secret_2.json', [BACK], 'web', 1_900_000_000);
  expect(run().code).toBe(0);
  expect(env()).toBe(before.replaceAll('client_secret_1.json', 'client_secret_2.json'));
});

it('файлгүй, өөр сайтынх, буруу төрлийн файл бол юу ч бичихгүй, юу хийхийг хэлнэ', () => {
  expect(run()).toMatchObject({ code: 1, text: expect.stringContaining('Download JSON') });
  const other = download('client_secret_uur.json', ['https://uur-tusul.mn/callback']);
  expect(run()).toMatchObject({ code: 1, text: expect.stringContaining(BACK) });
  expect(run('\n', { args: [download('client_secret_app.json', [], 'installed')] })).toMatchObject({ code: 1, text: expect.stringContaining('Web application') });
  expect(existsSync(join(dir, '.env.local'))).toBe(false);
  // Файлаа өөрөө заавал авна, хаягаа нэмэхийг сануулна.
  expect(run('\n', { args: [other] })).toMatchObject({ code: 0, text: expect.stringContaining('Authorized redirect URIs') });
});

it('Google түлхүүрийг танихгүй, эсвэл сүлжээгүй бол үнэнээр нь хэлнэ', () => {
  download('client_secret_1.json', [BACK]);
  expect(run('\n', { answer: 'invalid_client' })).toMatchObject({ code: 1, text: expect.stringContaining('танихгүй') });
  expect(run('', { answer: '' })).toMatchObject({ code: 0, text: expect.stringContaining('шалгаж чадсангүй') });
});
