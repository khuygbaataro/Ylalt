import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, customType, date, index, integer, jsonb, pgTable as openTable, primaryKey, text, timestamp, uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  BODIES, COLORS, DRIVES, FUELS, GEARBOXES, PLATE_REGIONS, PLATE_STATUSES, REPORT_REASONS, STEERINGS, valuesOf, type Feature,
  type Leasing,
} from '@/domain/options';
import type { Rating, Valuation } from '@/domain/valuation';

/**
 * Өгөгдлийн сан. Локал дээр PGlite, сервер дээр Postgres — ялгаагүй ажиллана.
 * Өөрчилсний дараа: npm run db:generate
 */

/**
 * Supabase хүснэгт бүрт интернэтээс унших, бичих хаяг (Data API) дагалдуулдаг. Мөрийн хамгаалалт (RLS) дүрэмгүй асаалттай бол
 * тэр хаягаар юу ч харагдахгүй. Манай сервер хүснэгтийн эзэн тул түүнд үйлчлэхгүй. Шинэ хүснэгтийг ч үүгээр үүсгэнэ.
 */
const pgTable = ((...args: Parameters<typeof openTable>) => openTable(...args).enableRLS()) as typeof openTable;

const id = () => bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();
const at = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => at('created_at').notNull().defaultNow();
const updatedAt = () => at('updated_at').notNull().defaultNow().$onUpdate(() => new Date());
const money = (name: string) => bigint(name, { mode: 'number' });
const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({ dataType: () => 'bytea', fromDriver: (v) => Buffer.from(v) });
const list = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);

// ---------------------------------------------------------------------------
// Хэрэглэгч (Better Auth-ын хүснэгтүүд)
// ---------------------------------------------------------------------------

export const ROLES = ['user', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: text('role', { enum: ROLES }).notNull().default('user'),
  phone: text('phone'),
  /** SMS-ээр баталгаажуулсан цаг. Одоогоор админ гараар тавина. */
  phoneVerifiedAt: at('phone_verified_at'),
  dealerId: bigint('dealer_id', { mode: 'number' }).references(() => dealers.id, { onDelete: 'set null' }),
  banned: boolean('banned').notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('user_dealer_idx').on(t.dealerId), index('user_phone_idx').on(t.phone)]);

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  expiresAt: at('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('session_user_idx').on(t.userId)]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: at('access_token_expires_at'),
  refreshTokenExpiresAt: at('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('account_user_idx').on(t.userId)]);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: at('expires_at').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('verification_identifier_idx').on(t.identifier)]);

export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/** Өөрсдийн хязгаар: AI чат, гомдол, утас харах, API. */
export const usageLimits = pgTable('usage_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(1),
  resetAt: at('reset_at').notNull(),
}, (t) => [index('usage_limits_reset_idx').on(t.resetAt)]);

// ---------------------------------------------------------------------------
// Авто худалдаа
// ---------------------------------------------------------------------------

export type DealerLoan = {
  /** Урьдчилгаа энэ хувиас дээш бол сарын хүү нь энэ. Их урьдчилгаанаас нь эхэлж жагсаана. */
  bands: { minDown: number; rate: number }[];
  minDown: number;
  months: number[];
};

export const dealers = pgTable('dealers', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  about: text('about').notNull().default(''),
  logo: text('logo'),
  cover: text('cover'),
  phones: list('phones').$type<string[]>(),
  hours: text('hours').notNull().default(''),
  address: text('address').notNull().default(''),
  aimag: text('aimag').notNull().default('ub'),
  district: text('district'),
  mapUrl: text('map_url'),
  website: text('website'),
  facebook: text('facebook'),
  loan: jsonb('loan').$type<DealerLoan>(),
  verified: boolean('verified').notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Зар
// ---------------------------------------------------------------------------

/**
 * draft    — дуусаагүй ноорог (сайт, Messenger, API-аас)
 * pending  — шалгуулахаар хүлээж байна
 * active   — нийтэд харагдана
 * sold     — зарагдсан (үнийн харьцуулалтад үлдэнэ)
 * expired  — хугацаа дууссан, эзэн нь сунгаж болно
 * rejected — зөвшөөрөөгүй, шалтгааныг нь эзэн харна
 * archived — эзэн нь буулгасан
 */
export const LISTING_STATUSES = ['draft', 'pending', 'active', 'sold', 'expired', 'rejected', 'archived'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export const LISTING_SOURCES = ['web', 'messenger', 'import', 'api'] as const;
export type ListingSource = (typeof LISTING_SOURCES)[number];

export type Photo = {
  /** Локал түлхүүр ("2026/12/ab12") эсвэл бүтэн https хаяг. */
  src: string;
  w?: number;
  h?: number;
};

export const listings = pgTable('listings', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity({ startWith: 10001 }),
  status: text('status', { enum: LISTING_STATUSES }).notNull().default('draft'),
  source: text('source', { enum: LISTING_SOURCES }).notNull().default('web'),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  dealerId: bigint('dealer_id', { mode: 'number' }).references(() => dealers.id, { onDelete: 'set null' }),
  importSourceId: bigint('import_source_id', { mode: 'number' }).references(() => importSources.id, { onDelete: 'set null' }),
  /** Эх сайт, гуравдагч системийн өөрийн дугаар. */
  externalId: text('external_id'),
  externalUrl: text('external_url'),
  /** Дилерийн дотоод дугаар: "3721". Утсаар ярихад хэрэгтэй. */
  refCode: text('ref_code'),

  make: text('make').notNull(),
  makeName: text('make_name').notNull(),
  model: text('model').notNull(),
  modelName: text('model_name').notNull(),
  series: text('series'),
  /** URL-д ордог хэлбэр: "DN8" → "dn8". */
  seriesKey: text('series_key'),
  trim: text('trim'),

  year: integer('year').notNull(),
  importYear: integer('import_year'),
  /** 0 бол "Үнэ тохирно". */
  price: money('price').notNull().default(0),
  oldPrice: money('old_price'),
  negotiable: boolean('negotiable').notNull().default(false),
  /** Өөр машин, хөрөнгөөр солихыг зөвшөөрнө. */
  barter: boolean('barter').notNull().default(false),
  mileage: integer('mileage'),
  fuel: text('fuel', { enum: valuesOf(FUELS) }),
  gearbox: text('gearbox', { enum: valuesOf(GEARBOXES) }),
  drive: text('drive', { enum: valuesOf(DRIVES) }),
  steering: text('steering', { enum: valuesOf(STEERINGS) }),
  body: text('body', { enum: valuesOf(BODIES) }),
  color: text('color', { enum: valuesOf(COLORS) }),
  interior: text('interior', { enum: valuesOf(COLORS) }),
  engineCc: integer('engine_cc'),
  seats: integer('seats'),
  plate: text('plate', { enum: valuesOf(PLATE_STATUSES) }),
  /** Зөвхөн дугаартай нь зарах машинд. */
  plateRegion: text('plate_region', { enum: valuesOf(PLATE_REGIONS) }),
  leasing: list('leasing').$type<Leasing[]>(),
  downPercent: integer('down_percent'),
  features: list('features').$type<Feature[]>(),
  description: text('description').notNull().default(''),
  video: text('video'),
  photos: jsonb('photos').$type<Photo[]>().notNull().default([]),

  aimag: text('aimag').notNull().default('ub'),
  district: text('district'),
  contactName: text('contact_name').notNull().default(''),
  phone: text('phone'),

  /** Энэ хугацаа хүртэл VIP. Өнгөрсөн бол энгийн зар. */
  vipUntil: at('vip_until'),
  views: integer('views').notNull().default(0),
  contacts: integer('contacts').notNull().default(0),
  favorites: integer('favorites').notNull().default(0),

  /** Ижил машинуудтай харьцуулсан үнэ (src/domain/valuation.ts). Цаг тутам шинэчилнэ. */
  market: jsonb('market').$type<Valuation>(),
  rating: text('rating').$type<Rating>(),
  diffPercent: integer('diff_percent'),

  /** Автомат шалгалт яагаад зогсоосон: "cheap", "duplicate"… */
  flags: list('flags').$type<string[]>(),
  rejectReason: text('reject_reason'),
  searchText: text('search_text').notNull().default(''),

  publishedAt: at('published_at'),
  expiresAt: at('expires_at'),
  soldAt: at('sold_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('listings_active_new_idx').on(t.publishedAt.desc(), t.id.desc()).where(sql`status = 'active'`),
  index('listings_active_price_idx').on(t.price).where(sql`status = 'active'`),
  index('listings_active_vip_idx').on(t.vipUntil).where(sql`status = 'active' and vip_until is not null`),
  index('listings_car_idx').on(t.make, t.model, t.seriesKey, t.year),
  index('listings_user_idx').on(t.userId, t.status),
  index('listings_dealer_idx').on(t.dealerId, t.status),
  index('listings_status_idx').on(t.status, t.updatedAt),
  index('listings_phone_idx').on(t.phone),
  uniqueIndex('listings_external_idx').on(t.importSourceId, t.externalId),
  // Нээлттэй API: нэг системийн нэг машин хоёр зар болохгүй.
  uniqueIndex('listings_api_external_idx').on(t.userId, t.externalId).where(sql`source = 'api' and external_id is not null`),
  check('listings_price_check', sql`${t.price} >= 0`),
  check('listings_year_check', sql`${t.year} between 1950 and 2100`),
]);

export const priceHistory = pgTable('price_history', {
  id: id(),
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => listings.id, { onDelete: 'cascade' }),
  price: money('price').notNull(),
  at: at('at').notNull().defaultNow(),
}, (t) => [index('price_history_listing_idx').on(t.listingId, t.at)]);

/** Байршуулсан зураг. Зард ороогүй хуучин файлыг цэвэрлэх, давхардсан зураг олоход хэрэгтэй. */
export const uploads = pgTable('uploads', {
  id: id(),
  key: text('key').notNull().unique(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  listingId: bigint('listing_id', { mode: 'number' }).references(() => listings.id, { onDelete: 'set null' }),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  bytes: integer('bytes').notNull(),
  /** Зургийн "хурууны хээ" (dHash, 16 тэмдэгт). */
  hash: text('hash'),
  /** Өөр системээс (API, feed, Messenger) татсан бол эх хаяг нь: дахин татахгүйн тулд. */
  sourceUrl: text('source_url'),
  createdAt: createdAt(),
}, (t) => [
  index('uploads_source_idx').on(t.sourceUrl).where(sql`source_url is not null`),
  index('uploads_user_idx').on(t.userId),
  index('uploads_listing_idx').on(t.listingId),
  index('uploads_hash_idx').on(t.hash),
]);

/** Vercel дээр диск байхгүй тул файлын сан (Supabase, Cloudinary) холбоогүй, ажиллахгүй үед зургийг энд хадгална. Бусад газар хоосон. */
export const photoFiles = pgTable('photo_files', {
  key: text('key').notNull(),
  width: integer('width').notNull(),
  data: bytea('data').notNull(),
}, (t) => [primaryKey({ columns: [t.key, t.width] })]);

export const favorites = pgTable('favorites', {
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => listings.id, { onDelete: 'cascade' }),
  /** Хадгалах үеийн үнэ: буурвал мэдэгдэнэ. */
  price: money('price').notNull().default(0),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.listingId] }), index('favorites_listing_idx').on(t.listingId)]);

export const savedSearches = pgTable('saved_searches', {
  id: id(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  /** Шүүлтүүрийн URL мөр: "car=toyota.prius.41&price_max=30000000" */
  query: text('query').notNull(),
  notify: boolean('notify').notNull().default(true),
  checkedAt: at('checked_at').notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('saved_searches_user_idx').on(t.userId, t.query)]);

export const notifications = pgTable('notifications', {
  id: id(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  href: text('href'),
  readAt: at('read_at'),
  createdAt: createdAt(),
}, (t) => [index('notifications_user_idx').on(t.userId, t.createdAt.desc())]);

export const reports = pgTable('reports', {
  id: id(),
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => listings.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  reason: text('reason', { enum: valuesOf(REPORT_REASONS) }).notNull(),
  note: text('note').notNull().default(''),
  resolvedAt: at('resolved_at'),
  createdAt: createdAt(),
}, (t) => [
  index('reports_listing_idx').on(t.listingId),
  index('reports_user_idx').on(t.userId),
  index('reports_open_idx').on(t.createdAt).where(sql`resolved_at is null`),
]);

/** Хүн хаанаас орж ирснийг өдрөөр нь тоолно: зарагч "Facebook-ээс 120 хүн" гэж харна. */
export const TRAFFIC_SOURCES = ['direct', 'facebook', 'messenger', 'google', 'ai', 'other'] as const;
export type TrafficSource = (typeof TRAFFIC_SOURCES)[number];

export const listingStats = pgTable('listing_stats', {
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => listings.id, { onDelete: 'cascade' }),
  day: date('day', { mode: 'string' }).notNull(),
  source: text('source', { enum: TRAFFIC_SOURCES }).notNull(),
  views: integer('views').notNull().default(0),
  contacts: integer('contacts').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.listingId, t.day, t.source] })]);

// ---------------------------------------------------------------------------
// VIP, төлбөр, Facebook boost
// ---------------------------------------------------------------------------

export const PAY_METHODS = ['qpay', 'bank', 'test'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
export const ORDER_STATUSES = ['pending', 'paid', 'cancelled', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type PayLink = { name: string; description?: string; logo?: string; link: string };

export const orders = pgTable('orders', {
  id: id(),
  /** Гүйлгээний утга: "YL7F3K2M". Банкны шилжүүлэг, QPay хоёуланд. */
  code: text('code').notNull().unique(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  listingId: bigint('listing_id', { mode: 'number' }).references(() => listings.id, { onDelete: 'set null' }),
  plan: text('plan').notNull(),
  days: integer('days').notNull(),
  amount: money('amount').notNull(),
  /** Үүнээс Facebook-т зарцуулах дүн. */
  adBudget: money('ad_budget').notNull().default(0),
  method: text('method', { enum: PAY_METHODS }).notNull(),
  status: text('status', { enum: ORDER_STATUSES }).notNull().default('pending'),
  invoiceId: text('invoice_id'),
  paymentId: text('payment_id'),
  qrText: text('qr_text'),
  qrImage: text('qr_image'),
  payLinks: jsonb('pay_links').$type<PayLink[]>().notNull().default([]),
  paidAt: at('paid_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('orders_user_idx').on(t.userId, t.createdAt.desc()),
  index('orders_listing_idx').on(t.listingId),
  index('orders_status_idx').on(t.status, t.createdAt),
  uniqueIndex('orders_invoice_idx').on(t.invoiceId),
]);

/**
 * queued    — хийх ээлжээ хүлээж байна
 * dry_run   — Facebook холбоогүй: илгээх байсан хүсэлтүүдийг бүртгэсэн
 * active    — Facebook дээр явж байна
 * paused    — түр зогссон (машин зарагдсан, админ зогсоосон)
 * completed — хугацаа дууссан
 * failed    — алдаа гарсан, error талбарт бий
 */
export const BOOST_STATUSES = ['queued', 'dry_run', 'active', 'paused', 'completed', 'failed'] as const;
export type BoostStatus = (typeof BOOST_STATUSES)[number];

/** Facebook руу илгээсэн (эсвэл илгээх байсан) хүсэлт бүр. Нууц түлхүүр хадгалахгүй. */
export type BoostCall = { step: string; method: string; path: string; body: unknown; response?: unknown };

export const boosts = pgTable('boosts', {
  id: id(),
  orderId: bigint('order_id', { mode: 'number' }).unique().references(() => orders.id, { onDelete: 'set null' }),
  listingId: bigint('listing_id', { mode: 'number' }).notNull().references(() => listings.id, { onDelete: 'cascade' }),
  status: text('status', { enum: BOOST_STATUSES }).notNull().default('queued'),
  budget: money('budget').notNull(),
  days: integer('days').notNull(),
  landingUrl: text('landing_url').notNull(),
  pagePostId: text('page_post_id'),
  campaignId: text('campaign_id'),
  adSetId: text('ad_set_id'),
  creativeId: text('creative_id'),
  adId: text('ad_id'),
  calls: jsonb('calls').$type<BoostCall[]>().notNull().default([]),
  error: text('error'),
  attempts: integer('attempts').notNull().default(0),
  spend: money('spend').notNull().default(0),
  impressions: integer('impressions').notNull().default(0),
  reach: integer('reach').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  startsAt: at('starts_at'),
  endsAt: at('ends_at'),
  syncedAt: at('synced_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('boosts_listing_idx').on(t.listingId), index('boosts_status_idx').on(t.status, t.updatedAt)]);

// ---------------------------------------------------------------------------
// Нээлттэй API, webhook
// ---------------------------------------------------------------------------

export const API_SCOPES = ['read', 'write'] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export const apiKeys = pgTable('api_keys', {
  id: id(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  /** Дэлгэцэнд таних эхний хэсэг: "yl_live_a1b2". */
  prefix: text('prefix').notNull(),
  /** Түлхүүрийг хадгалахгүй, зөвхөн SHA-256. */
  hash: text('hash').notNull().unique(),
  scopes: list('scopes').$type<ApiScope[]>(),
  perMinute: integer('per_minute').notNull().default(60),
  calls: integer('calls').notNull().default(0),
  lastUsedAt: at('last_used_at'),
  revokedAt: at('revoked_at'),
  createdAt: createdAt(),
}, (t) => [index('api_keys_user_idx').on(t.userId)]);

export const WEBHOOK_EVENTS = ['listing.created', 'listing.updated', 'listing.sold', 'listing.removed'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const webhooks = pgTable('webhooks', {
  id: id(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  url: text('url').notNull(),
  events: list('events').$type<WebhookEvent[]>(),
  secret: text('secret').notNull(),
  active: boolean('active').notNull().default(true),
  failures: integer('failures').notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index('webhooks_user_idx').on(t.userId)]);

export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: id(),
  webhookId: bigint('webhook_id', { mode: 'number' }).notNull().references(() => webhooks.id, { onDelete: 'cascade' }),
  event: text('event').$type<WebhookEvent>().notNull(),
  payload: jsonb('payload').notNull(),
  status: text('status', { enum: ['pending', 'ok', 'failed'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  responseCode: integer('response_code'),
  nextAt: at('next_at').notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index('webhook_deliveries_hook_idx').on(t.webhookId, t.createdAt.desc()),
  index('webhook_deliveries_due_idx').on(t.nextAt).where(sql`status = 'pending'`),
]);

// ---------------------------------------------------------------------------
// Импорт
// ---------------------------------------------------------------------------

export const IMPORT_KINDS = ['victorycar', 'feed'] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

export const importSources = pgTable('import_sources', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  kind: text('kind', { enum: IMPORT_KINDS }).notNull(),
  url: text('url').notNull(),
  dealerId: bigint('dealer_id', { mode: 'number' }).references(() => dealers.id, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull().default(true),
  /** Усан тэмдэггүй эх зургийг авах эсэх. Зөвхөн эзэн нь зөвшөөрсөн эх сурвалжид. */
  cleanPhotos: boolean('clean_photos').notNull().default(false),
  everyMinutes: integer('every_minutes').notNull().default(15),
  lastRunAt: at('last_run_at'),
  createdAt: createdAt(),
}, (t) => [index('import_sources_dealer_idx').on(t.dealerId)]);

export type ImportNote = { externalId: string; name: string; note: string };

export const importRuns = pgTable('import_runs', {
  id: id(),
  sourceId: bigint('source_id', { mode: 'number' }).notNull().references(() => importSources.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['running', 'ok', 'failed'] }).notNull().default('running'),
  seen: integer('seen').notNull().default(0),
  created: integer('created').notNull().default(0),
  updated: integer('updated').notNull().default(0),
  sold: integer('sold').notNull().default(0),
  removed: integer('removed').notNull().default(0),
  skipped: integer('skipped').notNull().default(0),
  notes: jsonb('notes').$type<ImportNote[]>().notNull().default([]),
  error: text('error'),
  startedAt: at('started_at').notNull().defaultNow(),
  finishedAt: at('finished_at'),
}, (t) => [index('import_runs_source_idx').on(t.sourceId, t.startedAt.desc())]);

// ---------------------------------------------------------------------------
// Messenger бот, AI зөвлөх
// ---------------------------------------------------------------------------

export const messengerThreads = pgTable('messenger_threads', {
  /** Facebook-ийн хүн бүрт өгдөг дугаар (PSID). Локал туршилтад "local:…" */
  psid: text('psid').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  /** Одоо бөглөж байгаа ноорог зар. */
  listingId: bigint('listing_id', { mode: 'number' }).references(() => listings.id, { onDelete: 'set null' }),
  /** Ботын санах ой: ямар алхам дээр яваа, юу асуусан. */
  state: jsonb('state').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('messenger_threads_user_idx').on(t.userId), index('messenger_threads_listing_idx').on(t.listingId)]);

export const messengerMessages = pgTable('messenger_messages', {
  id: id(),
  psid: text('psid').notNull().references(() => messengerThreads.psid, { onDelete: 'cascade' }),
  /** Facebook нэг мессежийг хоёр илгээх нь бий: давхардлыг үүгээр таслана. */
  mid: text('mid').unique(),
  fromUser: boolean('from_user').notNull(),
  body: jsonb('body').$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
}, (t) => [index('messenger_messages_thread_idx').on(t.psid, t.id)]);

export const aiThreads = pgTable('ai_threads', {
  /** Таахын аргагүй санамсаргүй дугаар: хүн нэвтрээгүй ч өөрийнхөө яриаг үргэлжлүүлнэ. */
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  listingId: bigint('listing_id', { mode: 'number' }).references(() => listings.id, { onDelete: 'set null' }),
  /** Claude-тай хийсэн бүрэн яриа. Зөвхөн төгсгөлд нь нэмнэ, засахгүй. */
  messages: jsonb('messages').$type<unknown[]>().notNull().default([]),
  /** Дэлгэцэнд харуулах хэлбэр. */
  view: jsonb('view').$type<unknown[]>().notNull().default([]),
  turns: integer('turns').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('ai_threads_user_idx').on(t.userId, t.updatedAt.desc()),
  index('ai_threads_listing_idx').on(t.listingId),
]);

// ---------------------------------------------------------------------------
// Бусад
// ---------------------------------------------------------------------------

/** Утас, нэр, байршлаа нийтлэхийг зөвшөөрсөн бүртгэл (Хувийн мэдээлэл хамгаалах хууль). */
export const consents = pgTable('consents', {
  id: id(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  psid: text('psid'),
  listingId: bigint('listing_id', { mode: 'number' }).references(() => listings.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(),
  version: text('version').notNull(),
  createdAt: createdAt(),
}, (t) => [index('consents_user_idx').on(t.userId), index('consents_listing_idx').on(t.listingId)]);

/** Админы үйлдэл, зар буулгасан шалтгаан, төлбөрийн өөрчлөлт. */
export const auditLog = pgTable('audit_log', {
  id: id(),
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  target: text('target').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index('audit_log_target_idx').on(t.target, t.createdAt.desc()), index('audit_log_actor_idx').on(t.actorId)]);

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: updatedAt(),
});

export type User = typeof user.$inferSelect;
export type Dealer = typeof dealers.$inferSelect;
export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
export type Order = typeof orders.$inferSelect;
export type Boost = typeof boosts.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type Webhook = typeof webhooks.$inferSelect;
export type ImportSource = typeof importSources.$inferSelect;
export type ImportRun = typeof importRuns.$inferSelect;
export type MessengerThread = typeof messengerThreads.$inferSelect;
export type AiThread = typeof aiThreads.$inferSelect;
