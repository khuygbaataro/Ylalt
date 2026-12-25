/**
 * Сайтын дүрс, Facebook-т хуваалцахад гарах зургийг зурна. Лого, өнгө, үг өөрчлөгдвөл дахин ажиллуулна:
 *   npm run dev              (нэг цонхонд)
 *   node scripts/brand.mjs   (өөр цонхонд)
 *
 * src/app/icon.svg             цонхны дүрс. Гараар зурсан, бусад нь үүнээс гарна.
 * src/app/apple-icon.png       iPhone-ы нүүр дэлгэц
 * public/icon-512.png          Android-ы нүүр дэлгэц, Facebook хуудасны профайл зураг
 * src/app/opengraph-image.png  хуваалцах зураг (1200x630), .alt.txt нь түүний тайлбар
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const site = process.env.SITE ?? 'http://localhost:3000';

// Утас өөрөө буланг нь дугуйруулж, дугуй болгож огтолдог: дэвсгэр нь бүтэн, тэмдэг нь төвдөө багтсан байна.
const icon = readFileSync('src/app/icon.svg', 'utf8');
const [, color] = /<rect[^>]*fill="([^"]+)"/.exec(icon);
const mark = icon.slice(icon.indexOf('<path'), icon.indexOf('</svg>'));
const square = (size, scale) => sharp(Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}"><rect width="48" height="48" fill="${color}"/>`
  + `<g transform="translate(24 24) scale(${scale}) translate(-24 -24)">${mark}</g></svg>`,
)).png({ compressionLevel: 9 });
mkdirSync('public', { recursive: true });
await square(180, 0.82).toFile('src/app/apple-icon.png');
await square(512, 0.74).toFile('public/icon-512.png');

const args = ['--disable-lcd-text']; // үсгийн ирмэг өнгөтэй болохоос сэргийлнэ
const browser = await chromium.launch({ channel: 'msedge', args }).catch(() => chromium.launch({ channel: 'chrome', args }));
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await page.goto(site, { waitUntil: 'networkidle' });
  // Дээд талд нь лого, уриа, доор нь нүүрний жижиг машинууд. Чатанд дөрвөлжин болгож тайрахад лого төвдөө үлдэнэ.
  const alt = await page.evaluate(async () => {
    const logo = document.querySelector('header a[href="/"] svg').cloneNode(true);
    const cars = [...document.querySelectorAll('main section a > svg')].slice(0, 4).map((car) => car.cloneNode(true));
    const [name, tagline] = document.title.split(': ');
    logo.style.cssText = 'display:block;height:124px;width:auto;margin:0 auto';
    for (const car of cars) car.style.cssText = 'width:236px;height:auto';
    document.body.innerHTML = `
      <div id="share" style="position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;background:var(--color-plate);color:var(--color-ink)">
        <div style="flex:1;display:grid;align-content:center;gap:40px">
          <p style="text-align:center;font-size:46px;line-height:1.2;font-weight:600;letter-spacing:-.01em"></p>
        </div>
        <div style="display:flex;justify-content:center;align-items:end;gap:34px;height:212px;padding-bottom:38px;background:var(--color-gravel)"></div>
      </div>`;
    const [top, road] = document.getElementById('share').children;
    top.firstElementChild.textContent = tagline;
    top.prepend(logo);
    road.append(...cars);
    await document.fonts.ready;
    return `${name}: ${tagline}`;
  });
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }); // хөгжүүлэлтийн товч зурагт орохгүй
  await page.screenshot({ path: 'src/app/opengraph-image.png' });
  writeFileSync('src/app/opengraph-image.alt.txt', alt);
  console.log(alt);
} finally {
  await browser.close();
}
