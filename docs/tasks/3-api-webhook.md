# Даалгавар 3: Нээлттэй API, webhook, feed (агент: backend)

**Зөвхөн эдгээр файл:** `src/server/api/**`, `src/server/webhooks.ts`, `src/app/api/{v1,mcp,cron}/**`, `src/app/hugjuulegch/**`, `src/components/api/**`, `tests/server/{api,webhooks}.test.ts`.

- Түлхүүр: `yl_live_…` нэг л удаа харуулна, санд SHA-256. `Authorization: Bearer`. Эрх `read`, `write`. Минутын хязгаар `perMinute`, хариунд `X-RateLimit-*`, 429 + `Retry-After`. Түлхүүргүй уншилт: IP-гээр минутад 20.
- `GET /api/v1/listings` (сайтын URL-тай ижил шүүлтүүр, `per_page` ≤50), `GET /listings/:id`, `POST /listings`, `PATCH /listings/:id`, `POST /listings/:id/{publish,sold,archive,renew}`, `POST /photos` (файл эсвэл `{url}`), `GET /cars` (марк, загвар, цувралын толь), `GET /price?brand=&model=&year=&km=`, `GET/POST/DELETE /webhooks`, `GET /openapi.json`. CORS: уншилт `*`.
- Нийтэд очих зарын хэлбэр `toPublic(card, listing)`: утас, имэйл, эзний дугаар ХЭЗЭЭ Ч байхгүй, `url` нь манай хуудас.
- Алдаа: `{error: {code, message, fields}}`. Idempotency: `external_id` (түлхүүрийн эзэн тус бүрт давтагдашгүй; schema өөрчлөх бол PM-д хэл).
- Webhook: `deliverWebhooks()` хугацаа болсон мөрийг `SKIP LOCKED`-оор аваад `safeFetch`-ээр илгээнэ. Бие нь илгээх үеийн нийтийн хэлбэр. `X-Ylalt-Signature: t=…,v1=hmac_sha256(secret, t + '.' + body)`. Дахин оролдох: 1, 5, 30 минут, 3, 12 цаг; дараа нь failed; 50 удаа дараалан алдвал идэвхгүй болгоно.
- Facebook автомашины каталог `GET /api/v1/feeds/facebook.csv` (`?dealer=`), дилерийн JSON feed оруулах заавар (импорт `src/server/import/feed.ts` бэлэн).
- MCP: `POST /api/mcp` (Streamable HTTP, төлөвгүй, JSON-RPC: `initialize`, `tools/list`, `tools/call`; `search_cars`, `get_car`, `price_guide`): дурын AI туслах манай машинаас хайна. Зөвхөн уншилт, IP хязгаартай.
- `/api/cron`: `CRON_SECRET` таарвал `runJobs()`.
- `/hugjuulegch`: монгол заавар + жишээ (curl, JS, PHP), нэвтэрсэн хүнд түлхүүр, webhook үүсгэх, устгах хэсэг. OpenAPI-гаас талбаруудыг гаргана.
- Тест: эрхгүй, цуцалсан түлхүүр, өөр хүний зар засах, утас гадагш гарахгүй, хязгаар, webhook гарын үсэг, дахин оролдлого, дотоод хаяг руу илгээхгүй, MCP.
