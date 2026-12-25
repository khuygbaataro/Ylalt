# Багийн гэрээ (бүх агент эхлээд үүнийг уншина)

## Хамт ажиллах дүрэм
1. Өөрийн даалгаварт бичсэн файлаас өөрийг **өөрчлөхгүй**. Бусад агент зэрэг ажиллаж байгаа тул `tsc` тэдний файлд алдаа заавал бүү зас, өөрийнхөө файлын алдааг л зас. Өөр файл өөрчлөх хэрэгтэй бол хариундаа яг ямар мөр хэрэгтэйг бич: PM хийнэ.
2. Сангийн бүтэц (`src/db/schema.ts`), `package.json`, `CLAUDE.md`, `next.config.ts`-д гар хүрэхгүй. Сан нэмэгдсэн нь: `listings_api_external_idx`.
3. Сайт http://localhost:3000 дээр **аль хэдийн ажиллаж байна**. Унтраахгүй, дахин асаахгүй, `.data/db`-г нээхгүй. Файл хадгалмагц өөрөө шинэчлэгдэнэ.
4. Түлхүүр, нууц үг бичихгүй, `.env*` уншихгүй. Facebook, QPay, Anthropic руу жинхэнэ хүсэлт явуулахгүй. Интернэтээс юу ч татаж суулгахгүй. Commit хийхгүй.
5. Хурдан командууд (бүгд `< /dev/null`-тэй, `npx tsx -e` хэрэглэхгүй):
   - Тест: `timeout 100 node node_modules/vitest/vitest.mjs run tests/server/нэр.test.ts < /dev/null`
   - Төрөл: `timeout 60 node node_modules/typescript/bin/tsc --noEmit -p . < /dev/null`
   - Хуудас үзэх: `node scripts/shot.mjs зам --as user --width 375 --out .data/tmp/нэр.png` (замыг эхний `/`-гүй бичнэ) → JSON-д алдаа, хэвтээ гүйлт гарна, зургийг `Read`-ээр үзнэ. 1280-аар бас үз.
   - Claude-ийн Browser цонхыг хэрэглэхгүй: зөвхөн PM, хэрэглэгчийнх.
6. Next.js 16: `params`, `searchParams`, `cookies()`, `headers()` нь Promise. Эргэлзвэл `node_modules/next/dist/docs/`-оос унш.
7. Одоо байгаа зүйлийг ашигла: `src/components/ui/*`, `src/server/{http,limits,session,events,settings,env}.ts`, `src/domain/format.ts`, тестийн `tests/server/helpers.ts`. Жишээ хуудас: `src/app/minii/`, `src/components/my/actions.tsx`. Код товч, тайлбар монголоор, зөвхөн яагаад гэдгийг.
8. Дэлгэцийн бичвэр `mongol-ug` skill-ийн дүрмээр: «Та», богино, англи үггүй, бүгдийг томоор бичихгүй, «→», «·» тэмдэг хэрэглэхгүй. Дизайн: градиентгүй, сүүдэртэй ижил картын эгнээгүй, `globals.css`-ийн өнгө л.
9. Дууссаны дараа PM-д 15 мөрөөс хэтрэхгүй: юу хийсэн, аль файл, ямар тест (тоо), юу үлдсэн, юуг эргэлзэж байгаа.

## Хоорондын функцүүд (нэр, төрөл яг ийм байна)

```ts
// src/server/orders/index.ts   (facebook-vip бичнэ; admin, хуудсууд дуудна)
export const payMethods: () => PayMethod[];                       // холбогдсон аргууд, эхнийх нь анхдагч
export async function createOrder(actor: User, listingId: number, planId: string, method: PayMethod): Promise<Order>;
export async function orderFor(actor: User, id: number): Promise<Order>;            // өөрийн эсвэл админ, үгүй бол 404
export async function markPaid(orderId: number, paymentId: string | null, by: string | null): Promise<boolean>; // яг нэг удаа true
export async function confirmBank(admin: User, orderId: number, reference: string): Promise<void>;
export async function cancelOrder(actor: User, orderId: number): Promise<void>;
export async function grantVip(admin: User, listingId: number, days: number, adBudget: number): Promise<void>;
export async function refundOrder(admin: User, orderId: number, note: string): Promise<void>;  // гараар буцаасныг тэмдэглэнэ, VIP, boost зогсооно

// src/server/boost/index.ts    (facebook-vip бичнэ)
export type BoostMode = 'off' | 'dry_run' | 'live';
export const boostMode: () => BoostMode;                          // live нь түлхүүр, https хаягтай үед л
export async function syncBoosts(): Promise<{ started: number; checked: number }>;
export async function stopBoost(id: number, why: string, by: string | null): Promise<void>;
export async function retryBoost(admin: User, id: number): Promise<void>;           // failed, dry_run, paused → queued
export async function monthSpend(): Promise<{ planned: number; spent: number; cap: number }>;

// src/server/listings/service.ts   (БЭЛЭН)
extendVip(tx, listingId, days): Promise<Listing | null>           // null = зар идэвхгүй
createListing(owner, input, 'api', externalId)                    // ижил externalId → байгаа зарыг буцаана
moderate(actor, id, { approve: true } | { approve: false, reason })
setListingState(actor, id, 'sold' | 'archive' | 'renew')

// src/server/api/keys.ts       (backend бичнэ; admin дуудна)
export async function createKey(userId: string, name: string, scopes: ApiScope[]): Promise<{ id: number; key: string }>;
export async function revokeKey(actor: User, id: number): Promise<void>;
export async function listKeys(userId?: string): Promise<{ id: number; userId: string; name: string; prefix: string; scopes: ApiScope[]; calls: number; lastUsedAt: Date | null; revokedAt: Date | null }[]>;
```
