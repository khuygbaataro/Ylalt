/**
 * Чөлөөт бичвэр дэх утасны дугаар. Зарын маягт, хайлт, AI руу явуулах, API-аар нийтлэх бүгд энэ нэг дүрмийг
 * хэрэглэнэ: газар бүр өөр дүрэмтэй байвал нэг нь нуусан дугаарыг нөгөө нь гаргана.
 */

// Хүн "9911 2233", "99-11-22-33", "(9911) 2233", "9.9.1.1…", "9️⃣9️⃣…" гэж янз бүрээр бичдэг.
const KEYCAP = String.raw`\uFE0F?\u20E3`;
const GAP = String.raw`(?:[^\S\n]|[.,\-‐‑‒–—/_*()|~·]|${KEYCAP}){0,3}`;
const PHONE = String.raw`(?<!\d)((?:\+|00)?\(?976${GAP})?([5-9](?:${GAP}\d){7})(?:${KEYCAP})?(?!\d)`;

const SHAPES = new Set(['8', '4-4', '2-2-2-2', '4-2-2', '2-2-4', '2-4-2', '2-6', '6-2', '1-1-1-1-1-1-1-1']);
const YEAR = /^(?:19[5-9]|20[0-4])\d$/;
const LABEL = /(?:(?<!\p{L})(?:утас|утсаар|утсаа|утсанд|дугаар(?:аар|ууд|т)?(?!\p{L})|холбогд|холбоо\s+барих|залга|utas|utsaar|dugaar(?:aar|uud|t)?(?!\p{L})|holbogd|holboo\s+barih|zalga|tel|phone|mobile)\p{L}*|[☎📞📱📲])[^\p{L}\d]{0,6}$/iu;
const MONEY = /^\s*(?:₮|\$|¥|төг|tug|mnt|вон|won|доллар)/iu;
const MANY = /^\s*(?:сая|саяын|say|saya|мянга|мянган|мян|myanga|myangan)(?!\p{L})/iu;
const MEASURE = /^\s*(?:км|km|явсан|гүйсэн|гүйлт|cc|см|л|литр)(?!\p{L})|^\s*%/iu;
const OF_YEAR = /^\s*(?:он|оны|онд|on|ony)(?!\p{L})/iu;

/** Найман орон ижил хэдий ч үнэ, он, гүйлт байж болно: «55 2016 85 мянга», «85 000 000», «8500-9000 км». */
function isPhone(raw: string, before: string, after: string, prefixed: boolean): boolean {
  if (MONEY.test(after)) return false;
  if (prefixed || LABEL.test(before)) return true;
  const groups = raw.split(/\D+/).filter(Boolean);
  const last = groups.at(-1)!;
  if (!SHAPES.has(groups.map((g) => g.length).join('-')) || Number(groups.join('')) % 100_000 === 0) return false;
  if (groups.length === 1) return true;
  if (/^(?:50|55|60)[\s,]/.test(raw)) return false; // Приус 50, 55, 60-ын араас он, гүйлт, үнэ бичдэг.
  if (groups.length === 2 && last.length === 6 && last.endsWith('000')) return false;
  if (groups.length > 2 && (groups.some((g) => YEAR.test(g)) || (raw.includes('/') && /[^\d/]/.test(raw)))) return false;
  if (MEASURE.test(after) || (last.length <= 3 && MANY.test(after))) return false;
  return !(OF_YEAR.test(after) && (last.length === 2 || YEAR.test(last)));
}

/** Олдсон утас бүрийг put-ын буцаасан зүйлээр солино. phone нь 8 орон, found нь бичвэрт байсан хэлбэр. */
export function replacePhones(text: string, put: (phone: string, found: string) => string): string {
  const re = new RegExp(PHONE, 'gu');
  let out = '';
  let done = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let from = m.index;
    let to = re.lastIndex;
    if (!isPhone(m[2], text.slice(Math.max(0, from - 30), from), text.slice(to, to + 12), Boolean(m[1]))) {
      re.lastIndex = from + 1; // «55 2016 85, 9911…»: буруу эхлэл жинхэнэ дугаарыг далдлахгүй.
      continue;
    }
    if (text[from - 1] === '(' && (text.slice(from, to).includes(')') || text[to] === ')')) {
      if (!text.slice(from, to).includes(')')) to++;
      from--;
    }
    out += text.slice(done, from) + put(m[2].replace(/\D/g, ''), text.slice(from, to));
    done = re.lastIndex = to;
  }
  return out + text.slice(done);
}

const MARK = '\uE000';
const WORDS = String.raw`(?:(?:(?<!\p{L})(?:холбогдох|холбоо\s+барих|утасны|утас|утсаар|дугаар|залгах|utas|utasnii|utasni|dugaar|holbogdoh|holboo\s+barih|zalgah|tel|phone)(?!\p{L})|[☎📞📱📲]\uFE0F?)[\s:.,\-–—]*)*`;
const TAIL = String.raw`(?:\s*(?:дугаарт|дугаараар|утсаар|утсанд|руу|луу))?(?:\s*(?:холбогдоно\s+уу|холбогдоорой|залгана\s+уу|залгаарай))?`;
const LABELLED = new RegExp(`${WORDS}${MARK}(?:[\\s,;/|]*(?:эсвэл|болон|ба)?[\\s,;/|]*${MARK})*${TAIL}`, 'giu');

/** Утсыг «Утас:» гэх мэт үгтэй нь авч хаясан бичвэр. */
export function dropPhones(text: string): string {
  return replacePhones(text, () => MARK).split('\n').map((line) => {
    if (!line.includes(MARK)) return line;
    const rest = line.replace(LABELLED, '').replace(/([.,;:])(?:\s*[.,;:])+/g, '$1')
      .replace(/^[\s.,;:/|)\-–—]+|[\s,;:/|(\-–—]+$/g, '');
    return /[\p{L}\d]/u.test(rest) ? rest : '';
  }).join('\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
