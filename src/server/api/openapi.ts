import { z } from 'zod';
import { absoluteUrl, site } from '@/config/site';
import { onVercel } from '../env';
import { ERROR_CODES } from './handler';
import {
  carsOut, createBody, errorOut, INPUT_HELP, LIST_PARAMS, listOut, MULTI, ownListingOut, patchBody, PER_PAGE, photoBody, photoOut, priceOut,
  priceQuery, publicListing, publishBody, webhookBody, webhookNewOut, webhookOut, type Help,
} from './schema';

type Json = Record<string, unknown>;
export type Prop = { type?: string | string[]; description?: string; enum?: unknown[]; $ref?: string; [k: string]: unknown };
export type ObjectSchema = { type: 'object'; properties: Record<string, Prop>; required?: string[] };
export type Param = { name: string; in: 'query' | 'path'; required: boolean; description: string; schema: Prop; style?: string; explode?: boolean };
export type Access = 'open' | 'read' | 'write';
export type Operation = {
  operationId: string; summary: string; description?: string; 'x-access': Access; security: Json[]; parameters?: Param[];
  requestBody?: { required: boolean; content: Record<string, { schema: Json }> }; responses: Record<string, Json>;
};

/** Vercel 4.5 МБ-аас том хүсэлтийг сайтад хүргэлгүй буцаадаг. */
const UPLOAD_MB = onVercel ? 4 : 20;

const describe = (h: Help) => h.help + (h.options ? `. ${h.options.map((o) => `${o.value}: ${o.label}`).join(', ')}` : '');

/** Шалгалтын схемээс нь үүсгэнэ: баримт бичиг кодоос зөрөх боломжгүй. */
function toJson(schema: z.ZodType, io: 'input' | 'output'): ObjectSchema {
  const { $schema: _, ...json } = z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  return json as unknown as ObjectSchema;
}

function inputJson(schema: z.ZodType): ObjectSchema {
  const json = toJson(schema, 'input');
  for (const [name, prop] of Object.entries(json.properties)) {
    const help = INPUT_HELP[name as keyof typeof INPUT_HELP];
    prop.description = describe(help);
    if (name === 'aimag') prop.enum = help.options!.map((o) => o.value);
    if (name === 'district') json.properties[name] = { anyOf: [{ type: 'string', enum: help.options!.map((o) => o.value) }, { type: 'null' }], description: prop.description };
  }
  return json;
}

const listParams: Param[] = [
  ...Object.entries(LIST_PARAMS).map(([name, p]): Param => {
    const one: Prop = { type: p.type ?? 'string', ...(p.options && { enum: p.options.map((o) => o.value) }) };
    return { name, in: 'query', required: false, description: describe(p), ...(MULTI.has(name) ? { schema: { type: 'array', items: one }, style: 'form', explode: false } : { schema: one }) };
  }),
  { name: 'per_page', in: 'query', required: false, description: PER_PAGE.help, schema: { type: 'integer', minimum: 1, maximum: PER_PAGE.max, default: PER_PAGE.default } },
];

const priceParams = (): Param[] => {
  const json = inputJson(priceQuery);
  return Object.entries(json.properties).map(([name, { description = '', ...schema }]) =>
    ({ name, in: 'query', required: json.required?.includes(name) ?? false, description, schema }));
};
const idParam: Param = { name: 'id', in: 'path', required: true, description: 'Дугаар', schema: { type: 'integer' } };
const dealerParam: Param = { name: 'dealer', in: 'query', required: false, description: LIST_PARAMS.dealer.help, schema: { type: 'string' } };

type Spec = {
  method: 'get' | 'post' | 'patch' | 'delete'; path: string; id: string; summary: string; about?: string; access: Access; params?: Param[];
  body?: string; optionalBody?: boolean; file?: boolean; out?: string; many?: boolean; status?: number; type?: string;
};

const SPECS: Spec[] = [
  { method: 'get', path: '/listings', id: 'listListings', summary: 'Зар хайх', access: 'open', params: listParams, out: 'ListingPage', about: 'Сайтын хайлтын холбоостой ижил параметртэй. Олон утгыг таслалаар бичнэ. Төлбөртэй онцолсон зар vip: true гэж ирнэ.' },
  { method: 'get', path: '/listings/{id}', id: 'getListing', summary: 'Нэг зар', access: 'open', params: [idParam], out: 'Listing', about: 'Өөрийн зараа түлхүүртэй уншвал ноорог нь ч харагдаж, OwnListing хэлбэрээр ирнэ.' },
  { method: 'post', path: '/listings', id: 'createListing', summary: 'Зар нэмэх', access: 'write', body: 'ListingInput', out: 'OwnListing', status: 201, about: 'Зар ноорог болж үүснэ. missing хоосон болсны дараа publish дуудна. external_id давхардвал байгаа зар 200 кодтой буцна.' },
  { method: 'patch', path: '/listings/{id}', id: 'updateListing', summary: 'Зар засах', access: 'write', params: [idParam], body: 'ListingPatch', out: 'OwnListing', about: 'Зөвхөн илгээсэн талбар өөрчлөгдөнө.' },
  { method: 'post', path: '/listings/{id}/publish', id: 'publishListing', summary: 'Нийтлэх', access: 'write', params: [idParam], body: 'Publish', optionalBody: true, out: 'OwnListing', about: 'Автомат шалгалтад эргэлзвэл төлөв нь pending болж, хүн хянасны дараа гарна.' },
  { method: 'post', path: '/listings/{id}/sold', id: 'markSold', summary: 'Зарагдсан гэж тэмдэглэх', access: 'write', params: [idParam], out: 'OwnListing', about: 'Зөвхөн нийтлэгдсэн зарыг. Шалгагдаж буй, буулгасан зарт 409 буцаана.' },
  { method: 'post', path: '/listings/{id}/archive', id: 'archiveListing', summary: 'Зар буулгах', access: 'write', params: [idParam], out: 'OwnListing' },
  { method: 'post', path: '/listings/{id}/renew', id: 'renewListing', summary: 'Хугацаа сунгах', access: 'write', params: [idParam], out: 'OwnListing', about: 'Буулгасан, дууссан, зарагдсан зарыг дахин нийтэлнэ. publish-тэй адил шалгалтаар орно.' },
  { method: 'post', path: '/photos', id: 'uploadPhoto', summary: 'Зураг оруулах', access: 'write', body: 'PhotoUrl', file: true, out: 'Photo', status: 201, about: `Файлаа file талбарт, эсвэл холбоосыг url талбарт өгнө. Файл ${UPLOAD_MB} МБ, холбоосны зураг 20 МБ хүртэл.` },
  { method: 'get', path: '/cars', id: 'listCars', summary: 'Марк, загвар, цувралын жагсаалт', access: 'open', out: 'Cars' },
  { method: 'get', path: '/price', id: 'getPrice', summary: 'Зах зээлийн үнэ', access: 'open', params: priceParams(), out: 'Price' },
  { method: 'get', path: '/webhooks', id: 'listWebhooks', summary: 'Миний webhook-ууд', access: 'read', out: 'Webhook', many: true },
  { method: 'post', path: '/webhooks', id: 'createWebhook', summary: 'Webhook нэмэх', access: 'write', body: 'WebhookInput', out: 'WebhookCreated', status: 201 },
  { method: 'delete', path: '/webhooks/{id}', id: 'deleteWebhook', summary: 'Webhook устгах', access: 'write', params: [idParam], status: 204 },
  { method: 'get', path: '/feeds/facebook.csv', id: 'facebookFeed', summary: 'Facebook каталогийн файл', access: 'open', params: [dealerParam], type: 'text/csv' },
  { method: 'get', path: '/openapi.json', id: 'openapi', summary: 'Энэ тодорхойлолт', access: 'open', type: 'application/json' },
];

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

function operation(s: Spec): Operation {
  const errors = [...(s.access === 'open' ? [] : [401, 403]), ...(s.params?.includes(idParam) || s.id === 'facebookFeed' ? [404] : []), ...(s.body || s.params ? [422] : []), ...(s.access === 'write' ? [409] : []), 429];
  const out = s.out && (s.many ? { type: 'object', properties: { data: { type: 'array', items: ref(s.out) } } } : ref(s.out));
  return {
    operationId: s.id, summary: s.summary, ...(s.about && { description: s.about }), 'x-access': s.access,
    // {} нь "түлхүүргүй ч болно" гэсэн үг.
    security: s.access === 'open' ? [{}, { key: [] }] : [{ key: [] }],
    ...(s.params && { parameters: s.params }),
    ...(s.body && { requestBody: { required: !s.optionalBody, content: {
      'application/json': { schema: ref(s.body) },
      ...(s.file && { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary', description: 'JPG, PNG, WebP' } } } } }),
    } } }),
    responses: {
      [s.status ?? 200]: { description: 'Амжилттай', ...(out || s.type ? { content: { [s.type ?? 'application/json']: { schema: out || { type: s.type === 'text/csv' ? 'string' : 'object' } } } } : {}) },
      ...Object.fromEntries(errors.sort().map((c) => [c, { description: ERROR_CODES[c].help, content: { 'application/json': { schema: ref('Error') } } }])),
    },
  };
}

export type OpenApi = {
  openapi: string; info: Json; servers: { url: string }[]; paths: Record<string, Partial<Record<Spec['method'], Operation>>>;
  components: { schemas: Record<string, ObjectSchema>; securitySchemes: Json };
};

let made: OpenApi | null = null;

export function openapi(): OpenApi {
  if (made) return made;
  const paths: OpenApi['paths'] = {};
  for (const s of SPECS) (paths[s.path] ??= {})[s.method] = operation(s);
  return (made = {
    openapi: '3.1.0',
    info: { title: `${site.name} API`, version: '1.0.0', description: 'Машины зар унших, нэмэх, өөрчлөлтийг мэдэх нээлттэй API.' },
    servers: [{ url: absoluteUrl('/api/v1') }],
    paths,
    components: {
      schemas: {
        Listing: toJson(publicListing, 'output'), OwnListing: toJson(ownListingOut, 'output'), ListingPage: toJson(listOut, 'output'),
        ListingInput: inputJson(createBody), ListingPatch: inputJson(patchBody), Publish: inputJson(publishBody),
        PhotoUrl: inputJson(photoBody), Photo: toJson(photoOut, 'output'), Cars: toJson(carsOut, 'output'), Price: toJson(priceOut, 'output'),
        WebhookInput: inputJson(webhookBody), Webhook: toJson(webhookOut, 'output'), WebhookCreated: toJson(webhookNewOut, 'output'),
        Error: toJson(errorOut, 'output'),
      },
      securitySchemes: { key: { type: 'http', scheme: 'bearer', description: `${absoluteUrl('/hugjuulegch')} хуудаснаас авсан yl_live_ түлхүүр` } },
    },
  });
}
