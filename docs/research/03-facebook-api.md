# Facebook (Meta) API судалгаа: VIP зарын boost ба Messenger-ээр зар нэмэх

- **Судалсан огноо:** 2026-12-23, нэмэлт шалгалт 2026-12-24
- **Одоогийн хувилбар:** Graph API **v27.0**, Marketing API **v27.0**. Хоёулаа 2026-11-04-нд гарсан.
- **Хамрах хүрээ:** Зөвхөн судалгаа. Facebook API дуудаагүй, пост тавиагүй, бүртгэл үүсгээгүй. Доорх JSON-уудыг баримтаас бүрдүүлсэн, бодит данс дээр туршаагүй.

| Тэмдэг | Утга |
|---|---|
| **[Баримт]** | Meta эсвэл Google-ийн албан ёсны баримтад бичсэн зүйл |
| **[Гуравдагч]** | Мэдээ, блог, бусад компанийн заавар. Албан ёсны биш |
| **[Дүгнэлт]** | Баримтаас гаргасан дүгнэлт, эсвэл бидэнд зориулсан санал |
| **[Баталгаажаагүй]** | Баримтууд хоорондоо зөрсөн, эсвэл шалгах боломжгүй байсан |

Энэ баримтад "машины зар" гэж манай сайтын зарыг, "төлбөртэй зар" гэж Facebook дээр мөнгө төлж явуулах сурталчилгааг хэлнэ.

---

## 0. Товч дүгнэлт

1. **VIP бол хоёр тусдаа үйлдэл.** Page дээр олон зурагтай энгийн пост тавина. Дараа нь машины хуудас руу хөтөлсөн төлбөртэй зарыг тусад нь үүсгэнэ (`object_story_spec.link_data`). Сайт руу хүн оруулахад энэ нь байгаа постыг boost хийхээс зөв арга.
2. **Page-ийн энгийн постод сайтын линк бүү тавь.** Төлбөргүй Page сард 8 л линктэй пост тавих эрхтэй болсон. Төлбөртэй зарын линкэд энэ хязгаар үйлчлэхгүй.
3. **Зарын данс төгрөгөөр байж болохгүй.** Meta-ийн валютын жагсаалтад MNT алга. USD данс нээж, төсвийг центээр илгээнэ (`1500` = $15.00).
4. **Хамгийн бага төсөв** click авах зорилготой зард өдөрт $2.50 орчим.
5. **Campaign үүсгэхдээ** `is_adset_budget_sharing_enabled` ба `special_ad_categories` хоёрыг заавал илгээнэ.
6. **Бүх объектыг `PAUSED` үүсгэнэ.** Meta шалгаж дууссаны дараа идэвхжүүлж, худалдан авсан хоногийг тэр үеэс тоолно.
7. **Messenger-ийг олон нийтэд нээхэд** Business Verification ба App Review хэрэгтэй гэж төлөвлө. Meta-ийн баримтууд энэ дээр хоорондоо зөрсөн. Үүнээс өмнө app-ийг **Publish** хийнэ, эс тэгвэл webhook ирэхгүй байж болно (4.3).
8. **Google-ээр нэвтрэх нь Messenger доторх хөтөч дээр ажиллахгүй байх магадлал өндөр.** "Chrome эсвэл Safari-д нээх" зам, имэйлийн кодоор нэвтрэх нөөц арга хэрэгтэй.
9. **Хамгийн том дүрмийн эрсдэл:** Meta нэг зарын дансанд олон сурталчлагчийг холихыг хориглодог (Developer Policy 10.5). Манай худалдагчид "сурталчлагч" мөн эсэх нь тодорхойгүй. Бодит мөнгөөр эхлэхээс өмнө Meta-аас лавлах хэрэгтэй.
10. **2027-02-03-аас** худалдагч асуувал бодит зардал ба манай шимтгэлийг задалж харуулах үүрэгтэй болно (Developer Policy 10.6).
11. **Импортолсон бүх машиныг Page дээр автоматаар бүү тавь.** Зөвхөн VIP машиныг тавь. Хэт олон пост тавихыг Facebook спам гэж үздэг.
12. **Эзэмшигчийн өөрөө хийх алхмууд** 9-р хэсэгт бий.

---

## 1. Хувилбар ба сүүлийн өөрчлөлтүүд (A)

### 1.1 Хувилбарын хугацаа [Баримт]

| Хувилбар | Гарсан | Graph API дуусах | Marketing API дуусах |
|---|---|---|---|
| **v27.0** | 2026-11-04 | зарлаагүй | зарлаагүй |
| v26.0 | 2026-07-29 | зарлаагүй | зарлаагүй |
| v25.0 | 2026-02-18 | 2028-07-29 | 2027-02-23 |
| v24.0 | 2025-10-08 | 2028-02-18 | дууссан: 2026-11-10 (өөр хуудсанд 2026-10-06) |
| v23.0 | 2025-05-29 | 2027-10-08 | дууссан: 2026-06-09 |
| v22.0 | — | 2027-05-20 | — |
| v21.0 | — | 2027-01-21 | — |

- Marketing API ойролцоогоор 4 сар тутам шинэ хувилбар гаргадаг. Хуучин хувилбарыг дор хаяж 90 хоног дэмждэг. [Баримт]
- Marketing API-г хувилбаргүй дуудвал алдаа өгнө. [Баримт]
- Хувилбарыг нэг тохиргоонд хадгалж, 3 сар тутам шалга. [Дүгнэлт]

### 1.2 Бидэнд нөлөөлөх өөрчлөлтүүд

| Огноо | Өөрчлөлт | Бидэнд юу гэсэн үг вэ |
|---|---|---|
| 2025-01 | `CREDIT` ангилал `FINANCIAL_PRODUCTS_SERVICES` болсон [Баримт] | Хуучин нэрийг бүү ашигла |
| 2025-05-29, v23.0 | Advantage+ audience анхдагчаар асаалттай [Баримт] | Нас, хүйс, сонирхол өгвөл `advantage_audience`-г 1 эсвэл 0 гэж заавал илгээнэ |
| 2025-10-08, v24.0 | Төсөв ad set дээр байвал `is_adset_budget_sharing_enabled` заавал [Баримт] | Campaign үүсгэхдээ `false` гэж илгээнэ |
| 2025-10-08, v24.0 | Өдрийн төсөв нэг өдөрт 75% хүртэл хэтэрч болно [Баримт]. Төсвийн заавар хуудсанд хуучин 25% гэсэн тоо үлдсэн | Өдрийн биш, нийт төсөв (`lifetime_budget`) ашигла |
| 2026-02-18, v25.0 | Page ба постын олон insights metric хаагдсан, жишээ нь `post_impressions_unique` [Баримт] | Тайланг төлбөртэй зарын Insights-ээс ав |
| 2026-03-31 | Webhook-ийн mTLS гэрчилгээг Meta CA гаргадаг болсон [Баримт] | Сервер client certificate шалгадаггүй бол хамаагүй |
| 2026-04-27 | Messenger-ийн гурван message tag хаагдсан (`CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE`, `POST_PURCHASE_UPDATE`) [Баримт] | 24 цагийн дараа эдгээрээр мэдэгдэл явуулж болохгүй |
| 2026-05-19 | Advantage+ Shopping/App campaign шинээр үүсгэхээ больсон [Баримт] | Бид ашиглахгүй тул нөлөөгүй |
| 2026-08-30 | Sticker зөвхөн `sticker` төрлөөр ирдэг болсон [Баримт] | Машины зураг гэж андуурахгүй |
| 2026-09 | Page-ийн энгийн постын линк сарын хязгаартай болсон | 2.4-ийг үз |
| 2026-11-04, v27.0 | `product_extensions` автоматаар асаж болно [Баримт] | Creative дээр `OPT_OUT` илгээ |
| 2026-11-04, v27.0 | Шинэ app `ids`, `date_format`, `method` override, `asyncbatch` ашиглаж чадахгүй [Баримт] | Хуучин жишээ код бүү хуул |

**Эх сурвалж (2026-12-23-нд уншсан):**
[Graph API changelog](https://developers.facebook.com/docs/graph-api/changelog),
[v27.0 зарлал](https://developers.facebook.com/blog/post/2026/11/04/introducing-graph-api-v27-and-marketing-api-v27/),
[Marketing API хувилбарууд](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/versions),
[versioning](https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/versioning),
[v23.0](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version23.0),
[v24.0](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version24.0),
[v25.0](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version25.0),
[v26.0](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version26.0.md),
[v27.0](https://developers.facebook.com/documentation/ads-commerce/marketing-api/marketing-api-changelog/version27.0),
[2025 оны бусад өөрчлөлт](https://developers.facebook.com/docs/marketing-api/out-of-cycle-changes/occ-2025),
[2026 оны бусад өөрчлөлт](https://developers.facebook.com/documentation/ads-commerce/marketing-api/out-of-cycle-changes/occ-2026.md),
[Messenger changelog](https://developers.facebook.com/docs/messenger-platform/changelog/)

---

## 2. Page дээр пост тавих (B)

Хэрэгтэй эрх: `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`. Token эзэмшигч Page дээр `CREATE_CONTENT` ажлын эрхтэй байна. Дуудлагыг **Page token**-оор хийнэ. [Баримт]

### 2.1 Зураг бүрийг нийтлэхгүйгээр оруулах [Баримт]

```http
POST https://graph.facebook.com/v27.0/{PAGE_ID}/photos
```
```json
{
  "url": "https://DOMAIN/uploads/car-123/1.jpg",
  "published": false,
  "alt_text_custom": "Toyota Prius 30, урд талаас"
}
```
Хариу: `{ "id": "PHOTO_ID" }`

- `url` нь интернэтээс нээгддэг байх ёстой. Localhost дээр бол зургийг multipart-ын `source` талбараар илгээнэ.
- Төрөл: jpeg, bmp, png, gif, tiff. Дээд хэмжээ 10 MB. PNG-г 1 MB-аас бага байлгахыг зөвлөдөг.
- Нийтлээгүй зураг ойролцоогоор 24 цагийн дараа устдаг. Тиймээс зураг оруулаад шууд постоо үүсгэ.

### 2.2 Олон зурагтай пост (VIP-д санал болгож буй хэлбэр) [Баримт]

```http
POST https://graph.facebook.com/v27.0/{PAGE_ID}/feed
```
```json
{
  "message": "Toyota Prius 30, 2012 он\nҮнэ: 18.5 сая төгрөг\nЗарын дугаар: 123",
  "attached_media": [
    { "media_fbid": "PHOTO_ID_1" },
    { "media_fbid": "PHOTO_ID_2" }
  ]
}
```
Хариу: `{ "id": "PAGEID_POSTID" }`

### 2.3 Линктэй пост [Баримт]

```json
{
  "message": "Toyota Prius 30, 2012 он",
  "link": "https://DOMAIN/cars/123"
}
```

- Facebook линкийг өөрөө нээж шалгана. Нээгдэхгүй бол `1609005` алдаа өгнө. Localhost линк ажиллахгүй.
- Зураг, гарчгийг дураараа солих нь зөвхөн тухайн домэйныг Page эзэмшдэг үед боломжтой. Тиймээс машины хуудас бүрт Open Graph (`og:title`, `og:image`, `og:description`) заавал байна.

### 2.4 Линкийн сарын хязгаар (шинэ, чухал)

[Баримт] Facebook Help Center-ийн хуудсаар Page-ийн линктэй пост, reel, сэтгэгдлийн сарын тоо:

| Багц (Meta One) | Үнэ (сард) | Линктэй нийтлэл |
|---|---|---|
| Багцгүй | $0 | **8** |
| Essential | $14.99 | 16 |
| Advanced | $49.99 | 24 |
| Expert | $149 | 48 |
| Max | $499 | хязгааргүй |

- Тоолуур сар бүрийн 1-нд шинэчлэгдэнэ. Ашиглаагүй эрх дараагийн сард шилжихгүй. Бүх Page-д хамаарахгүй байж болно. [Баримт]
- Хамаарахгүй линкүүд: **төлбөртэй зарын линк**, Meta-ийн өөрийн үйлчилгээ рүү заасан линк, аль хэдийн линктэй посттой холбоотой дараагийн сэтгэгдлийн линк. [Баримт]
- 2026 оны 9-р сарын мэдээнүүдэд сард 2 гэж бичсэн байсан. Одоогийн албан ёсны хуудас 8 гэж байна. [Гуравдагч / Баримт]
- API-аар тавьсан постыг хэрхэн тоолох, хэтэрвэл яах нь хуудсанд бичээгүй. Блогуудад линк нь дарагдахгүй энгийн текст болдог гэсэн. [Баталгаажаагүй]

**Санал [Дүгнэлт]:**
- VIP постыг **линкгүй**, олон зурагтай тавь. Текст дотор сайтын хаяг бичих, эхний сэтгэгдэлд линк тавих нь мөн тоологдоно гэж үз.
- Линк хэрэгтэй бол `m.me` линк тавьж болох юм. Энэ нь Meta-ийн өөрийн үйлчилгээ боловч хуудсанд `m.me`-г нэрлээгүй тул баталгаагүй.
- Сайтын линкийг төлбөртэй зар (3-р хэсэг) авч явна.

### 2.5 Пост тавьсны дараа

- Шалгах: `GET /{PAGEID_POSTID}?fields=permalink_url,is_published,is_eligible_for_promotion`. [Баримт]
- App зөвхөн өөрийн үүсгэсэн постыг засна. [Баримт]
- Устгах: `DELETE /{PAGEID_POSTID}`. Машин зарагдсан бол постыг устгахын оронд текстэд нь "ЗАРАГДСАН" гэж нэмэх нь зүгээр. [Дүгнэлт]

### 2.6 Алдаа ба хязгаар [Баримт]

- Алдааны хэлбэр: `{"error":{"message","type","code","error_subcode","error_user_title","error_user_msg","fbtrace_id"}}`. `fbtrace_id`-г логт хадгал.
- `1`, `2`: түр саатал, хүлээгээд дахин оролд. `4`, `17`, `32`, `613`: хэт олон дуудлага. `10`, `200–299`: эрх дутуу. `190`: token хүчингүй. `368`: дүрэм зөрчсөн тул түр хаасан. `506`: яг ижил пост дараалан тавьсан.
- Page-ийн дуудлагын хязгаар: 24 цагт 4800 × идэвхтэй харилцсан хэрэглэгчийн тоо.
- Page хязгаарлагдсан эсэх: `GET /{PAGE_ID}/page_status`, эсвэл webhook-ийн `business_integrity` талбар. Пост тавих, чат илгээх хориг эндээс мэдэгдэнэ. `pages_manage_metadata` эрх хэрэгтэй.

**Эх сурвалж:**
[page/photos](https://developers.facebook.com/docs/graph-api/reference/page/photos/),
[page/feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/),
[Pages API posts](https://developers.facebook.com/docs/pages-api/posts/),
[page-post](https://developers.facebook.com/docs/graph-api/reference/page-post/),
[линкийн хязгаар](https://www.facebook.com/help/1929252614431792),
[Meta One зарлал](https://www.facebook.com/business/news/introducing-meta-one-plans-for-businesses),
[Social Media Today, 2026-09-17](https://www.socialmediatoday.com/news/facebook-pages-get-charged-for-link-posts/830743/),
[Blotato](https://www.blotato.com/blog/meta-one-link-limits),
[алдааны код](https://developers.facebook.com/docs/graph-api/guides/error-handling/),
[rate limit](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/),
[Page integrity](https://developers.facebook.com/documentation/pages-api/integrity-webhook)

---

## 3. Төлбөртэй зар үүсгэх (B)

### 3.1 Аль аргыг сонгох вэ

| | A. Байгаа постыг сурталчлах | B. Вэбсайтын линктэй зар |
|---|---|---|
| Creative | `object_story_id: "PAGEID_POSTID"` | `object_story_spec: { page_id, link_data }` |
| Дарахад | Пост эсвэл зураг нээгдэнэ [Дүгнэлт] | **Машины хуудас нээгдэнэ** [Баримт] |
| Товч (CTA) | Facebook постод вэбсайтын CTA нэмэх аргыг баримтад тайлбарлаагүй | `call_to_action` баримттай [Баримт] |
| Баримтад ямар зорилгод заасан | Постын оролцоо (engagement) [Баримт] | Линк, traffic [Баримт] |
| Лайк, сэтгэгдэл | Page дээрх посттой нэг дор цуглана | Page дээр харагдахгүй тусдаа пост үүснэ |

**Сонголт: B.** Зорилго нь машины хуудас руу хүн оруулах учраас. [Дүгнэлт]

Байгаа постын агуулгыг CTA-тай хуулах гурав дахь арга бий: `object_id` + `source_facebook_post_id` + `call_to_action`. Энэ нь partnership ads-ийн баримтад бичигдсэн. Одоохондоо хэрэггүй. [Баримт]

### 3.2 Дуудлагын дараалал

Бүх үүсгэх дуудлагад `X-Client-Idempotent-Key: {UUID v4}` толгой илгээнэ (3.9-ийг үз). `{AD_ACCOUNT_ID}`-ийн өмнө `act_` заавал бичнэ.

**Алхам 0. Дансыг шалгах**
```http
GET /v27.0/act_{AD_ACCOUNT_ID}?fields=account_status,currency,disable_reason,funding_source,amount_spent,balance,spend_cap
```
`account_status` 1 биш, эсвэл `currency` нь `USD` биш бол зогсоно. `funding_source` хоосон бол зар үүсэх боловч явахгүй.

**Алхам 1. Зураг**

`picture` (нийтэд нээлттэй URL) эсвэл `image_hash` хоёрын **зөвхөн нэгийг** ашиглана. Localhost дээр зургийг эхлээд оруулна:
```http
POST /v27.0/act_{AD_ACCOUNT_ID}/adimages      (bytes = base64 зураг)
```
Хариу: `{ "images": { "...": { "hash": "IMAGE_HASH", "url": "..." } } }`

**Алхам 2. Campaign**
```http
POST /v27.0/act_{AD_ACCOUNT_ID}/campaigns
```
```json
{
  "name": "VIP car 123 boost 456",
  "objective": "OUTCOME_TRAFFIC",
  "status": "PAUSED",
  "special_ad_categories": [],
  "is_adset_budget_sharing_enabled": false
}
```

**Алхам 3. Ad set**
```http
POST /v27.0/act_{AD_ACCOUNT_ID}/adsets
```
```json
{
  "name": "VIP car 123 / MN / 5 days",
  "campaign_id": "CAMPAIGN_ID",
  "lifetime_budget": 1500,
  "end_time": "2027-01-10T20:00:00+0800",
  "billing_event": "IMPRESSIONS",
  "optimization_goal": "LINK_CLICKS",
  "bid_strategy": "LOWEST_COST_WITHOUT_CAP",
  "destination_type": "WEBSITE",
  "targeting": {
    "geo_locations": { "countries": ["MN"] },
    "age_min": 18,
    "publisher_platforms": ["facebook"],
    "targeting_automation": { "advantage_audience": 1 }
  },
  "status": "PAUSED"
}
```
- `lifetime_budget` өгвөл `end_time` заавал. Нийт төсвөөс хэтрэхгүй. [Баримт]
- `daily_budget` нь зөвхөн 24 цагаас урт ad set-д зориулагдсан. [Баримт]
- `bid_strategy`-г орхивол bid cap нэхэж болзошгүй тул үргэлж илгээ. [Баримт]
- `destination_type`-ийн жагсаалтад `WEBSITE` бий. Гэхдээ `OUTCOME_TRAFFIC`-ийн хүснэгтэд вэбсайтын мөрийг `destination_type`-гүй харуулсан. `validate_only` алдаа өгвөл (`2446509` гэдэг нь `destination_type` буруу гэсэн үг) энэ талбарыг хас. [Баримт / Баталгаажаагүй]
- `publisher_platforms`-г орхивол Instagram, Threads, Messenger, Audience Network бүгд орно. Өгвөл `facebook` заавал дотор нь байна. [Баримт] Эхэндээ зөвхөн `facebook` ашиглахыг санал болгож байна. Instagram данс холбосны дараа `instagram`-ыг нэм. [Дүгнэлт]

**Алхам 4. Creative**
```http
POST /v27.0/act_{AD_ACCOUNT_ID}/adcreatives
```
```json
{
  "name": "VIP car 123 creative",
  "object_story_spec": {
    "page_id": "PAGE_ID",
    "link_data": {
      "link": "https://DOMAIN/cars/123",
      "message": "Toyota Prius 30, 2012 он. 18.5 сая төгрөг.",
      "name": "Toyota Prius 30, 2012",
      "description": "Зураг, үзүүлэлт, утас: сайтаас үзнэ үү",
      "picture": "https://DOMAIN/uploads/car-123/1.jpg",
      "call_to_action": {
        "type": "LEARN_MORE",
        "value": { "link": "https://DOMAIN/cars/123" }
      }
    }
  },
  "url_tags": "utm_source=facebook&utm_medium=paid&utm_campaign=vip_456",
  "degrees_of_freedom_spec": {
    "creative_features_spec": {
      "product_extensions": { "enroll_status": "OPT_OUT" },
      "inline_comment": { "enroll_status": "OPT_OUT" }
    }
  }
}
```
- `link` ба `call_to_action.value.link` ижил байх ёстой. [Баримт]
- `adapt_to_placement`, `description_automation`, `inline_comment` нь анхдагчаар асаалттай. Машины зургийг Meta өөрчлөхийг хүсэхгүй бол `OPT_OUT` илгээ. [Баримт]
- Олон зураг гүйлгэж харуулах бол `child_attachments` (2–10 карт) ашиглаж болно. [Баримт]
- A аргын хувилбар: `{ "name": "...", "object_story_id": "PAGEID_POSTID", "url_tags": "..." }`

**Алхам 5. Ad**
```http
POST /v27.0/act_{AD_ACCOUNT_ID}/ads
```
```json
{
  "name": "VIP car 123 ad",
  "adset_id": "ADSET_ID",
  "creative": { "creative_id": "CREATIVE_ID" },
  "status": "PAUSED"
}
```

**Алхам 6. Шалгалтыг хүлээх**
```http
GET /v27.0/{AD_ID}?fields=effective_status,configured_status,issues_info
```
Шинэ зар эхлээд `PENDING_REVIEW` болно. Шалгалт дуусахад сонгосон төлөв рүүгээ, манайд `PAUSED` руу, буцна. [Баримт] Зөвшөөрөгдсөнийг хэрхэн мэдэх, татгалзсан шалтгааныг хэрхэн уншихыг 3.7-оос үз.

**Алхам 7. Идэвхжүүлэх**

1. `POST /v27.0/{ADSET_ID}` `{ "end_time": "одоо + худалдан авсан хоног" }`
2. `POST /v27.0/{CAMPAIGN_ID}` `{ "status": "ACTIVE" }`
3. `POST /v27.0/{ADSET_ID}` `{ "status": "ACTIVE" }`
4. `POST /v27.0/{AD_ID}` `{ "status": "ACTIVE" }`

Нэг объектыг 30 секундэд нэгээс олон удаа засвал `613/4841018` алдаа өгч болно. Тиймээс 1 ба 3-ыг нэг дуудлагад нийлүүлэх нь дээр: `{ "end_time": "...", "status": "ACTIVE" }`. [Баримт / Дүгнэлт]

**Алхам 8. Тайлан:** 3.8-ыг үз.

**Алхам 9. Эрт зогсоох:** машин зарагдсан эсвэл устсан бол `POST /{AD_ID}` `{ "status": "PAUSED" }`.

### 3.3 Төсөв ба валют

**Дүрэм [Баримт]:** төсвийг зарын **дансны валютын хамгийн бага нэгжээр** илгээнэ. USD дансанд энэ нь цент.

| Талбар | Нэгж | Жишээ |
|---|---|---|
| Ad set `lifetime_budget`, `daily_budget` | цент | `1500` = $15.00 |
| Campaign `spend_cap` | цент, доод хэмжээ $100 орчим | жижиг boost-д тохирохгүй |
| Ad account `spend_cap` | **бүтэн доллар**, бутархайтай | `23.50` = $23.50 |
| Insights `spend` | бүтэн доллар. Уншсан хуудсанд нэгжийг шууд бичээгүй тул эхний туршилтаар Ads Manager-тай тулга [Дүгнэлт] | `12.34` = $12.34 |

- **MNT нь Meta-ийн зарын дансны валютын жагсаалтад байхгүй.** 2026-12-23-нд хоёр хуудсаар шалгасан. [Баримт]
- Зарим валют центгүй: CLP, COP, CRC, HUF, ISK, IDR, JPY, KRW, PYG, TWD, VND. Данс эдгээрийн аль нэгээр нээгдсэн бол 100-аар үржүүлэх нь 100 дахин их төсөв болно. [Баримт]
- Хамаарах доод хэмжээ (`LOWEST_COST_WITHOUT_CAP`): impression-д өдөрт $0.50, click-д $2.50, ховор үйлдэлд $40. АНУ, Их Британи, Канад, Япон зэрэг улсын дансанд 2 дахин их. [Баримт] Монгол тэр жагсаалтад байгаа эсэхийг шалгаж чадаагүй. [Баталгаажаагүй] Дансны бодит утгыг `GET /act_{ID}/minimum_budgets`-ийн `min_daily_budget_high_freq` талбараас уншина.

**Тооцоо [Дүгнэлт]:**
```text
budget_cents = floor(ad_budget_mnt / usd_mnt_rate * 100)
шаардлага:    budget_cents >= min_daily_cents * хоног
```
Жишээ (ханшийг 3,500 гэж үзвэл): 60,000₮ → 1714 цент ($17.14). 5 хоногт хангалттай (доод хэмжээ 1250). 7 хоногт хүрэлцэхгүй (доод хэмжээ 1750).

- 2026 оны дундуур $1 = 3,380–3,586₮ гэсэн тоо олдсон. 12-р сарын албан ханш олоогүй. Ханшийг Монголбанкнаас өдөр бүр ав. [Гуравдагч / Баталгаажаагүй]
- Ханшийн зөрүү, картын шимтгэлд зориулж багахан нөөц тооц. [Дүгнэлт]

**Төгрөгөөр төлөх боломжийн тухай.** 2023-03-10-ны Монголын мэдээнд Entravision компаниар дамжуулан төгрөгөөр төлж болно гэж бичсэн. Харин Meta тэр түншлэлийн хөтөлбөрөө 2024-07-01-нд дэлхий даяар хаахаар зарласан. Одоо өөр албан ёсны суваг байгаа эсэхийг олж чадаагүй. [Гуравдагч / Баталгаажаагүй]

### 3.4 Байршил ба хүрээ

- Монгол даяар: `"geo_locations": { "countries": ["MN"] }` [Баримт]
- Улаанбаатар, хотын түлхүүрээр: `GET /v27.0/search?type=adgeolocation&location_types=["city"]&q=Ulaanbaatar&country_code=MN`. Гарсан `key`-г ингэж ашиглана: `"cities": [{ "key": "UB_KEY", "radius": 25, "distance_unit": "kilometer" }]`. Радиус 17–80 км. [Баримт] Түлхүүрийн утгыг token-гүй шалгах боломжгүй байсан. [Баталгаажаагүй]
- Улаанбаатар, цэгээр: `"custom_locations": [{ "latitude": 47.918, "longitude": 106.917, "radius": 30, "distance_unit": "kilometer" }]`. Радиус 1–80 км. [Баримт]
- `advantage_audience: 1` үед `age_min` зөвхөн 18–25, `age_max` 65 байна. Нарийн нас, хүйсээр шүүх бол `0` илгээнэ. [Баримт]
- Монголын хүрээ жижиг тул эхлээд улс даяар, `advantage_audience: 1` гэж эхлэхийг санал болгож байна. [Дүгнэлт]
- Монголд Facebook зарын боломжит хүрээ 2.60 сая, Instagram 1.30 сая (2026 оны 10-р сар). [Гуравдагч: DataReportal, 2026-11-05]

### 3.5 Special ad category: "зээлээр авч болно" гэсэн машины зар

- `special_ad_categories` талбарыг **үргэлж** илгээнэ. Хоосон бол `[]`. [Баримт]
- Ангилал заавал сонгох шаардлага нь АНУ-д байрладаг эсвэл АНУ руу чиглэсэн сурталчлагчид хамаарна. Санхүүгийн ангилал Канад, Европын зарим хэсэгт бас хамаарна. [Баримт]
- Автомашины зээл санхүүгийн ангилалд ордог гэж гуравдагч зааврууд бичсэн. Meta-ийн хуудсанд шууд бичээгүй. [Гуравдагч]
- **Зөвхөн Монгол руу чиглэсэн машины зард энэ ангилал заавал биш.** [Дүгнэлт]
- Тусдаа дэлхий нийтийн дүрэм бий: зээлийн зарыг 18-аас дээш насныханд үзүүлнэ, 90 хоног ба түүнээс богино хугацаанд бүтэн төлөх зээл сурталчлахгүй, зарим улсад лиценз шаардана. Монголыг нэрлээгүй. [Баримт]
- **Санал:** автоматаар бичигдэх зарын текстэд зээл, лизинг бүү дурд. Зээлийн мэдээллийг зөвхөн сайт дээрээ харуул. [Дүгнэлт]

### 3.6 DSA ба бүс нутгийн талбарууд

- `dsa_beneficiary`, `dsa_payor` нь зөвхөн Европын холбоо руу чиглэсэн зард хэрэгтэй. [Баримт]
- `regional_regulated_categories`-ийн жагсаалтад Тайвань, Австрали, Энэтхэг, Сингапур, Тайланд, Малайз, Бразил, АНУ-ын утгууд бий. Монгол алга. [Баримт]
- Тиймээс зөвхөн Монгол руу чиглэсэн зард хоёулаа хэрэггүй. [Дүгнэлт]

### 3.7 Төлөв ба шалгалт

| `effective_status` | Худалдагчид харуулах текст |
|---|---|
| `PENDING_REVIEW`, `IN_PROCESS` | Facebook шалгаж байна |
| `PREAPPROVED` | Зөвшөөрөгдсөн, эхлэхийг хүлээж байна |
| `ACTIVE` | Явж байна |
| `PAUSED`, `ADSET_PAUSED`, `CAMPAIGN_PAUSED` | Түр зогссон |
| `DISAPPROVED` | Татгалзсан. Шалтгааныг `ad_review_feedback`-ээс авна (доор үз) |
| `WITH_ISSUES` | Асуудалтай. `issues_info`-г унш |
| `PENDING_BILLING_INFO` | Манай талын төлбөрийн асуудал. Админд мэдэгд |
| `ARCHIVED`, `DELETED` | Дууссан |
| Жагсаалтад байхгүй утга | "Шалгаж байна" гэж харуулаад админд мэдэгдэнэ [Дүгнэлт] |

- Шалгалт ихэвчлэн 24 цагт дуусна, удаж ч болно. Явж байгаа зарыг дахин шалгаж болдог. [Баримт]
- `configured_status` нь бидний тавьсан төлөв (`ACTIVE`, `PAUSED`, `DELETED`, `ARCHIVED`). `effective_status` нь бодит төлөв, campaign ба ad set-ийн төлөвөөс бас хамаарна. [Баримт]
- Meta-ийн өөр нэг хуудсанд `CREDIT_CARD_NEEDED`, `DISABLED`, `PENDING_PROCESS` гэсэн утгууд бас бий. Тиймээс танихгүй утга ирэхэд код унах ёсгүй. [Баримт / Дүгнэлт]

**Зөвшөөрөгдсөнийг яаж мэдэх вэ [Дүгнэлт]**

Зар `PENDING_REVIEW` эсвэл `IN_PROCESS`-оос гарч `PAUSED`, `ADSET_PAUSED`, `CAMPAIGN_PAUSED` болсон, `issues_info` ба `ad_review_feedback` хоосон бол зөвшөөрөгдсөн гэж үзнэ. `PREAPPROVED` мөн адил.

Campaign ба ad set зогссон үед шалгалт эхэлдэг эсэхийг баримтаас олоогүй. [Баталгаажаагүй] Эхлэхгүй бол campaign ба ad set-ийг `ACTIVE` болгоод, **ad-ийг `PAUSED` хэвээр** үлдээ. Ad зогссон үед мөнгө зарцуулахгүй.

**Асуудлын шалтгаан унших [Баримт]**
```json
{
  "issues_info": [
    {
      "level": "CREATIVE",
      "error_code": 1815869,
      "error_summary": "Ad post is not available",
      "error_message": "..."
    }
  ],
  "ad_review_feedback": {
    "global": { "REASON_KEY": "Татгалзсан шалтгааны тайлбар" },
    "placement_specific": {}
  }
}
```
- `global` нь бүх платформд, `placement_specific` нь нэг платформд хамаарах шалтгаан. Түлхүүрүүдийн жагсаалт хуудсанд алга, тиймээс тайлбарыг нь шууд харуул.
- Ad-ийн reference энэ талбарыг `ad_review_feedback` гэж, ads webhook-ийн хуудсууд `review_feedback` гэж бичсэн. Reference-ийн нэрийг ашигла. Талбарын нэр буруу бол дуудлага бүхэлдээ алдаа өгч болох тул төлөвөөс **тусад нь** дууд: `GET /v27.0/{AD_ID}?fields=ad_review_feedback`. [Баталгаажаагүй / Дүгнэлт]

**Webhook (нэмэлт) [Баримт]**

1. App access token-оор нэг удаа: `POST /{APP_ID}/subscriptions`. Параметр: `object=ad_account`, `fields=effective_status,with_issues_ad_objects,in_process_ad_objects`, `callback_url`, `verify_token`.
2. Зарын дансны админ эрхтэй token-оор (`ads_management`), данс бүрт нэг удаа: `POST /act_{AD_ACCOUNT_ID}/subscribed_apps`. System user token болно.

```json
{
  "object": "ad_account",
  "entry": [{
    "id": "AD_ACCOUNT_ID",
    "time": 1782862117,
    "changes": [{
      "field": "field_changed",
      "value": {
        "object_id": "AD_ID",
        "object_type": "ad",
        "changed_fields": ["effective_status"]
      }
    }]
  }]
}
```

| Бүртгүүлэх талбар | Ирэх `field` | `value` доторх зүйл |
|---|---|---|
| `effective_status` | `field_changed` | `object_id`, `object_type` (`campaign`, `adset`, `ad`), `changed_fields`. **Шинэ төлөв нь бичигдээгүй**, GET-ээр уншина |
| `with_issues_ad_objects` | `with_issues_ad_objects` | `id`, `level`, `error_code`, `error_summary`, `error_message` |
| `in_process_ad_objects` | `in_process_ad_objects` | `id`, `level`, `status_name` (жишээ нь `Paused`). Боловсруулалт дууссаныг мэдэгдэнэ |

- `error_code` нь GET-ийн жишээнд тоо, webhook-ийн жишээнд мөр (string) байна. Кодонд хоёуланг нь хүлээж ав.
- `level` нь `CAMPAIGN`, `AD_SET`, `AD`, `CREATIVE`-ийн аль нэг. Хаяг баталгаажуулах, гарын үсэг шалгах нь 5.1, 5.2-той ижил.
- Данс хаагдаж байгаад дахин идэвхжвэл холболт өөрөө сэргэхгүй. 2-р алхмыг давтана.
- Энэ webhook-ийн access түвшний шаардлагыг хуудсанд бичээгүй. [Баталгаажаагүй]
- Эхний хувилбарт webhook-гүйгээр 15–30 минут тутам төлөв унших нь хангалттай. [Дүгнэлт]

**Урьдчилан харуулах**

- Худалдагчид урьдчилан харуулах: `GET /act_{ID}/generatepreviews`, эсвэл creative ID-аар. `ad_format` параметртэй. Буцаасан iframe 24 цаг хүчинтэй. [Баримт]

### 3.8 Тайлан (Insights) [Баримт]

```http
GET /v27.0/{AD_ID}/insights?fields=reach,impressions,inline_link_clicks,spend,account_currency&date_preset=maximum
```

| Талбар | Утга |
|---|---|
| `reach` | Зарыг дор хаяж нэг удаа харсан хүний тоо (тооцоолсон) |
| `impressions` | Дэлгэц дээр гарсан тоо |
| `inline_link_clicks` | Линк дээр дарсан тоо. **Сайтын "дарсан тоо"-нд үүнийг ашигла** |
| `clicks` | Бүх төрлийн даралт. Линкийн тоо биш тул бүү ашигла |
| `spend` | Ойролцоо зардал, `account_currency`-ээр |

Хариуны хэлбэр (тоонууд зохиомол):
```json
{
  "data": [{
    "reach": "4210",
    "impressions": "6120",
    "inline_link_clicks": "87",
    "spend": "14.82",
    "account_currency": "USD",
    "date_start": "2027-01-05",
    "date_stop": "2027-01-10"
  }]
}
```
- Уншсан хуудсанд тоо нь мөр (string) эсвэл тоо хэлбэрээр ирэхийг бичээгүй. Кодонд хоёуланг нь хүлээж авдаг байлга. [Баталгаажаагүй]
- `date_preset`-г заавал өг. Орхивол зөвхөн сүүлийн 30 хоног ирнэ.
- Тоо 15 минут тутам шинэчлэгдэнэ. Хэдэн өдөр өөрчлөгдөж болно, 28 хоногийн дараа тогтворжино.
- Зар эхлээгүй үед `data` хоосон ирж болно. Алдаа гэж үзэхгүй, 0 гэж харуул. [Дүгнэлт]
- Insights-ийн алдаа: `4/1504022`, `4/1504039` хэт олон дуудлага, хүлээнэ. `100/1504018`, `2/1504038` хугацаа хэтэрсэн, хүрээг багасгана. `2/1504043`, `2/1504044` түр саатал, дахин оролдоно. `100/3191001` эрх дутуу, `ads_read`-ийг шалгана. [Баримт]
- Эцсийн тайланг зар дууссанаас 2–3 хоногийн дараа гарга. Манай сайтын UTM-ээр тоолсон зочлолт Facebook-ийн тооноос өөр гарна, энэ хэвийн. [Дүгнэлт]

### 3.9 Давхардал ба дуудлагын хязгаар [Баримт]

**Давхардлаас хамгаалах**
- Толгой: `X-Client-Idempotent-Key`. 1–128 тэмдэгт, UUID v4 зөвлөдөг. 7 хоног хадгална.
- Зөвхөн campaign, ad set, creative, ad **үүсгэх** дуудлагад ажиллана. Page пост, засвар, устгалд ажиллахгүй.
- Ижил түлхүүрийг өөр агуулгатай илгээвэл `100/1349016` алдаа өгнө. `validate_only`-той хамт бүү илгээ.
- Page постод энэ хамгаалалт байхгүй. Тиймээс дуудахаас өмнө "оролдож байна" гэж бүртгэ. Хариу ирээгүй бол дахин илгээхийн өмнө Page-ийн сүүлийн постуудыг шалга. [Дүгнэлт]

**Дуудлагын хязгаар**
- Оноо: унших 1, бичих 3. Limited түвшинд дээд тал 60 оноо, 300 секундэд сэргэнэ. Хэтэрвэл 300 секунд хаагдана. Full түвшинд 9000 оноо.
- Нэг boost ойролцоогоор 7–8 бичих дуудлага, 21–24 оноо. Тиймээс Limited түвшинд 5 минутад 2 boost л багтана. Дараалал (queue) хэрэгтэй. [Дүгнэлт]
- Ad set-ийн төсвийг цагт 4-өөс олон удаа өөрчлөхгүй.

### 3.10 Түгээмэл алдаа [Баримт]

| Код | Утга | Хийх зүйл |
|---|---|---|
| `100` | Параметр буруу | Засах, дахин бүү оролд |
| `1885183` | App development mode-д байхад creative үүсгэсэн | App-ийг Publish хийх |
| `1885272`, `1885650`, `1487901` | Төсөв хэт бага | Доод хэмжээг шалгах |
| `100/3858258` | Зургийг татаж чадсангүй | Зураг нийтэд нээлттэй, `robots.txt`-ээр хаагдаагүй эсэхийг шалгах. Эсвэл `image_hash` ашиглах |
| `2446383` | Энэ зорилгод вэбсайтын хаяг хэрэгтэй | Creative-д `link` ба CTA нэмэх |
| `2446509` | `destination_type` буруу | Талбарыг хасах |
| `1487007`, `1487033` | Дуусах хугацаа өнгөрсөн | `end_time`-г ирээдүй рүү шилжүүлэх |
| `2490427`, `2490468` | Зар татгалзагдаж идэвхгүй болсон | Агуулгыг засаад **шинэ** зар үүсгэх |
| `1885557`, `2490155`, `1815869` | Пост олдохгүй | Пост устсан эсэхийг шалгах |
| `1487472` | Постыг сурталчлах боломжгүй | B аргыг ашиглах |
| `2446347` | Байгаа постын зард `use_existing_post: true` хэрэгтэй | Зөвхөн A аргад хамаарна |
| `1885029` | Page таарахгүй | `page_id`-г шалгах |
| `1885621` | Төсөв campaign ба ad set хоёуланд байна | Зөвхөн ad set дээр өгөх |
| `17/2446079`, `613/1487742`, `80000`, `80003`, `80004` | Хэт олон дуудлага | Хүлээх, дараалалд оруулах |
| `613/1487225` | Зар үүсгэх тоо өдрийн зардлын хязгаартай холбоотой | Маргааш дахин оролдох |
| `10`, `200`, `294`, `1815694`, `2654/1713092` | Эрх дутуу | Permission, system user-т зарын данс оноосон эсэхийг шалгах |
| `200/5258001` – `200/5258009` | App-ийн эрх түдгэлзсэн (Data Use Checkup, архивласан app г.м.) | Админд мэдэгдэх, App Dashboard-ийн мэдэгдлийг унших |
| `1404078`, `2859015` | Энэ үйлдлийг түр хориглосон | Хүлээх, админд мэдэгдэх. Давтан бүү оролд |
| `3910001` | Дансанд түр саатал гарсан | Дараа дахин оролдох |
| `2607` | Дансны валют зарт тохирохгүй | Данс USD эсэхийг шалгах |
| `3858152` | Beneficiary, payer мэдээлэл дутуу | 3.6-г үз. Зөвхөн Монгол руу чиглэсэн зард гарах ёсгүй [Дүгнэлт] |
| `1404163` | Сурталчлах эрхгүй болсон | Бүх boost-ийг зогсоож, Business Support Home дээр шалгах |

- Параметрийн алдаанд `error_data.blame_field_specs` ирж болно. Аль талбар буруу болохыг заадаг тул логт хадгал.
- Алдааг текстээр нь биш, **кодоор** нь ялга. Текст өөрчлөгдөж болно.

**Эх сурвалж:**
[campaigns](https://developers.facebook.com/docs/marketing-api/reference/ad-account/campaigns/),
[objective хүснэгт](https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-group/),
[adsets](https://developers.facebook.com/docs/marketing-api/reference/ad-account/adsets/),
[adcreatives](https://developers.facebook.com/docs/marketing-api/reference/ad-account/adcreatives/),
[ad-creative](https://developers.facebook.com/docs/marketing-api/reference/ad-creative/),
[link_data](https://developers.facebook.com/docs/marketing-api/reference/ad-creative-link-data/),
[creative features](https://developers.facebook.com/docs/marketing-api/reference/ad-creative-features-spec/),
[creative заавар](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/basic-ad-creation/create-an-ad-creative.md),
[CTA-тай хуулах арга](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ad-creative/partnership-ads/ads-creation/boost-existing-fb-post.md),
[adimages](https://developers.facebook.com/docs/marketing-api/reference/ad-account/adimages/),
[ads](https://developers.facebook.com/docs/marketing-api/reference/ad-account/ads/),
[төсөв](https://developers.facebook.com/documentation/ads-commerce/marketing-api/bidding/overview/budgets.md),
[валют](https://developers.facebook.com/docs/marketing-api/currencies/),
[доод төсөв](https://developers.facebook.com/docs/marketing-api/reference/minimum-budget/),
[ad account](https://developers.facebook.com/docs/marketing-api/reference/ad-account/),
[targeting](https://developers.facebook.com/docs/marketing-api/audiences/reference/basic-targeting/),
[байршил хайх](https://developers.facebook.com/documentation/ads-commerce/marketing-api/audiences/reference/targeting-search.md),
[placement](https://developers.facebook.com/docs/marketing-api/audiences/reference/placement-targeting/),
[Advantage+ audience](https://developers.facebook.com/docs/marketing-api/audiences/reference/targeting-expansion/advantage-audience/),
[special ad category](https://developers.facebook.com/documentation/ads-commerce/marketing-api/audiences/special-ad-category.md),
[санхүүгийн зарын дүрэм](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/financial-services/),
[ads webhooks](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ads-webhooks/ads-webhooks-overview.md),
[ads webhook бүртгүүлэх](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ads-webhooks/setup/get-started.md),
[effective_status webhook](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ads-webhooks/effective-status.md),
[with_issues webhook](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ads-webhooks/with-issues-ad-objects.md),
[in_process webhook](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ads-webhooks/in-process-ad-objects.md),
[ad reference](https://developers.facebook.com/docs/marketing-api/reference/adgroup/),
[ad review feedback](https://developers.facebook.com/docs/marketing-api/reference/adgroup-review-feedback/),
[объектын төлөв](https://developers.facebook.com/documentation/ads-commerce/marketing-api/best-practices/manage-your-ad-object-status.md),
[post-processing](https://developers.facebook.com/documentation/ads-commerce/marketing-api/using-the-api/post-processing.md),
[insights](https://developers.facebook.com/docs/marketing-api/reference/ad-account/insights/),
[insights зөвлөмж](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/best-practices.md),
[insights алдаа](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/error-codes.md),
[idempotent requests](https://developers.facebook.com/documentation/ads-commerce/marketing-api/idempotent-requests.md),
[rate limiting](https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/rate-limiting.md),
[алдааны жагсаалт](https://developers.facebook.com/docs/marketing-api/error-reference/),
[DataReportal Mongolia](https://datareportal.com/reports/digital-2027-mongolia),
[isee.mn 2023-03-10](https://isee.mn/n/47573),
[ubn.mn 2023-03-10](https://ubn.mn/p/38982),
[Entravision хөтөлбөр хаагдсан тухай, 2024-03](https://www.benzinga.com/news/24/03/37507965/metas-strategy-shift-direct-engagement-with-advertisers-as-authorized-sales-program-winds-down) (хайлтын товчлолоос уншсан, хуудас өөрөө нээгдээгүй)

---

## 4. Token, permission, App Review (C)

### 4.1 Token

| Token | Юунд | Хугацаа |
|---|---|---|
| **System user token** | Төлбөртэй зар, Insights | 60 хоног (Meta зөвлөдөг) эсвэл хугацаагүй [Баримт] |
| **Page token** | Page пост, Messenger | Урт хугацаат Page token-д дуусах огноо байхгүй [Баримт] |

- 60 хоногийн token-ийг дуусахаас нь өмнө сунгана: `GET /oauth/access_token?grant_type=fb_exchange_token&client_id=…&client_secret=…&set_token_expires_in_60_days=true&fb_exchange_token=…`. Хоцорвол шинээр гаргана. Зарим бизнест хугацаагүй token гаргахыг зөвшөөрдөггүй. [Баримт]
- Page token авах: `GET /v27.0/me/accounts?fields=id,name,access_token,tasks`. Үүнийг **system user token-оор** дуудаж болно. Тэр үед `me` гэдэг нь system user өөрөө. `pages_read_engagement` эрх хэрэгтэй. [Баримт] System user-т Page ба app хоёуланг нь оноосон байх ёстой. [Гуравдагч]
- Дуудлага бүрт `appsecret_proof` нэм. Энэ нь token-ийг app secret-ээр HMAC-SHA256 хийсэн утга. App тохиргооноос заавал болгож болно. [Баримт]
- Token, app secret-ийг зөвхөн серверийн орчны хувьсагчид хадгал. Хөтөч рүү, лог руу бүү гарга. [Дүгнэлт]

### 4.2 Permission жагсаалт [Баримт]

| Permission | Юунд хэрэгтэй |
|---|---|
| `pages_show_list` | Page-ийн жагсаалт, Page token |
| `pages_read_engagement` | Page ба постын мэдээлэл |
| `pages_manage_posts` | Пост тавих, устгах |
| `pages_manage_metadata` | Webhook бүртгүүлэх, Page status |
| `pages_messaging` | Messenger мессеж авах, илгээх |
| `pages_manage_ads` | Page-ийн нэрээр зар явуулах |
| `ads_management` | Зар үүсгэх, өөрчлөх, ads webhook холбох |
| `ads_read` | Тайлан унших |
| `business_management` | `pages_messaging`, `pages_show_list`-ийн урьдчилсан нөхцөл |

90 хоног ашиглаагүй permission-ийг дахин олгох шаардлагатай болдог.

### 4.3 Хэзээ App Review хэрэгтэй вэ

| Үйлдэл | Development mode | Published + Standard Access | Advanced Access |
|---|---|---|---|
| Өөрийн Page-д пост | Зөвхөн app-д үүрэгтэй хүнд харагдана | Болно | Хэрэггүй |
| Өөрийн дансанд зар үүсгэх | Creative дээр `1885183` алдаа | Болно, гэхдээ Limited түвшин | Их ачаалалд |
| Үүрэгтэй хүний Messenger мессеж | **Баримт зөрүүтэй** | Болно | Болно |
| **Олон нийтийн Messenger мессеж** | Болохгүй | **Баримт зөрүүтэй** | Болно |

**Зөрүү [Баталгаажаагүй]:**
- Messenger-ийн Overview хуудас: зөвхөн өөрийн Page-ээр мессеж авдаг, илгээдэг бол App Review шаардлагагүй.
- Webhooks хуудас: app-д үүрэггүй хүмүүсийн мессежийг авахад Advanced Access хэрэгтэй. Advanced Access нь App Review шаарддаг. `200/2018028` алдааны тайлбар ч үүнийг дэмждэг.
- **Төлөвлөгөө:** App Review хэрэгтэй гэж тооцоод одооноос бэлд. Тэр болтол ботыг app-д үүрэг олгосон хүмүүсээр турш.

**Publish ба webhook.** Messenger-ийн Webhooks хуудас, Marketing API-ийн Use cases хуудас хоёул webhook авахад app **Publish** хийгдсэн байхыг шаардсан. App modes хуудсаар бол development mode-д үүрэгтэй хүн app-ийг ашиглаж чадна. [Баримт, зөрүүтэй] Тиймээс бодит чатын туршилтыг Publish хийсний **дараа** хий. Publish хийхэд App Review шаардахгүй. [Баримт]

**Marketing API дээрх зөрүү [Баталгаажаагүй]:** Authorization хуудас зөвхөн өөрийн дансаа удирдвал Standard Access хангалттай гэсэн. FAQ хуудас бодит хэрэглээнд App Review хэрэгтэй гэсэн. Төлөвлөгөө: өөрийн дансаар Limited түвшинд эхэлж, 500 дуудлага хүрмэгц Full түвшний хүсэлт өг.

**Marketing API-ийн түвшин [Баримт]:** Standard Access өөрийн данс удирдахад хангалттай. Limited түвшин нь хөгжүүлэлтэд зориулсан, хязгаар багатай. Full түвшинд App Review, 15 хоногт 500-аас дээш дуудлага, 15%-иас бага алдаа хэрэгтэй. 30 хоног ашиглахгүй бол эрхийг бууруулж болно.

**App Review [Баримт]:** нэг зэрэг 3 хүсэлт, 30 хоногт 15 хүсэлт. Дэлгэцийн бичлэг шаардана. Advanced Access-д Business Verification ба жил бүрийн Data Use Checkup хэрэгтэй.

**App-ийг Publish хийхэд [Баримт]:** icon, ангилал, Privacy Policy URL, өгөгдөл устгах URL хэрэгтэй.

**Эх сурвалж:**
[permissions](https://developers.facebook.com/docs/permissions/),
[access levels](https://developers.facebook.com/docs/graph-api/overview/access-levels/),
[Marketing API authorization](https://developers.facebook.com/documentation/ads-commerce/marketing-api/get-started/authorization),
[system users](https://developers.facebook.com/docs/business-management-apis/system-users/overview),
[system user token](https://developers.facebook.com/docs/business-management-apis/system-users/install-apps-and-generate-tokens),
[system user-ээр Page token авах](https://developers.facebook.com/docs/business-management-apis/system-users/guides/api-calls),
[access tokens](https://developers.facebook.com/documentation/facebook-login/guides/access-tokens),
[appsecret_proof](https://developers.facebook.com/docs/graph-api/securing-requests/),
[app modes](https://developers.facebook.com/docs/development/build-and-test/app-modes/),
[Business Verification](https://developers.facebook.com/docs/development/release/business-verification),
[App Review](https://developers.facebook.com/docs/resp-plat-initiatives/individual-processes/app-review),
[Messenger overview](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview.md),
[Messenger webhooks](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks.md),
[Marketing API use cases](https://developers.facebook.com/documentation/development/create-an-app/marketing-api-use-cases.md),
[Marketing API FAQ](https://developers.facebook.com/documentation/ads-commerce/marketing-api/using-the-api/faq.md)

---

## 5. Messenger-ээр зар нэмэх (D)

### 5.1 Webhook баталгаажуулах [Баримт]

`GET /webhook?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…`

- `hub.verify_token` манай утгатай таарвал `hub.challenge`-ийг цэвэр текстээр, `200` кодтой буцаана. Таарахгүй бол `403`.
- HTTPS ба хүчинтэй гэрчилгээ заавал. Өөрөө гарын үсэг зурсан гэрчилгээ болохгүй.

### 5.2 Гарын үсэг шалгах [Баримт]

- Толгой: `X-Hub-Signature-256: sha256=…`. Утга нь **түүхий body**-г app secret-ээр HMAC-SHA256 хийсэн утга.
- JSON болгож задлахаас **өмнө** түүхий байтаар шалга. Тогтмол хугацааны харьцуулалт ашигла. Таарахгүй бол бүү боловсруул.

### 5.3 Ирэх өгөгдөл [Баримт]

Текст ба зураг:
```json
{
  "object": "page",
  "entry": [{
    "id": "PAGE_ID",
    "time": 1766500000000,
    "messaging": [{
      "sender": { "id": "PSID" },
      "recipient": { "id": "PAGE_ID" },
      "timestamp": 1766500000000,
      "message": {
        "mid": "m_abc",
        "attachments": [
          { "type": "image", "payload": { "url": "https://..." } },
          { "type": "image", "payload": { "url": "https://..." } }
        ]
      }
    }]
  }]
}
```
- Текст бичсэн: `message: { "mid", "text" }`
- Quick reply дарсан: `message.text` (товчны гарчиг) + `message.quick_reply.payload`
- Товч дарсан: `message`-ийн оронд `postback: { "mid", "title", "payload" }`
- `m.me` линкээр орсон: `referral: { "ref", "source": "SHORTLINK", "type": "OPEN_THREAD" }`. Төлбөртэй зараас орсон бол `source` нь `ADS`, `ad_id` хамт ирнэ
- Өмнөх мессежид хариулсан: `message.reply_to.mid` нэмэгдэнэ
- `attachments[].type`-ийн утгууд: `image`, `video`, `audio`, `file`, `sticker`, `reel`, `ig_reel`, `post`, `ig_post`, `fallback`, `appointment_booking`. Машины зураг гэж зөвхөн `image`-ийг авна

Анхаарах зүйл:
- Нэг мессежид хэд хэдэн зураг ирж болно.
- Нэг webhook-д хэд хэдэн `entry`, `messaging` ирж болно. Бүгдийг нь давт.
- `message.is_echo: true` бол Page-ийн өөрийн илгээсэн мессеж. Хариу бүү өг.
- Саатлын дараа мессежүүд дараалал алдаж ирж болно. `timestamp`-ээр эрэмбэл.
- **Зургийн URL хэр удаан хүчинтэйг баримтад бичээгүй.** Ирмэгц нь татаж аваад өөрийн санд хадгал. [Дүгнэлт]

### 5.4 Хариу өгөх хугацаа, давталт

- Webhooks хуудсанд **5 секунд**, FAQ ба App Review хуудсанд **20 секунд** гэж бичсэн. [Баримт, зөрүүтэй]
- Шууд `200` буцааж, ажлыг дараалалд хийнэ. [Дүгнэлт]
- Амжилтгүй бол дахин илгээдэг. Тиймээс `message.mid`-ээр давхардлыг шалга. [Баримт]
- 15 минут амжилтгүй бол анхааруулга ирнэ. **1 цаг амжилтгүй бол webhook унтарна**, дахин бүртгүүлэх хэрэгтэй. [Баримт]

### 5.5 Page-ийг бүртгүүлэх [Баримт]

```http
POST /v27.0/{PAGE_ID}/subscribed_apps?subscribed_fields=messages,messaging_postbacks,messaging_referrals,message_echoes,messaging_handovers,standby,messaging_policy_enforcement
```

### 5.6 Мессеж илгээх [Баримт]

```http
POST /v27.0/{PAGE_ID}/messages
```

Энгийн текст:
```json
{
  "recipient": { "id": "PSID" },
  "messaging_type": "RESPONSE",
  "message": { "text": "Сайн байна уу. Би автомат туслах. Машиныхаа зургийг илгээнэ үү." }
}
```
Амжилттай хариу: `{ "recipient_id": "PSID", "message_id": "..." }`

Quick reply:
```json
{
  "recipient": { "id": "PSID" },
  "messaging_type": "RESPONSE",
  "message": {
    "text": "Машины үйлдвэрлэгчээ сонгоно уу",
    "quick_replies": [
      { "content_type": "text", "title": "Toyota", "payload": "MAKE:toyota" },
      { "content_type": "text", "title": "Бусад", "payload": "MAKE:other" }
    ]
  }
}
```

Баталгаажуулах товч:
```json
{
  "recipient": { "id": "PSID" },
  "messaging_type": "RESPONSE",
  "message": {
    "attachment": {
      "type": "template",
      "payload": {
        "template_type": "button",
        "text": "Toyota Prius 30, 2012 он, 18.5 сая төгрөг. Нийтлэх үү?",
        "buttons": [
          { "type": "postback", "title": "Нийтлэх", "payload": "CONFIRM:DRAFT_ID" },
          { "type": "postback", "title": "Засах", "payload": "EDIT:DRAFT_ID" }
        ]
      }
    }
  }
}
```

Нийтэлсний дараах карт:
```json
{
  "recipient": { "id": "PSID" },
  "messaging_type": "RESPONSE",
  "message": {
    "attachment": {
      "type": "template",
      "payload": {
        "template_type": "generic",
        "elements": [{
          "title": "Toyota Prius 30, 2012",
          "subtitle": "18.5 сая төгрөг",
          "image_url": "https://DOMAIN/uploads/car-123/1.jpg",
          "buttons": [
            { "type": "web_url", "title": "Зараа үзэх", "url": "https://DOMAIN/cars/123" },
            { "type": "web_url", "title": "Зараа эзэмших", "url": "https://DOMAIN/claim/TOKEN" }
          ]
        }]
      }
    }
  }
}
```

Бичиж байна гэсэн тэмдэг: `{ "recipient": { "id": "PSID" }, "sender_action": "typing_on" }`. Бусад утга: `typing_off`, `mark_seen`.

Олон зураг нэг дор илгээх: `"message": { "attachments": [{ "type": "image", "payload": { "url": "https://..." } }] }`. Зөвхөн зураг, 30 хүртэл.

`messaging_type`: `RESPONSE` нь хүний мессежид хариулах, `UPDATE` нь 24 цагийн дотор өөрсдөө бичих. Tag-тай мессежийн утгыг нэг хуудас `TAG`, Send API reference `MESSAGE_TAG` гэж бичсэн. Бот tag ашиглахгүй тул бидэнд хамаагүй.

### 5.7 Хязгаарууд [Баримт]

| Элемент | Хязгаар |
|---|---|
| Энгийн текст | 2000-аас бага тэмдэгт, UTF-8 (Send API reference, хайлтын товчлолоос уншсан) |
| Quick reply | 13 ширхэг, гарчиг 20 тэмдэгт, payload 1000 |
| Quick reply төрөл | `text`, `user_phone_number`, `user_email` |
| Button template | текст 640 тэмдэгт, 1–3 товч, товчны гарчгийг 20-оос бага байлгахыг зөвлөдөг |
| Generic template | 10 карт, гарчиг 80, дэд гарчиг 80, карт бүрт 3 товч, зураг 1.91:1 |
| Persistent menu | 20 мөр (5-аас ихгүй байхыг зөвлөдөг), гарчиг 30 |
| Илгээх хурд | секундэд 300 текст, 10 аудио эсвэл видео |
| 24 цагийн нийт дуудлага | 200 × идэвхтэй харилцсан хэрэглэгчийн тоо |
| Conversations API | секундэд 2 дуудлага |

- Үйлдвэрлэгч, загвар, он 13-аас олон. Түгээмэл 12-ыг нь ба "Бусад" гэсэн сонголтыг харуул. Бусдыг бичүүлж аваад сайтын жагсаалттай тулга. [Дүгнэлт]
- Quick reply дараагийн мессежийн дараа алга болдог. Чухал үйлдэлд товч (button template) ашигла. [Баримт]

### 5.8 Get Started ба цэс [Баримт]

```http
POST /v27.0/me/messenger_profile
```
```json
{
  "get_started": { "payload": "GET_STARTED" },
  "greeting": [{ "locale": "default", "text": "Машинаа чатаар зарж болно" }],
  "persistent_menu": [{
    "locale": "default",
    "composer_input_disabled": false,
    "call_to_actions": [
      { "type": "postback", "title": "Зар нэмэх", "payload": "NEW_LISTING" },
      { "type": "postback", "title": "Миний зарууд", "payload": "MY_LISTINGS" },
      { "type": "web_url", "title": "Сайт нээх", "url": "https://DOMAIN" }
    ]
  }]
}
```
Page бүрт 10 минутад 10 дуудлага. Цэс ажиллахад Get Started ба `default` locale заавал хэрэгтэй. Development mode-д зөвхөн үүрэгтэй хүнд харагдана.

### 5.9 `m.me` линк [Баримт]

`https://m.me/{PAGE_USERNAME}?ref=new_listing`

- `ref` дотор үсэг, тоо, `-`, `_`, `=` ашиглана.
- Шинэ яриа бол `ref` нь `messaging_postbacks` дотор, хуучин яриа бол `messaging_referrals` дотор ирнэ. **Хоёуланг нь боловсруул.**
- Зарим Android хэрэглэгчид ажиллахгүй байж болно.
- Сайт дээрх "Messenger-ээр зар нэмэх" товчинд энэ линкийг тавь. [Дүгнэлт]

### 5.10 24 цагийн дүрэм

- Хэрэглэгчийн сүүлийн мессежээс хойш 24 цагт чөлөөтэй хариулна. Дараа нь `10/2018278` алдаа өгнө. [Баримт]
- `HUMAN_AGENT` tag (7 хоног) зөвхөн хүн өөрөө хариулахад зориулагдсан. Тусдаа App Review шаардана. Бот ашиглаж болохгүй. [Баримт]
- 24 цагаас хойш utility template ашиглаж болох ч Монголд нээлттэй эсэх тодорхойгүй. [Баталгаажаагүй]
- **Санал:** VIP тайлан, хугацаа дуусах мэдэгдлийг сайт ба имэйлээр явуул. [Дүгнэлт]

### 5.11 Хүн ба бот хоёр зэрэг хариулах [Баримт]

- Handover Protocol зогссон. Одоо **Conversation Routing** ажиллана (хуудас 2026 оны 10-р сард шинэчлэгдсэн).
- Ботын app-ийг **default app** болгоно: `https://www.facebook.com/settings?tab=msgr_conversation_routing`
- Админ Page Inbox-оос хариулбал яриаг Inbox авна. Энэ үед бот хариу өгөхгүй. Анхдагч хугацаа 24 цаг, 7 хоног хүртэл сунгаж болно.
- Яриаг эргүүлж өгөх, авах endpoint: `pass_thread_control`, `take_thread_control`, `release_thread_control`, `GET /{PAGE_ID}/thread_owner`.
- Page Inbox-ийн app ID хоёр хуудсанд өөр бичигдсэн (`263902037430900` ба `26390203743090`). Аль нэгэнд нь алдаа байгаа бололтой. Кодонд бүү бэхэл. Оронд нь echo-ийн `app_id` манай app ID-тай ижил эсэхийг шалга. [Баталгаажаагүй / Дүгнэлт]

### 5.12 Зарыг эзэмших (claim) ба Google нэвтрэлт

**Асуудал:** Google 2021-09-30-аас хойш апп доторх хөтчөөс (embedded webview) нэвтрэхийг хориглодог, `disallowed_useragent` алдаа өгдөг. [Баримт: Google] Messenger-ийн товч ба Facebook зарын линк апп доторх хөтчид нээгддэг. Тэнд Google нэвтрэлт унасан тухай гуравдагч мэдээлэл олон. Messenger-ийн хувьд албан ёсоор батлаагүй. [Гуравдагч]

**Санал [Дүгнэлт]:**
1. Нийтлэхэд `https://DOMAIN/claim/{TOKEN}` үүсгэнэ. Token санамсаргүй, нэг удаагийн, 72 цаг хүчинтэй. Санд зөвхөн hash-ийг нь хадгална.
2. Claim хуудас апп доторх хөтчийг таньж (user agent-ийн `FBAN`, `FBAV`), "Chrome эсвэл Safari-д нээнэ үү" гэсэн заавар, линк хуулах товч харуулна. Таних нь зөвхөн туслах шинж, найдвартай биш.
3. Token URL дотор байх тул өөр хөтчид нээхэд ч ажиллана.
4. Нөөц: имэйл рүү нэг удаагийн код. `user_email` quick reply-оор имэйлийг чатаас авч болно.
5. Эзэмшээгүй зарыг 7 хоногийн дараа нуух, нэг PSID-аас орох зарын тоог хязгаарлах нь спамаас хамгаална.

**Messenger-ийн Account Linking:** зөвхөн iOS, Android дээр, Log In товчоор ажилладаг. Claim линк энгийн бөгөөд хангалттай. [Баримт / Дүгнэлт]

### 5.13 Дүрэм: бот гэдгээ хэлэх, өгөгдөл устгах [Баримт]

- Хууль шаарддаг газарт автомат бот гэдгээ хэлэх ёстой. Бүх газарт зөвлөдөг. Эхний мессежид "Би автомат туслах" гэж бич.
- Бот аливаа мессежид 30 секундэд хариулах ёстой. Ойлгохгүй бол "Ойлгосонгүй" гэсэн хариу, цэс гарга.
- "Болих", "зогсоо" гэвэл шууд зогсоно.
- Чатаар картын дугаар, дансны дугаар асуухыг хориглоно. **VIP төлбөрийг зөвхөн сайт дээр ав.**
- Page дээр холбоо барих мэдээлэл (хаяг, имэйл эсвэл утас) байх ёстой.
- Дүрэм зөрчсөн мэдэгдэл ирвэл 7 хоногт засна.
- Өгөгдөл устгах callback нь `signed_request` хүлээж аваад `{"url": "https://DOMAIN/deletion/CODE", "confirmation_code": "CODE"}` буцаана. Эсвэл зааврын URL өгч болно.
- Platform Terms (2026-02-03): хэрэггүй болсон өгөгдлийг устгана. Өгөгдөл боловсруулдаг үйлчилгээ үзүүлэгчтэй бичгээр гэрээтэй байна. Чатын текстийг AI үйлчилгээнд илгээвэл энэ хамаарна.
- Хэрэглэгчийн нэр, зураг авах: `GET /v27.0/{PSID}?fields=id,name,first_name,last_name,profile_pic`. Advanced Access (`Business Asset User Profile Access`) хэрэгтэй. `locale`, `timezone`, `gender` нь тус бүр өөр эрх шаардана: `pages_user_locale`, `pages_user_timezone`, `pages_user_gender`.
- Эрх хүрэхгүй бол алдаа биш, **хоосон объект** ирнэ. Утасны дугаараар бүртгүүлсэн хүнд `2018218` алдаа өгнө. Имэйл, утас энэ замаар ирдэггүй.
- Эхний хувилбарт нэрийг нь чатаар асуугаад авах нь хялбар. [Дүгнэлт]

### 5.14 Ярианы дараалал [Дүгнэлт]

`Эхлэх → Зураг → Үйлдвэрлэгч → Загвар → Он → Үнэ → Гүйлт → Байршил → Утас → Шалгах → Нийтлэх → Эзэмших`

- Алхам бүрийг санд хадгал. Хүн дундаас нь орхиод буцаж ирвэл үргэлжлүүлнэ.
- Зураг хэд хэдээр ирдэг. "Зураг дууссан" товчоор дараагийн алхам руу шилж.
- Нэг мессежид бүх мэдээлэл бичсэн бол (жишээ нь "Приус 30, 2012, 18.5 сая") AI-аар задалж, эцэст нь **заавал** хүнээр батлуул.

### 5.15 Илгээх үеийн алдаа [Баримт]

| Код | Утга | Хийх зүйл |
|---|---|---|
| `200`, `200/2018028` | `pages_messaging` шалгуулаагүй байхад үүрэггүй хүн рүү бичсэн | App Review, Publish-ийг шалгах. Дахин бүү оролд |
| `10/2018278`, `10/2534022` | 24 цагийн хугацаа дууссан | Бүү илгээ. Сайт, имэйлээр мэдэгд |
| `551`, `551/1545041`, `200/1545041` | Хүн мессеж хүлээж авахгүй байна, эсвэл Page-ийг хориглосон | Дахин бүү оролд, яриаг хаах |
| `4`, `613`, `613/2534040` | Хэт олон дуудлага | Хүлээгээд дараалалд оруулах |
| `613/2018338` | Залхаамаар эсвэл зүй бус гэж үзэгдэх илгээлт | Илгээлтийг шууд багасгах, админд мэдэгдэх |
| `190` | Token хүчингүй | Page token-ийг шинэчлэх, админд мэдэгдэх |
| `100` | Параметр буруу, эсвэл хаагдсан tag | Кодыг засах |

**Эх сурвалж:**
[webhooks](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks.md),
[Graph webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started),
[messages event](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks/webhook-events/messages.md),
[postbacks](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/messaging_postbacks/),
[referrals](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/messaging_referrals/),
[echoes](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/message-echoes/),
[send messages](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages.md),
[Send API reference](https://developers.facebook.com/docs/messenger-platform/reference/send-api/) (хуудас автомат уншилтад хоосон ирсэн, хайлтын товчлолоос уншсан),
[товчнууд](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/buttons.md),
[хурдны хязгаар](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview/rate-limiting.md),
[хэрэглэгчийн профайл](https://developers.facebook.com/documentation/business-messaging/messenger-platform/identity/user-profile.md),
[quick replies](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/quick-replies.md),
[button template](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/template/button.md),
[generic template](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/template/generic.md),
[persistent menu](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/persistent-menu.md),
[profile API](https://developers.facebook.com/documentation/business-messaging/messenger-platform/reference/messenger-profile-api.md),
[m.me](https://developers.facebook.com/documentation/business-messaging/messenger-platform/discovery/m-me-links.md),
[conversation routing](https://developers.facebook.com/documentation/business-messaging/messenger-platform/conversation-routing.md),
[account linking](https://developers.facebook.com/documentation/business-messaging/messenger-platform/identity/account-linking.md),
[utility messages](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/utility-messages),
[policy](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy),
[error codes](https://developers.facebook.com/docs/messenger-platform/error-codes/),
[data deletion](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback),
[Platform Terms](https://developers.facebook.com/terms/dfc_platform_terms/),
[Google OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies),
[Google-ийн webview хориг](https://developers.googleblog.com/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/)

---

## 6. Локал дээр турших (E)

### 6.1 Гурван горим [Дүгнэлт]

| Горим | Юу хийх | Мөнгө |
|---|---|---|
| `mock` (анхдагч) | Сүлжээ рүү гарахгүй. Хуурамч ID, төлөв, тайлан буцаана | Зарцуулахгүй |
| `validate` | Marketing API-г `validate_only`-той дуудна | Зарцуулахгүй |
| `live` | Бодитоор үүсгэнэ, эхлээд `PAUSED` | Идэвхжүүлсний дараа зарцуулна |

Локал дээр анхдагч горим `mock` байх ёстой. `live` руу зөвхөн тохиргоогоор, санаатайгаар шилжинэ.

### 6.2 Зар үүсгэхгүйгээр шалгах [Баримт]

- Дуудлагад `"execution_options": ["validate_only"]` нэм. Зөв бол `{ "success": true }` буцаана, юу ч үүсгэхгүй.
- `["validate_only", "synchronous_ad_review"]` нь зарын текст, зургийн дүрмийг бас шалгана.
- Хязгаар: ad set шалгахад бодит `campaign_id` хэрэгтэй. Тиймээс нэг `PAUSED` туршилтын campaign үүсгээд ашигла. [Дүгнэлт]
- `PAUSED` объект мөнгө зарцуулахгүй.

### 6.3 Sandbox зарын данс

- App бүрт нэг. Төлбөрийн хэрэгсэлгүй, зар хүнд харагдахгүй. Зөвхөн API-аар ажиллана, Ads Manager-аас удирдахгүй. Insights API ажиллахгүй. [Баримт, 2023-06-21-ний блог]
- Үүсгэх зам: App Dashboard → Quickstart → Create an Ad Campaign → Create Sandbox Ad Account → Generate Access Token (token 2 сар хүчинтэй). [Баримт]
- **Хуудсууд зөрсөн хэвээр [Баталгаажаагүй]:** Best practices хуудас sandbox-д ad ба creative үүсгэж болохгүй, бэлэн ID ашигла гэсэн. Use cases хуудас үүсгэсэн зар зүгээр л явахгүй, хуурамч тайлан гаргаж болно гэсэн.
- Тиймээс sandbox-д бүү найд. Гол арга нь `mock` ба `validate_only`. [Дүгнэлт]

### 6.4 Webhook-ийг нийтийн URL-гүйгээр турших

Гарын үсэгтэй туршилтын хүсэлтийг өөрөө localhost руу илгээнэ. Meta-ийн баримтад ийм curl жишээ бий. [Баримт] Доорх командыг ажиллуулж шалгаагүй:

```bash
SIG=$(openssl dgst -sha256 -hmac "$META_APP_SECRET" -r sample.json | cut -d' ' -f1)
curl -X POST http://localhost:3000/api/webhooks/messenger \
  -H "Content-Type: application/json" \
  -H "X-Hub-Signature-256: sha256=$SIG" \
  --data-binary @sample.json
```

Турших тохиолдлууд: зөв гарын үсэг, буруу гарын үсэг, ижил `mid` хоёр удаа, 5 зураг нэг мессежид, sticker, `is_echo`, шинэ ба хуучин ярианы `ref`.

Бодит Messenger-тэй холбохдоо tunnel (жишээ нь ngrok) хэрэгтэй, мөн app Publish хийгдсэн байх ёстой (4.3). App Dashboard-ын Webhooks хэсгийн Test товч жишээ өгөгдөл илгээдэг. [Баримт]

### 6.5 Локал дээр ажиллахгүй зүйлс

- `picture`, `url`, `link` талбарт localhost хаяг. Зургийг `source` эсвэл `adimages`-ээр илгээнэ.
- App development mode-д байхад creative үүсгэх (`1885183`).
- Development mode-д тавьсан постыг олон нийт харахгүй.

**Эх сурвалж:**
[ads reference](https://developers.facebook.com/docs/marketing-api/reference/ad-account/ads/),
[sandbox блог 2023-06-21](https://developers.secure.facebook.com/blog/post/2023/06/21/marketing-api-sandbox-capability-now-re-enabled),
[best practices](https://developers.facebook.com/documentation/ads-commerce/marketing-api/best-practices.md),
[Marketing API use cases](https://developers.facebook.com/documentation/development/create-an-app/marketing-api-use-cases.md),
[webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks/)

---

## 7. Дүрэм ба практик эрсдэл (F)

### 7.1 Нэг дансанд олон сурталчлагч (хамгийн чухал)

- **Developer Policy 10.5** (2026-12-01-нд шинэчлэгдсэн): өөр өөр эцсийн сурталчлагчийг нэг зарын дансанд холихыг хориглоно. Meta бичгээр зөвшөөрсөн, эсвэл `vendor_id`, `brand` талбарыг каталог эсвэл Pixel-ийн өгөгдөлд хэрэгжүүлсэн бол болно. [Баримт]
- "Эцсийн сурталчлагч" гэдгийг тодорхойлоогүй. Манайх шиг зарын сайтын тухай бичээгүй. [Баталгаажаагүй]
- Манай тайлбар: платформ **өөрийн** сайтын хуудсыг сурталчилж байна. Гэхдээ худалдагч мөнгө төлж байгаа тул Meta өөрөөр үзэж болно. [Дүгнэлт]
- **Хийх зүйл:** эзэмшигч Meta Support-оос бичгээр лавлана (9-р хэсгийн 11-р алхам). Pixel нэмэх үед худалдагчийн ID-г `vendor_id` болгож илгээнэ. Бусдын тайланг өөр худалдагчид хэзээ ч бүү харуул (10.7).

### 7.2 Зардлын ил тод байдал

- **Developer Policy 10.6**, 2027-02-03-аас: сурталчлагч асуувал Meta-д төлсөн бодит зардал, шимтгэлийн бүтэц, тохиргоо, тайланг өгнө. [Баримт]
- **Санал:** төлбөрийн хуудсанд "Facebook-д зарцуулах дүн" ба "Платформын шимтгэл"-ийг тусад нь харуул. Тайланд бодит USD зардал, хэрэглэсэн ханшийг харуул. [Дүгнэлт]
- Худалдагч Meta-ийн зарын нөхцөлийг хүлээн зөвшөөрөх ёстой (10.8). VIP авахад тэмдэглэх нүд нэм. [Баримт / Дүгнэлт]

### 7.3 Сурталчлагчийн баталгаажуулалт

- Meta 2026 оны эцэс гэхэд зарын орлогын 90%-ийг баталгаажсан сурталчлагчаас авах зорилготой. [Meta мэдээ, 2026-03-11]
- 2026 оны 11-р сараас баталгаажаагүй данс шинэ зар явуулж чадахгүй болсон гэж хэрэглэгчид мэдээлсэн. API-аар үүсгэсэн зард бас хамаарна. Монголд хамаарах эсэх тодорхойгүй. [Гуравдагч / Баталгаажаагүй]
- **Хийх зүйл:** эзэмшигч код бичиж дуусахаас өмнө баталгаажуулалтаа эхлүүлнэ.

### 7.4 Машины зар

- Зарын дүрэмд машин зарахыг хориглосон заалт олдоогүй. Ерөнхий дүрэм үйлчилнэ: худал мэдээлэлгүй, зар ба очих хуудас таарсан, хүний хувийн шинжийг дурдаагүй. [Баримт]
- 2023-01-30-аас бизнес Page Marketplace-д машины зар үүсгэж чадахгүй болсон. Marketplace-д зар нэмэх нээлттэй API олдоогүй. Тиймээс Marketplace-ийг төлөвлөгөөнд бүү оруул. [Баримт / Баталгаажаагүй]
- Facebook-д машины каталогийн тусгай зар (Automotive ads) бий. Монголд нээлттэй эсэх тодорхойгүй. Дараагийн шатанд судалж болно. [Баталгаажаагүй]

### 7.5 Page-ийн чанар ба спам

- Хэт олон давтамжтай нийтлэлийг гараар ч, автоматаар ч хориглодог. Давтагдсан агуулга нь спамын шинж. [Баримт]
- Зарын линк амласнаасаа өөр хуудас руу хүргэвэл зөрчил. [Баримт] Машин зарагдсан бол 404 биш, "зарагдсан" гэсэн хуудас ба ижил төстэй машин харуул. [Дүгнэлт]
- **Санал:** өдөрт 5–10-аас олон VIP пост бүү тавь. Энэ тоо миний таамаг, Meta тодорхой тоо зарлаагүй. [Дүгнэлт]

### 7.6 Татгалзсан зар ба буцаан олголт

- Meta үлдэгдлийг ихэвчлэн буцаадаггүй. Зогсоосны дараа зар 24 цаг хүртэл явж, төлбөр гарч болно. [Баримт, Self-Serve Ad Terms 2025-08-22]
- **Санал болгож буй журам [Дүгнэлт]:**
  - Зар эхлэхээс өмнө татгалзсан бол зарын төсвийг бүтнээр буцаана.
  - Явж байгаад зогссон бол `төлсөн төсөв − бодит зардал`-ыг буцаана.
  - Буцаалтыг зогсооноос 2 хоногийн дараа, тоо тогтворжсоны дараа бодно.
  - Мөнгө буцаахыг систем автоматаар хийхгүй. Админ баталгаажуулна.

### 7.7 Зардал хэтрэхээс хамгаалах

1. Ad set дээр `lifetime_budget` ба `end_time`.
2. Зарын дансны нийт хязгаар (Ads Manager-ийн account spending limit).
3. Манай систем дээр нэг boost ба нэг өдрийн дээд хязгаар.
4. Шинэ данс Meta-ийн автомат өдрийн хязгаартай байж болно, $25–250 гэж блогуудад бичсэн. [Баталгаажаагүй]

### 7.8 Төлбөр ба татвар

- Монголд ямар карт ажиллахыг албан ёсны хуудаснаас уншиж чадаагүй. Хайлтын үр дүнд Visa, Mastercard, American Express гэж байсан. Ads Manager дээр шалгана. [Баталгаажаагүй]
- Гадаадын цахим үйлчилгээний 10% НӨАТ-ыг Монголын худалдан авагч тооцож төлөх ёстой гэж хуулийн фирмийн 2026-07-13-ны нийтлэлд бичсэн. Нягтлангаасаа заавал асуу. [Гуравдагч]

### 7.9 Монгол дахь зарын үнэ

**Найдвартай эх сурвалж олдоогүй.** CPM, CPC-ийн албан тоо алга. Гадаад харьцуулалт: Филиппин CPM $3.40 (2026-07), дэлхийн дундаж CPC ойролцоогоор $1.08. [Гуравдагч] Эдгээрийг Монголд шууд бүү хэрэглэ. **Худалдагчид үзэлт, дарсан тоог бүү амла.** 3–5 туршилтын зараас өөрсдийн дундажийг гарга. [Дүгнэлт]

**Эх сурвалж:**
[Developer Policies](https://developers.facebook.com/devpolicy/),
[тусдаа зарын данс](https://developers.facebook.com/documentation/development/terms-and-policies/separate-ad-accounts.md),
[ил тод байдлын зарлал, 2026-04-28](https://developers.facebook.com/blog/post/2026/04/28/updating-our-transparency-requirements-for-ad-buying-solutions/),
[Self-Serve Ad Terms](https://www.facebook.com/legal/self_service_ads_terms),
[Commercial Terms](https://www.facebook.com/legal/commercial_terms),
[Advertising Standards](https://transparency.meta.com/policies/ad-standards/),
[спамын дүрэм](https://transparency.meta.com/policies/community-standards/spam/),
[PPC Land: advertiser verification](https://ppc.land/advertiser-verification/),
[GRATA: НӨАТ](https://gratanet.com/publications/specifics-of-taxation-of-electronic-services-in-mongolia?region=mongolia),
[Superads CPC](https://www.superads.ai/facebook-ads-costs/cpc-cost-per-click)

---

## 8. Системд санал болгох бүтэц [Дүгнэлт]

**Boost-ийн төлөв**

| Төлөв | Утга | Дараагийн алхам |
|---|---|---|
| `paid` | Худалдагч төлсөн | Page пост тавих |
| `posted` | Пост тавигдсан | Campaign, ad set, creative, ad үүсгэх |
| `in_review` | Бүгд `PAUSED`, Meta шалгаж байна | 15 минут тутам төлөв унших |
| `running` | Идэвхтэй | 30 минут тутам тайлан унших |
| `finished` | Хугацаа дууссан | 2–3 хоногийн дараа эцсийн тайлан |
| `rejected` | Татгалзсан | Шалтгааныг харуулах, засах эсвэл буцаан олгох |
| `failed` | API эсвэл дансны алдаа | Админд мэдэгдэх |
| `stopped` | Машин зарагдсан, эсвэл хүн зогсоосон | Үлдэгдэл бодох |

**Хадгалах талбарууд:** `page_post_id`, `photo_ids`, `campaign_id`, `adset_id`, `creative_id`, `ad_id`, алхам бүрийн idempotency key, `paid_mnt`, `fee_mnt`, `ad_budget_mnt`, `usd_mnt_rate`, `budget_cents`, `starts_at`, `ends_at`, сүүлийн тайлан ба түүний огноо, сүүлийн алдаа (`code`, `subcode`, `fbtrace_id`).

**Зарчим:** алхам бүрийн дараа ID-г шууд хадгал. Дундаас нь унавал эхнээс нь биш, зогссон алхмаас үргэлжлүүл. Page пост унасан ч төлбөртэй зар явж чадна, учир нь B арга постоос хамаарахгүй.

**Орчны хувьсагч:** `META_MODE`, `META_GRAPH_VERSION`, `META_APP_ID`, `META_APP_SECRET`, `META_SYSTEM_USER_TOKEN`, `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`, `META_WEBHOOK_VERIFY_TOKEN`.

---

## 9. Эзэмшигчийн хийх алхмууд

Эдгээрийг **эзэмшигч өөрөө** хийнэ: бүртгэл үүсгэх, карт оруулах, нөхцөл зөвшөөрөх, бичиг баримт илгээх. Meta цэсийн нэрээ байнга өөрчилдөг. Одоор (*) тэмдэглэсэн нэрсийг албан ёсны баримтаар шалгаагүй, бага зэрэг өөр байж магадгүй.

### Бэлтгэх зүйлс
- [ ] Компанийн улсын бүртгэлийн гэрчилгээ. Нэр, хаяг нь Meta дээр бичихтэй яг ижил байна
- [ ] Хаяг эсвэл утас баталсан баримт (нэмэлт)
- [ ] Домэйн дээрх имэйл хаяг, ажиллаж байгаа сайт
- [ ] Гадаад гүйлгээ нээлттэй банкны карт
- [ ] Сайт дээр "Нууцлалын бодлого" ба "Өгөгдөл устгах" хуудас
- [ ] App-ийн дүрс зураг (1024×1024*)

### 1. Business portfolio
- [ ] [business.facebook.com](https://business.facebook.com) дээр portfolio үүсгэх, эсвэл байгааг ашиглах
- [ ] Бүх админд хоёр шатлалт нэвтрэлт асаах

### 2. Facebook Page
- [ ] Business settings → Accounts → Pages* хэсэгт Page-ээ нэмэх
- [ ] Page дээр хаяг, утас, имэйл, вэбсайтаа бөглөх

### 3. Баталгаажуулалт (хамгийн түрүүнд эхлүүл, хугацаа ордог)
- [ ] App Dashboard → Settings → Basic → Verification, эсвэл Business settings → Security Center* хэсгээс **Business Verification** эхлүүлэх
- [ ] Meta Business Suite-ийн "Authorizations and verifications" хэсэгт **advertiser verification** шаардаж байгаа эсэхийг шалгах

### 4. Зарын данс
- [ ] Business settings → Accounts → Ad accounts* → шинэ данс үүсгэх
- [ ] **Валют: USD.** Цагийн бүс: Ulaanbaatar. Дараа нь солиход төвөгтэй тул анхааралтай сонго
- [ ] Billing & payments* хэсэгт карт нэмэх
- [ ] **Account spending limit** тавих. Эхэндээ $50 хангалттай
- [ ] Дансны дугаарыг тэмдэглэх

### 5. Developer app
- [ ] [developers.facebook.com](https://developers.facebook.com) дээр бүртгүүлж app үүсгэх
- [ ] Use case: **Messenger** ба **Create & manage ads with Marketing API**
- [ ] App-ийг portfolio-той холбох
- [ ] Settings → Basic: дүрс, ангилал, Privacy Policy URL, өгөгдөл устгах URL бөглөх
- [ ] Settings → Advanced → Security → **Require App Secret** асаах

### 6. System user ба token
- [ ] Business settings → System users → шинэ system user үүсгэх
- [ ] Гурван зүйл оноох: app (удирдах), Page (бүрэн эрх), зарын данс (campaign удирдах)
- [ ] Generate token: app-аа сонгох, 60 хоног эсвэл хугацаагүйг сонгох, 4.2-ын permission-уудыг тэмдэглэх
- [ ] Token **ганц удаа** харагдана. Шууд серверийн `.env` файлд хийх. **Чат, имэйлээр бүү илгээ**

### 7. Messenger
- [ ] App Dashboard → Messenger API Setup → **Configure webhooks**: Callback URL ба Verify token оруулах
- [ ] **Generate access tokens** → Page-ээ холбох → **Add Subscriptions** (5.5-ын талбарууд)
- [ ] [Conversation routing](https://www.facebook.com/settings?tab=msgr_conversation_routing) хуудсанд манай app-ийг **default app** болгох

### 8. Туршилт
- [ ] App-ийг **Publish** хийх. Webhook авах, зарын creative үүсгэхэд энэ хэрэгтэй. App Review шаардахгүй
- [ ] Багийн 2–3 хүнд app дээр Tester үүрэг өгөх
- [ ] Чатаар нэг зар нэмж, эзэмшиж үзэх (iPhone ба Android дээр)
- [ ] Нэг машинаар **$5-ийн, 2 хоногийн бодит туршилт** хийж, тайлангийн тоог Ads Manager-тай тулгах

### 9. App Review
- [ ] `pages_messaging`-д Advanced Access хүсэх. `business_management` нь түүний урьдчилсан нөхцөл гэдгийг тайлбарт бичих
- [ ] Дэлгэцийн бичлэг: чат эхлэх → зураг илгээх → батлах → сайтад зар гарах → зарыг устгах
- [ ] Батлагдсаны дараа Messenger-ийг олон нийтэд нээх

### 10. Нэмэлт (дараа хийж болно)
- [ ] Домэйнээ баталгаажуулах
- [ ] Meta Pixel суулгах, `vendor_id` илгээх
- [ ] Instagram данс холбох
- [ ] Сард 8-аас олон линктэй пост хэрэгтэй бол Meta One багц

### 11. Meta-аас лавлах асуулт
Business Support Home-оор илгээх загвар:

> We run a car classifieds website. Sellers pay us to promote their listing. We run the ads from our own Page and our own ad account, and every ad links to a listing page on our own website. Does Developer Policy 10.5 treat each seller as a separate end advertiser? If yes, may we use one ad account by sending `vendor_id` with our Pixel events, or do you need to approve this in writing?

### Хөгжүүлэгчид өгөх зүйлс

| Чатаар өгч болно | Зөвхөн серверийн `.env`-д |
|---|---|
| Page ID, Ad account ID, App ID | App Secret, System user token, Page token, Webhook verify token |

---

## 10. Баталгаажаагүй зүйлсийн жагсаалт

| Асуулт | Яаж шалгах вэ |
|---|---|
| Өөрийн Page-ийн олон нийтийн мессежид App Review заавал уу | Publish хийсний дараа үүрэггүй хүнээр бичүүлж үзэх |
| Худалдагч "эцсийн сурталчлагч" мөн үү (Policy 10.5) | Meta-аас бичгээр лавлах |
| `vendor_id`-г Pixel-д яг хаана бичих | Meta-аас лавлах |
| Линкийн сарын хязгаар API постод хэрхэн үйлчлэх | Page дээр туршиж үзэх |
| `m.me` линк хязгаарт тоологдох эсэх | Page дээр туршиж үзэх |
| Advertiser verification Монголд шаардах эсэх | Business Suite дээр харах |
| Монголд ажиллах карт, төлбөрийн хэлбэр | Ads Manager дээр карт нэмж үзэх |
| НӨАТ, татвар | Нягтлангаас асуух |
| Улаанбаатарын `key` | Token авсны дараа `search` дуудах |
| `destination_type: WEBSITE` + `OUTCOME_TRAFFIC` | `validate_only` дуудах |
| Development mode-д үүрэгтэй хүний чат webhook-оор ирдэг эсэх | Publish хийхээс өмнө нэг мессеж бичиж үзэх |
| Marketing API-г бодитоор ашиглахад App Review заавал уу | Meta Support-оос лавлах |
| Campaign, ad set зогссон үед зар шалгагддаг эсэх | $5-ийн туршилтын үед `effective_status`-ыг ажиглах |
| Татгалзсан шалтгааны талбар `ad_review_feedback` уу, `review_feedback` үү | Token авсны дараа тус бүрээр нь GET дуудаж үзэх |
| Ads webhook-ийн access түвшин | `subscriptions`, `subscribed_apps` дуудаж үзэх |
| Insights-ийн тоо мөр үү, тоо юу; `spend`-ийн нэгж | $5-ийн туршилтын хариуг Ads Manager-тай тулгах |
| Монгол данс доод төсвийн 2 дахин жагсаалтад байгаа эсэх | `GET /act_{ID}/minimum_budgets` дуудах |
| Sandbox-д creative, ad үүсгэх | Туршиж үзэх |
| Messenger дотор Google нэвтрэлт унах эсэх | iPhone, Android дээр туршиж үзэх |
| Messenger зургийн URL-ийн хугацаа | Ирмэгц татаж авбал асуудалгүй |
| Utility message Монголд ажиллах эсэх | App Dashboard дээр харах |
| Монголын CPM, CPC | Өөрсдийн туршилтаас хэмжих |
| Төгрөгөөр төлөх албан ёсны суваг одоо байгаа эсэх | Meta Support-оос лавлах |

---

## 11. Эх сурвалжийн тухай

- Ихэнх хуудсыг 2026-12-23-нд уншсан. Ads webhook, Insights-ийн алдаа, Marketing API-ийн алдааны жагсаалт, `ad_review_feedback`, system user-ийн хуудсыг 2026-12-24-нд уншсан. Meta-ийн reference хуудсуудын зарим жишээ v24.0 эсвэл v25.0 гэж бичигдсэн хэвээр байна. Бид v27.0 ашиглана.
- Автомат уншилтад нээгдээгүй: Meta Business Help Center-ийн ихэнх хуудас (зөвхөн гарчиг ирсэн), Messenger Send API reference (агуулгагүй ирсэн), Jon Loomer, Benzinga. Эдгээрийг тойрч оролдоогүй. Хайлтын товчлолоос авсан зүйлийг тэгж тэмдэглэсэн.
- Meta баримтаа байнга шинэчилдэг. Бодит мөнгөөр эхлэхийн өмнөх өдөр 1.2, 2.4, 7.1-ийг дахин шалга.
