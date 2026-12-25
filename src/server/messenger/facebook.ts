import 'server-only';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { site } from '@/config/site';
import { connected, sameText } from '../env';
import type { InEvent, OutMessage } from './types';

/** Facebook-ийн талын хэлбэр: гарын үсэг, ирэх үйл явдал, гарах мессеж. */
export const GRAPH = 'https://graph.facebook.com/v27.0';

export const validSignature = (raw: string, header: string | null, secret: string): boolean =>
  !!header && sameText(header, `sha256=${createHmac('sha256', secret).update(raw, 'utf8').digest('hex')}`);

/** m.me/<хуудас>?ref=zar холбоосоор орж ирсэн хүн юу хийх гэж байгаа вэ. */
const REFS: Record<string, string> = { zar: 'SELL', haih: 'FIND' };
const Referral = z.object({ ref: z.string().max(500).optional() }).optional();

const Messaging = z.object({
  sender: z.object({ id: z.string().regex(/^\d{1,40}$/) }),
  message: z.object({
    mid: z.string().max(400).optional(), text: z.string().optional(), is_echo: z.boolean().optional(),
    quick_reply: z.object({ payload: z.string() }).optional(),
    attachments: z.array(z.object({ type: z.string(), payload: z.object({ url: z.string().optional(), sticker_id: z.number().optional() }).nullish() })).optional(),
  }).optional(),
  postback: z.object({ mid: z.string().max(400).optional(), payload: z.string().optional(), referral: Referral }).optional(),
  referral: Referral,
});

/** Мэдэхгүй, бидэнд хамаагүй үйл явдлыг чимээгүй алгасна. */
export function eventsOf(body: unknown): InEvent[] {
  const page = z.object({ object: z.literal('page'), entry: z.array(z.object({ messaging: z.array(z.unknown()).optional() })) }).safeParse(body);
  if (!page.success) return [];
  return page.data.entry.flatMap((x) => x.messaging ?? []).flatMap((raw): InEvent[] => {
    const e = Messaging.safeParse(raw);
    if (!e.success || e.data.message?.is_echo) return [];
    const { sender, message, postback, referral } = e.data;
    // Шинэ яриа бол «Эхлэх» товчтой хамт, хуучин яриа бол дангаараа ирнэ.
    const ref = REFS[(referral ?? postback?.referral)?.ref ?? ''];
    if (!message && !postback && !ref) return [];
    const images = (message?.attachments ?? []).flatMap((a) => (a.type === 'image' && a.payload?.url && !a.payload.sticker_id ? [a.payload.url] : []));
    return [{
      psid: sender.id, mid: message?.mid ?? postback?.mid, text: message?.text, payload: ref ?? message?.quick_reply?.payload ?? postback?.payload,
      images, other: !images.length && !!message?.attachments?.length,
    }];
  });
}

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

export function toGraph(m: OutMessage): Record<string, unknown> {
  const quick = m.replies?.length ? { quick_replies: m.replies.slice(0, 13).map((r) => ({ content_type: 'text', title: cut(r.title, 20), payload: r.payload.slice(0, 1000) })) } : {};
  if (m.cards?.length) {
    const elements = m.cards.slice(0, 10).map((c) => ({
      title: cut(c.title, 80), subtitle: cut(c.subtitle, 80), ...(c.image && { image_url: c.image }),
      default_action: { type: 'web_url', url: c.url }, buttons: [{ type: 'web_url', title: 'Зарыг харах', url: c.url }],
    }));
    return { attachment: { type: 'template', payload: { template_type: 'generic', elements } }, ...quick };
  }
  if (m.buttons?.length) {
    const buttons = m.buttons.slice(0, 3).map((b) => (b.url ? { type: 'web_url', title: cut(b.title, 20), url: b.url } : { type: 'postback', title: cut(b.title, 20), payload: b.payload }));
    return { attachment: { type: 'template', payload: { template_type: 'button', text: cut(m.text ?? '', 640), buttons } }, ...quick };
  }
  return { text: cut(m.text ?? '', 2000), ...quick };
}

function login() {
  const token = process.env.MESSENGER_PAGE_ACCESS_TOKEN ?? '';
  return { access_token: token, appsecret_proof: createHmac('sha256', process.env.MESSENGER_APP_SECRET ?? '').update(token).digest('hex') };
}

/** Чат нээхэд харагдах мэндчилгээ, «Эхлэх» товч, доод цэс. */
export const profile = () => ({
  get_started: { payload: 'START' },
  greeting: [{ locale: 'default', text: 'Зураг, мэдээллээ чатаар илгээхэд автомат туслах машины тань зарыг бэлдэж өгнө.' }],
  persistent_menu: [{
    locale: 'default', composer_input_disabled: false,
    call_to_actions: [
      { type: 'postback', title: 'Зар нэмэх', payload: 'SELL' }, { type: 'postback', title: 'Машин хайх', payload: 'FIND' },
      { type: 'postback', title: 'Хүнтэй ярих', payload: 'HUMAN' }, { type: 'web_url', title: 'Сайт нээх', url: site.url },
    ],
  }],
});

/** Page-ийг холбосны дараа админ нэг удаа дарна: мессежийг манай сайт руу дамжуулж, цэсийг тавина. */
export async function setupMessenger(): Promise<{ ok: boolean; message: string }> {
  if (!connected.messenger()) return { ok: false, message: 'Messenger холбогдоогүй байна. Эхлээд түлхүүрүүдээ нэмнэ үү.' };
  const page = process.env.FB_PAGE_ID || 'me';
  const steps = [
    { name: 'Мессеж дамжуулах', path: `${page}/subscribed_apps`, body: { subscribed_fields: ['messages', 'messaging_postbacks', 'messaging_referrals'] } },
    { name: 'Цэс тавих', path: `${page}/messenger_profile`, body: profile() },
  ];
  for (const s of steps) {
    const res = await fetch(`${GRAPH}/${s.path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15_000), body: JSON.stringify({ ...login(), ...s.body }),
    }).catch(() => null);
    if (res?.ok) continue;
    const code = ((await res?.json().catch(() => null)) as { error?: { code?: number } } | null)?.error?.code;
    return { ok: false, message: `${s.name} алхам амжилтгүй боллоо${code ? ` (Facebook алдаа ${code})` : ''}. Түлхүүрийн эрх, Page-ээ шалгана уу.` };
  }
  return { ok: true, message: 'Чатын цэс Page дээр гарлаа.' };
}

export async function sendToFacebook(psid: string, m: OutMessage, attempt = 1): Promise<void> {
  const res = await fetch(`${GRAPH}/${process.env.FB_PAGE_ID || 'me'}/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ ...login(), recipient: { id: psid }, messaging_type: 'RESPONSE', message: toGraph(m) }),
  }).catch(() => null);
  if (res?.ok) return;
  const error = ((await res?.json().catch(() => null)) as { error?: { code?: number; error_subcode?: number } } | null)?.error;
  // 1, 2, 4, 613: түр зуурын алдаа. 10/2018278 (24 цаг өнгөрсөн), 551 (хүн хаасан) зэргийг дахин илгээхгүй.
  if (attempt < 3 && (!res || res.status >= 500 || [1, 2, 4, 613].includes(error?.code ?? 0))) {
    await new Promise((ok) => setTimeout(ok, attempt * 1500));
    return sendToFacebook(psid, m, attempt + 1);
  }
  console.error('[messenger] илгээгдсэнгүй', res?.status ?? 'холболт', error?.code ?? '', error?.error_subcode ?? '');
}
