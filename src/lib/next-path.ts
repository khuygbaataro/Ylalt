/** Нэвтэрсний дараа буцах хаяг. Зөвхөн энэ сайтын доторх зам: //evil.mn, /\evil.mn, https://… бүгд нүүр рүү. */
export function safeNext(value: unknown): string {
  const path = Array.isArray(value) ? value[0] : value;
  if (typeof path !== 'string' || !/^\/(?![/\\])[^\\\s]*$/.test(path)) return '/minii';
  return path.startsWith('/nevtreh') ? '/minii' : path;
}
