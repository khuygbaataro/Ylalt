// .env.local доторх түлхүүрүүдийг Vercel-д буулгахад бэлэн болгож хуулна. Утгыг нь дэлгэцэд гаргахгүй.
//   node scripts/vercel-env.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const lines = (name) => readFileSync(file(name), 'utf8').split(/\r?\n/).map((line) => line.trim());
const stop = (text) => { console.log(`\n${text}\n`); process.exit(1); };
if (!existsSync(file('.env.local'))) stop('.env.local файл алга. Хуулах түлхүүр байхгүй.');

// Зөвхөн энэ компьютерт хамаатай, эсвэл Vercel дээр Supabase холбоход өөрөө бичигддэг утга.
const HERE = /^(?:NEXT_PUBLIC_SITE_URL|DATABASE_URL|POSTGRES_\w+|(?:NEXT_PUBLIC_)?SUPABASE_\w+|DATA_DIR|LOCAL_LOGIN|CLAUDE_LOGIN|JOBS)=/;
const usual = new Set(lines('.env.example'));
const filled = lines('.env.local').filter((line) => /^[A-Z][A-Z0-9_]*=\s*(?!""|'')\S/.test(line) && !HERE.test(line) && !usual.has(line));
if (!filled.length) stop('.env.local дотор бөглөсөн түлхүүр алга. Эхлээд docs/holboh.md-ийн дагуу түлхүүрээ оруулаарай.');

// clip.exe кирилл үсгийг зөвхөн UTF-16-аар зөв хуулдаг.
const { status } = spawnSync('clip.exe', { input: Buffer.from(filled.join('\r\n'), 'utf16le') });
if (status !== 0) stop('Хуулж чадсангүй. Энэ команд зөвхөн Windows дээр ажиллана.');

console.log(`
Хууллаа: ${filled.map((line) => line.split('=')[0]).join(', ')}

Vercel дээр төслөө нээгээд:
  1. Settings, Environment Variables хэсэгт «Add Environment Variable» дарна.
  2. «Key» нүдэн дээр дараад Ctrl+V, дараа нь «Save».
  3. Deployments хэсгийн хамгийн дээд мөрийн баруун талын гурван цэг, «Redeploy».

Хуулсан зүйлд нууц түлхүүр бий. Чат, имэйл рүү бүү буулгаарай.
`);
