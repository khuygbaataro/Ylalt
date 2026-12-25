// Google-ээс татсан түлхүүрийн файлыг .env.local-д суулгана. Бусад мөрөнд хүрэхгүй, түлхүүрийг дэлгэцэд гаргахгүй.
//   node scripts/google.mjs                      Downloads доторх энэ сайтын client_secret….json
//   node scripts/google.mjs "C:\хавтас\файл.json"  өөр газар байгаа бол
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = join(root, '.env.local');
let env = readFileSync(existsSync(target) ? target : join(root, '.env.example'), 'utf8');
const get = (key) => env.match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ?? '';
const put = (key, value) => {
  const line = new RegExp(`^${key}=.*$`, 'gm');
  env = line.test(env) ? env.replace(line, () => `${key}=${value}`) : `${env.trimEnd()}\n${key}=${value}\n`;
};
const say = (text) => console.log(`\n${text}`);
const stop = (text) => { say(text); process.exit(1); };

const site = (get('NEXT_PUBLIC_SITE_URL') || 'http://localhost:3000').replace(/\/$/, '');
const back = `${site}/api/auth/callback/google`;
const read = (file) => { try { return { file, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch { return { file }; } };
const ready = (key) => !!key.web?.client_id && !!key.web.client_secret;
const returns = (key) => !!key.web?.redirect_uris?.includes(back);

let key;
if (process.argv[2]) {
  key = read(process.argv[2]);
  if (!ready(key)) stop('Энэ файлаас түлхүүр олдсонгүй. Google дээр «Web application» төрлийн түлхүүр үүсгээд «Download JSON» дарж авсан файл байх ёстой.');
} else {
  const files = ['Downloads', 'Desktop'].map((dir) => join(homedir(), dir)).concat(root).filter((dir) => existsSync(dir))
    .flatMap((dir) => readdirSync(dir).filter((name) => /^client_secret.*\.json$/i.test(name)).map((name) => join(dir, name)))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).map(read);
  key = files.find((f) => ready(f) && returns(f));
  // Өөр төслийн түлхүүрийг андуурч авахгүй: энэ сайтын хаяггүй файлыг эзэн нь өөрөө заана.
  if (!key) stop(files.length
    ? `Татсан файл олдсон ч энэ сайтын буцах хаяг алга:\n${files.map((f) => `  ${f.file}`).join('\n')}\n\nGoogle дээр түлхүүрийнхээ «Authorized redirect URIs»-д үүнийг нэмээрэй:\n  ${back}\n\nНэмсний дараа файлаа зааж дахин ажиллуулна:\n  node scripts/google.mjs "${files[0].file}"`
    : 'Google-ээс татсан client_secret….json файл Downloads хавтсанд алга. «Download JSON» дарж татаад дахин ажиллуулна.');
}
say(`Файл: ${key.file}`);

if (!get('ADMIN_EMAILS')) {
  console.log('\nСайтын админ болох Gmail хаягаа бичээд Enter дарна (дараа бичих бол шууд Enter):');
  for await (const line of createInterface({ input: process.stdin })) {
    const email = line.trim().toLowerCase();
    if (!email) break;
    if (/^[^\s@,"'#]+@[^\s@,"'#]+\.[a-z]{2,}$/.test(email)) { put('ADMIN_EMAILS', email); break; }
    console.log('Хаяг буруу байна. Жишээ: ner@gmail.com');
  }
}
put('GOOGLE_CLIENT_ID', key.web.client_id);
put('GOOGLE_CLIENT_SECRET', key.web.client_secret);
writeFileSync(target, env);
say('Түлхүүрийг .env.local файлд хадгаллаа.');

// Зориуд буруу код явуулна: түлхүүр зөв бол Google кодыг, буруу бол түлхүүрийг голдог.
const { error } = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', signal: AbortSignal.timeout(10_000),
  body: new URLSearchParams({ client_id: key.web.client_id, client_secret: key.web.client_secret, code: 'shalgalt', grant_type: 'authorization_code', redirect_uri: back }),
}).then((r) => r.json()).catch(() => ({}));
if (error === 'invalid_grant') say('Google түлхүүрийг зөвшөөрлөө.');
else if (/client/.test(error ?? '')) stop('Google энэ түлхүүрийг танихгүй байна. Дөнгөж үүсгэсэн бол 5 минутын дараа дахин ажиллуулаарай. Дахин болохгүй бол Google дээр шинэ түлхүүр үүсгэнэ.');
else say('Google-ээр шалгаж чадсангүй. Нэвтэрч үзэхэд ажиллах эсэх нь мэдэгдэнэ.');
if (!returns(key)) say(`Google дээр «Authorized redirect URIs»-д энэ хаяг байгаа эсэхийг шалгаарай:\n  ${back}`);

say(`Одоо ${site}/nevtreh дээр «Google-ээр үргэлжлүүлэх» дарж үзээрэй.${get('ADMIN_EMAILS') ? ` ${get('ADMIN_EMAILS')} нэвтэрмэгц админ болно.` : ''}`);
say(`Татсан файлд нууц түлхүүр бий. Хүнд бүү явуул, ажилласны дараа устгаарай.\n`);
process.exit(0);
