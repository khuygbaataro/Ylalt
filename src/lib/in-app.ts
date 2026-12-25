/**
 * Facebook, Messenger, Instagram дотор нээгдсэн хуудас. Google тэндээс нэвтрүүлдэггүй (403 disallowed_useragent),
 * харин VIP зараар ирсэн хүн бүр тэндээс орж ирдэг. Тиймээс нэвтрэхийн өмнө утасны өөрийнх нь браузер руу гаргана.
 */
const APPS: [RegExp, string][] = [
  [/Instagram/, 'Instagram'],
  [/Messenger|Orca-/, 'Messenger'],
  [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/Barcelona/, 'Threads'],
  [/musical_ly|Bytedance|TikTok/i, 'TikTok'],
  [/; wv\)/, 'Энэ програм'],
];

/** Аль програмын дотор нээгдсэн бэ. Жирийн браузер бол null. */
export const inApp = (agent: string): string | null => APPS.find(([mark]) => mark.test(agent))?.[1] ?? null;

/** Утасны браузерыг нээдэг холбоос. Аль програмд ямар холбоос ажилладгийг туршсан хүснэгт: github.com/shalanah/inapp-debugger */
export function outsideLink(url: string, agent: string): string | null {
  if (/Android/.test(agent)) return `${url.replace(/^https?/, 'intent')}#Intent;scheme=${url.split(':')[0]};end`;
  if (!/iPhone|iPad|iPod/.test(agent)) return null;
  return /Instagram/.test(agent) ? `instagram://extbrowser/?url=${encodeURIComponent(url)}` : `x-safari-${url}`;
}
