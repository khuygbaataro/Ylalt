import { principalFor } from './loan';
import { carByWord, findCars, findCarSpans, makeOnly, typicalOf, type CarMatch } from './cars';
import { carKey, emptyFilters, type Filters } from './filters';
import { formatMileage, formatPrice } from './format';
import { replacePhones } from './phone';
import type {
  Body, BodyGroup, Color, Drive, Feature, Fuel, Gearbox, Leasing, PlateRegion, PlateStatus, Sort,
  Steering,
} from './options';
import { AIMAGS, DISTRICTS, UB } from './places';
import { keyword, matches, tokenize, type Keyword, type Token } from './text';

/**
 * Хүний энгийн бичсэнийг ойлгох хэсэг. AI түлхүүргүй үед ч хайлт, зөвлөх,
 * Messenger бот үүгээр ажиллана.
 *
 *  understandSearch("30 саяас доош приус 41, өвөл асдаг") → шүүлтүүр + хэрэглээ
 *  understandAd("Приус 41, 2012/2026, 23.8 сая, 99112233") → зарын талбарууд
 */

// ---------------------------------------------------------------------------
// Үгийн сан
// ---------------------------------------------------------------------------

type Entry<T> = { value: T; words: Keyword[] };

/** ["white", "цагаан, tsagaan"] гэсэн мөрүүдээс урт хэллэгээ түрүүлж тулгах сан хийнэ. */
function lexicon<T>(rows: [T, string][]): Entry<T>[] {
  return rows
    .flatMap(([value, phrases]) =>
      phrases.split(',').map((p) => ({ value, words: p.trim().split(/\s+/).filter(Boolean).map(keyword) })),
    )
    .filter((e) => e.words.length > 0)
    .sort((a, b) => b.words.length - a.words.length || size(b) - size(a));
}
const size = (e: Entry<unknown>) => e.words.reduce((n, w) => n + w.strict.length, 0);

const FEATURE_WORDS = lexicon<Feature>([
  ['camera_360', '360 камер, 360 градус камер, 4 камер, 360 kamer'],
  ['camera', 'ухрах камер, арын камер, камер, kamer'],
  ['parking_sensor', 'зогсоолын мэдрэгч, парковочный, мэдрэгч, датчик'],
  ['adaptive_cruise', 'зай баригч, радар, radar'],
  ['cruise', 'хурд баригч, круиз контрол, cruise, hurd barigch'],
  ['lane_assist', 'эгнээ сахигч, эгнээ баригч'],
  ['auto_brake', 'автомат тоормос, өөрөө тоормослох'],
  ['keyless', 'түлхүүргүй, пуш старт, push start, товчоор асдаг'],
  ['heated_wheel', 'жолоо халаагч, хүрд халаагч, жолоо халдаг, хүрд халдаг, хүрдээ халаадаг'],
  ['heated_seats', 'суудал хална, халж хөрнө, halj hurnu, суудал халаагч, суудал халдаг, халдаг суудал, суудлаа халаадаг, suudal halaagch'],
  ['cooled_seats', 'суудал хөргөгч, суудал хөрдөг, хөргөдөг суудал'],
  ['leather', 'арьсан суудал, арьсан салон, ширэн суудал, арьсан, савхин, arisan'],
  ['power_seats', 'цахилгаан суудал, гүйдэг суудал'],
  ['sunroof', 'дээврийн цонх, люктэй, люк, лүүктэй, лүүк, панорам, sunroof, moonroof, skylight, дээвэр онгойдог'],
  ['led', 'led гэрэл, лед гэрэл, led!, лед!, 3 салаа гэрэл, 3 салаа, гурван салаа'],
  ['fog', 'манангийн гэрэл, туман, противотуман'],
  ['alloy', 'хөнгөн цагаан обуд, хөнгөн цагаан, литой обуд, литой'],
  ['winter_tires', 'өвлийн дугуй, наклад дугуй, хадаастай дугуй, uvliin dugui'],
  ['remote_start', 'алсын асаалт, алсаас асдаг, алсаас асаагч, сигналаас асдаг, автозапуск'],
  ['webasto', 'вебасто, webasto, хөдөлгүүр халаагч'],
  ['winter_package', 'өвлийн багц, winter package, uvliin bagts'],
  ['android_auto', 'андройд, android, carplay, карплэй'],
  ['power_doors', 'автомат хаалга, цахилгаан хаалга'],
  ['third_row', '3 эгнээ суудал, 3 эгнээ, гурван эгнээ'],
  ['towbar', 'чиргүүлийн дэгээ, фаркоп, форкоп'],
  ['new_battery', 'шинэ батарей, батарей солисон, баттерей шинэ, battery new, шинэ баттерей'],
]);

const COLOR_WORDS = lexicon<Color>([
  ['pearl', 'сувдан цагаан, сувдан, перламутр, suvdan tsagaan'],
  ['light_blue', 'цайвар цэнхэр, цайвар хөх, цэнхэр, tsenher'],
  ['dark_grey', 'хар саарал, аспальтан саарал, аспальт, аспальтан, аспалтан, бараан саарал, har saaral, саарал хар'],
  ['burgundy', 'улаан хүрэн, хүрэн улаан, улаанбаатар хүрэн, үзмэн улаан, хүрэн, huren'],
  ['orange', 'улбар шар, улбаршар, жүржийн шар'],
  ['purple', 'үзмэн ягаан, нил ягаан, ягаан, yagaan'],
  ['white', 'цагаан, tsagaan, cagaan'],
  ['silver', 'мөнгөлөг саарал, мөнгөлөг, мөгөлөг, мөнгөн, mungulug, mongolog'],
  ['gold', 'алтлаг, алтан шаргал, алтан'],
  ['beige', 'шаргал, элсэн шар, цөцгий'],
  ['blue', 'хар хөх, хөх, hoh, huh, hug!'],
  ['green', 'номин ногоон, цэргийн ногоон, цайвар ногоон, ногоон, nogoon'],
  ['red', 'улаан, ulaan'],
  ['brown', 'бор!, bor!, кофен, хүрэн бор'],
  ['yellow', 'шар, shar'],
  ['grey', 'саарал, saaral, үнсэн'],
  ['black', 'хар!, har!, одтой хар'],
]);

const BODY_WORDS = lexicon<BodyGroup>([
  ['jeep', 'жийп, жип, jiip, jip!, suv, жийпэн, паркетник, кроссовер, crossover, том оврын'],
  ['sedan', 'суудлын тэрэг, суудлын машин, суудлын, седан, sedan, suudliin'],
  ['family', 'гэр бүлийн машин, минивэн, минивен, minivan, мини вэн, мини вен, mini van, 7 суудалтай, 8 суудалтай, 7 хүний, 8 хүний'],
  ['small', 'жижиг машин, жижиг оврын, жижигхэн, жижиг, хэтчбек, хэтчбэк, hatchback, бага оврын, jijig'],
  ['pickup', 'пикап, пикаб, pickup, задгай тэвштэй'],
  ['van', 'микроавтобус, микро автобус, микро, автобус, фургон, van!'],
  ['sport', 'спорт машин, купе, coupe, кабриолет'],
  ['truck', 'ачааны машин, ачааны тэрэг, ачааны, портер, самосвал, achaanii'],
]);

const FUEL_WORDS = lexicon<Fuel>([
  ['plugin', 'хагас цахилгаан, hagas tsahilgaan, phv!, залгадаг хайбрид, цэнэглэдэг хайбрид, плагин, plug in, phev, plugin'],
  ['hybrid', 'хайбрид, хайбирд, хайбрит, гибрид, hybrid, haibrid, hibrid, habrid, hybird, хос хөдөлгүүртэй'],
  ['electric', 'цахилгаан машин, цахилгаан, цэнэглэдэг, электр, electric, ev!, tsahilgaan, батарейгаар явдаг'],
  ['diesel', 'дизель, дизел, дизил, diesel, dizel, dizeli, соляр'],
  ['gas', 'шингэрүүлсэн газ, газ!, gaz!, lpg, газан, газтай, gaztai'],
  ['petrol', 'бензин, benzin, бинзен, binzen, бензин хөдөлгүүртэй, petrol, gasoline'],
]);

const GEARBOX_WORDS = lexicon<Gearbox>([
  ['automatic', 'автомат, automat, аптомат, automatic, avtomat, вариатор, cvt'],
  ['manual', 'механик, mehanik, mihanik, manual, механик араа, гар араа'],
]);

const STEERING_WORDS = lexicon<Steering>([
  ['left', 'зөв хүрд, зөв талдаа, зөв рульт, зөв руль, зөв жолоо, жолоо зөв, хүрд зөв, руль зөв, зүүн хүрд, zuv hurdtei, zov hurd, zuv talaasaa, зүүн талдаа жолоо, left hand'],
  ['right', 'буруу хүрд, буруу талдаа, буруу рульт, буруу руль, буруу жолоо, жолоо буруу, хүрд буруу, руль буруу, баруун хүрд, buruu hurd, баруун талдаа жолоо, right hand'],
]);

const DRIVE_WORDS = lexicon<Drive>([
  ['awd', '4 wd, 4 вд, awd, 4 x 4, 4 х 4, бүх дугуй, дөрвөн дугуй, 4 дугуй, фул тайм, дүүрэн хөтлөгч, дөрвөн дугуй зүтгэдэг, quattro, 4 matic, xdrive, мосттой, mosttoi, 2 мосттой, фүлл тайм, full time, залгаж салгадаг, zalgaj salgadag'],
  ['fwd', 'урд мосттой, урд хөтлөгч, урдаа хөтлөгч, урдаа, урд дугуй, fwd, 2 wd, 2 вд'],
  ['rwd', 'хойд мосттой, ганц мосттой, 1 мосттой, хойд хөтлөгч, хойноо хөтлөгч, хойноо, хойд дугуй, rwd'],
]);

/** «Дархан дугаартай» нь машины байршил биш тул байршлаас өмнө уншина. */
const PLATE_REGION_WORDS = lexicon<PlateRegion>(
  ([
    ['ub', ['хотын', 'hotiin', 'уб', 'ub', 'уб ын', 'ub iin', 'улаанбаатар', 'ulaanbaatar', 'нийслэлийн']],
    ['rural', [
      'орон нутгийн', 'oron nutgiin', 'хөдөө', 'хөдөөгийн', 'hudoo', 'hodoo', 'аймгийн',
      ...AIMAGS.filter((a) => a.value !== UB).flatMap((a) => [a.label, ...(a.aliases ?? [])]),
    ]],
  ] as [PlateRegion, string[]][]).map(([region, names]) => [
    region, names.flatMap((n) => ['дугаартай', 'dugaartai', 'номертой', 'nomertoi'].map((w) => `${n.replaceAll('-', ' ')} ${w}`)).join(','),
  ]),
);

const PLATE_WORDS = lexicon<PlateStatus>([
  ['with_plate', 'дугаартай нь, дугаартай, улсын дугаартай, номертой, nomertoi, nomertoin'],
  ['plate_removed', 'дугаар авсан, дугаараа авсан, дугаараа авч үлдэнэ, номер авсан, nomer avsan'],
  // ОХУ-ын дугаартай машин Монголд бүртгэлгүй.
  ['not_registered', 'орос номертой, oros nomertoi, орос дугаартай, oros dugaartai, дугаар аваагүй, dugaar avaagvi, дугааргүй, dugaargvi, бүртгүүлээгүй'],
  ['zero_mn', '00 гүйлттэй, 00 гүйлт, монголд яваагүй, монголд гүйгээгүй'],
]);

const NO_BARTER = lexicon<boolean>([[true, 'бартергүй, бартер хийхгүй, бартер авахгүй, бартер сонсохгүй, бартер сонирхохгүй, бартер болохгүй, barter hiihgui, barter avahgui, bartergui, солихгүй']]);
const BARTER = lexicon<boolean>([[true, 'бартер, barter, солилцоно, soliltsono, solilcono, солилцъё, солилцох, машин оролцуулж, тэрэг оролцуулж, mashin orolcuulj, машинаар солино, байраар солино, газраар солино, bairaar solino']]);
/** «Бартер хийхгүй» гэдгийг «бартертай» гэж уншихгүй. */
const wantsBarter = (s: Scan): boolean => {
  scan(s, NO_BARTER);
  return scan(s, BARTER).length > 0;
};

/** «Бэлнээр авна» гэдэг нь лизингтэй зарыг хасах шалтгаан биш тул шүүлтүүр болгохгүй. */
type LeasingWord = Leasing | 'any' | 'none' | 'cash';
const LEASING_WORDS = lexicon<LeasingWord>([
  ['none', 'лизинггүй, зээлгүй'],
  ['cash', 'бэлнээр, belneer, бэлэн мөнгөөр, бэлэн мөнгөнд, бэлэн мөнгө, belen mungu'],
  ['own', 'хувь лизинг, хувь лизингтэй, хувийн лизинг, huvi leasing'],
  ['bank', 'банкны лизинг, банкны зээл, банкаар, bankni leasing'],
  ['nbfi', 'ббсб, bbsb, банк бус, bank bus'],
  ['any', 'лизинг, лизингээр, leasing, lizing, зээлээр, зээлтэй, зээл, zeel, zeeleer, урьдчилгаа, uridchilgaa, хуваан төлөх, сарын төлөлт'],
]);

const SORT_WORDS = lexicon<Sort>([
  ['price_asc', 'хамгийн хямд, хямд нь, хямдхан, хямд, hyamd, hymd, хямдаас'],
  ['new', 'сүүлд нэмэгдсэн, шинэ зар, шинээр нэмэгдсэн'],
  ['mileage_asc', 'хамгийн бага гүйлттэй, бага явсан, baga yavsan, бага гүйлттэй, гүйлт бага, гүйлт багатай, хамгийн бага гүйлт, baga guilttei'],
  ['year_desc', 'хамгийн шинэ, шинэхэн, шинэ машин, залуу машин'],
  ['price_desc', 'хамгийн үнэтэй, үнэтэй'],
]);

export type Use =
  | 'winter' | 'economy' | 'country' | 'family' | 'first' | 'taxi' | 'cargo' | 'city' | 'comfort' | 'reliable';

const USE_WORDS = lexicon<Use>([
  ['winter', 'өвөл, өвлийн, хүйтэнд асдаг, хүйтэн, асалт сайн, амархан асдаг, uvul, uvliin, ovol, хүйтэнд'],
  ['economy', 'бензин бага, шатахуун бага, түлш бага, бага зарцуулдаг, зарцуулалт бага, бензин хэмнэдэг, шатахуун хэмнэдэг, хэмнэлттэй, хэмнэлт, хэмнэдэг, benzin baga, hemnelttei, бага иддэг, бензин багатай, шатахуун багатай, эдийн засгийн'],
  ['country', 'хөдөө явах, хөдөөгүүр, хөдөө, говь, бартаат зам, бартаа, замгүй газар, шороон зам, ан агнуур, аялал, аялах, huduu, hudu, hodoo, өндөр машин, даваа, уул'],
  ['family', 'гэр бүл, гэр бүлээрээ, гэр бүлд, хүүхэд, хүүхэдтэй, хүүхдүүд, олон хүн, ger bul, huuhed, huuhedtei, зайтай, өргөн, том салонтой'],
  ['first', 'анхны машин, анх удаа, анхны, шинэ жолооч, сурч байгаа, дөнгөж жолоо барьж, оюутан, anhni, anh udaa'],
  ['taxi', 'такси, taxi, taksi, убикаб, ubcab, хүргэлт, хүргэлтэнд, hurgelt, йүтакси'],
  ['cargo', 'ачаа ачих, ачаа, ачих, ачаатай, бизнес, барилгын, achaa, тээвэр'],
  ['city', 'хот дотор, хотод, хотын, зогсоол, зогсоол олдохгүй, hotod, hot dotor, түгжрэл, ажилдаа явах'],
  ['comfort', 'тансаг, тав тухтай, тухтай, люкс, гоё, хүндтэй, албаны, захирал, tansag'],
  ['reliable', 'эвдрэлгүй, эвдэрдэггүй, найдвартай, бат бөх, удаан унах, эвдрэл бага, сэлбэг олддог, сэлбэг хямд, naidvartai'],
]);

const PLACE_WORDS = lexicon<{ aimag: string; district: string | null }>([
  ...DISTRICTS.map((d): [{ aimag: string; district: string | null }, string] => [
    { aimag: UB, district: d.value },
    [d.label, `${d.label} дүүрэг`, ...(d.aliases ?? []).map((a) => (a.length <= 3 ? `${a}!` : a))].join(','),
  ]),
  ...AIMAGS.map((a): [{ aimag: string; district: string | null }, string] => [
    { aimag: a.value, district: null },
    [a.value === 'tuv' ? 'Төв аймаг' : a.label, `${a.label} аймаг`, ...(a.aliases ?? []).filter((x) => x !== 'хот' && x !== 'tov').map((x) => (x.length <= 3 ? `${x}!` : x))].join(','),
  ]),
]);

// Тооны ард, өмнө ордог үгс.
const words = (list: string): Keyword[] => list.split(/\s+/).map(keyword);
const isOne = (t: Token | undefined, list: Keyword[]): boolean => !!t && list.some((k) => matches(t, k));

const MILLION = words('сая say! сай! sai! sya! сая! million mln m! м!');
/** «28s», «28с» = 28 сая. Prius-ийн «S» гэх мэт хувилбартай андуурахгүйн тулд 3-аас их тоонд л. */
const SHORT_MILLION = words('s!');
const BILLION = words('тэрбум terbum');
const THOUSAND = words('мянга мянган myanga myngan mynga mianga к! k! мян!');
const KM = words('км km километр kilometr kilometer');
const YEAR = words('он! оны! онд! оноос! онтой! онтойг! оных! оныг! онынх! on! ony! onii! ond! onoos! ontoi!');
const LITRE = words('л! l! литр litr liter литрийн');
const CC = words('cc! сс! куб! кубын! cm! см!');
const PERCENT = words('хувь хувийн huvi процент');
const SEAT = words('хүний! хүн! хүнтэй! хүнд! суудалтай suudaltai hunii! hun! hund!');
const MONTH = words('сар сараар сарын sar! saraar');
const AGE = words('жил жилийн jil jiliin настай');
const AGE_CONTEXT = words('насжилт насжилттай нас насны насжилтай');
const CURRENCY = words('төгрөг төг! ₮! tugrug tugrik mnt төгрөгийн');

const MAX_WORDS = words(
  'хүртэл хүртлэх hurtel hvrtel доош дооших доогуур dooshoo doosh дотор dotor багтаан багтаж багтаад багтах! багтаах! багтахаар багтаахаар багтана! bagtaan bagtah! bagtaah! bagtaaj хүрэхгүй хэтрэхгүй хэтрүүлэхгүй илүүгүй өмнөх өмнө umnu болоогүй bologui',
);
const MIN_WORDS = words('дээш deesh дээгүүр хойш хойших hoish илүү iluu гаруй garui');
/** «50 мянгаас бага», «30 саяас хямд», «2015 оноос хуучин»: -аас-ын дараа л ингэж ойлгоно. */
const LESS_WORDS = words('бага baga хямд hyamd hymd хуучин huuchin цөөн');
const MORE_WORDS = words('их ih өндөр undur шинэ shine');
const AROUND_WORDS = words('орчим orchim ойролцоо ойр шахам шахуу тойрон хавьцаа орчмын хавийн');
const MAX_BEFORE = words('ихдээ дээд хамгийн_их under max');
const MIN_BEFORE = words('багадаа доод min');
const FROM = words('аас! ээс! оос! өөс! aas! ees! oos! uus!');
const PRICE_CONTEXT = words('үнэ үнэтэй une! vne! төсөв tusuv мөнгө mungu бюджет budget');
const MONTHLY_CONTEXT = words('сард sard! сарын сардаа төлөлт тулулт tululuh төлөх төлж төлнө');
const DOWN_CONTEXT = words('урьдчилгаа урьдчилгаатай uridchilgaa uridchilgaatai урдчилгаа');
const IMPORT_CONTEXT = words('орж ирсэн орж_ирсэн оржирсэн импорт irsen orj! ирсэн');
const RECENT = words('сая! saya! say! sya! саяхан sayhan sayahan шинээр shineer шинэхэн shinehen дөнгөж dungujuu');
const COME = words('орж! orj! oroj!');
const CAME = words('ирсэн irsen ирээд ireed ирлээ буусан buusan');
const INTERIOR = words('дотор! dotor! салон salon салонтой salontoi salontei дотортой dotortoi суудалтай! suudaltai!');
const INTERIOR_BETWEEN = words('өнгийн ungiin өнгөтэй арьсан arisan савхин ширэн даавуун');
const NO_PLATE = lexicon<boolean>([[true, 'дугааргүй, dugaargui, dugaargvi']]);
/** «механик 80», «105 механик» гэж Land Cruiser-ийг хэлдэг. */
const MANUAL_LAND = /(?:механик|mehanik|mihanik)\s*(60|70|80|100|105)(?![\d.,]|\s*(?:сая|say|s\b|с(?!\p{L})|мян|my|км|km|%))|(?<![\d.,])(60|70|80|100|105)\s*(?:механик|mehanik|mihanik)/iu;
/** «п30», «p41» = Prius 30, Prius 41. */
const SHORT_PRIUS = /(?<![\p{L}\d])[pп](20|30|35|40|41|50|51|52|55|60|61|65)(?![\p{L}\d])/iu;
const NOT_YET = words('болоогүй bologui биш bish');
const NEGOTIABLE = lexicon<boolean>([[true, 'үнэ тохирно, тохирно, tohirno, тохирч, үнэ ярина, yarina, ярилцана, үнэ ярилцана']]);

const STOP = words(
  `машин mashin авто avto тэрэг tereg авмаар авъя авья авах авна avmaar avah avii хайж haij хайна байна байгаа bna bn baina
   baigaa хэрэгтэй heregtei надад nadad би bi нь ni ба болон эсвэл эсвэл esvel бас bas ямар yamar аль ali сонгох songoh
   зөвлө зөвлөж зөвлөөч zuvluuch санал болго болгооч олж өгөөч ugnuu өгнө үү uu юу yu вэ we ve сайн sain байх baih зарна
   зарах zarna зар zar та нар ер нь энэ тэр өнгө өнгийн өнгөтэй ungu ungutei хүрд хүрдтэй хөтлөгч хөтлөгчтэй машинууд
   юм yum шүү даа л ч гэж гэсэн гээд болох боломжтой байвал бол bol дүүрэг дүүрэгт аймаг аймагт хот хотод үнэ үнэтэй дээр
   маш их илүү хүртэл доош дээш орчим төгрөг сая мянга мянган км он оны сар сард жил хүн хүний ажил явах унах унаа унаач
   явсан yavsan хамгийн hamgiin өгөөд авмаар сонсоно олоход тусал туслаач асууя сонирхож сонирхоно hi hello sainuu аас ээс оос өөс гүйлт гүйлттэй гүйсэн асдаг асах иддэг
   хийх хийж төлж чадна чадах насжилт насжилттай хөдөлгүүр хөдөлгүүртэй одоо яг танай манай мэнд өгөөрэй уншина
   таарах taarah тохирох tohiroh ялгаа yalgaa ялгаатай харьцуулах haritsuulah хоёрын hoyriin iin iig`,
);

/** «Солонгос машин» гэвэл тэр орны маркууд. Япон машин олонх нь тул шүүх хэрэггүй, үгийг нь л ойлгоно. */
const ORIGIN_WORDS = lexicon<string[]>([
  [['hyundai', 'kia', 'ssangyong', 'genesis'], 'солонгос, solongos, korean'],
  [['mercedes-benz', 'bmw', 'audi', 'volkswagen', 'porsche'], 'герман, german'],
  [['ford', 'chevrolet', 'jeep', 'gmc', 'ram', 'cadillac', 'tesla', 'lincoln'], 'америк, amerik, american'],
  [['byd', 'gwm', 'haval', 'chery', 'geely', 'jetour', 'changan', 'zeekr', 'li-auto', 'hongqi'], 'хятад, hyatad, chinese'],
  [['uaz', 'lada', 'gaz'], 'орос, oros, russian'],
  [[], 'япон, yapon, japanese'],
]);

// ---------------------------------------------------------------------------
// Скан
// ---------------------------------------------------------------------------

type Scan = {
  text: string;
  tokens: Token[];
  used: boolean[];
  cars: CarMatch[];
};

function start(text: string, kind: 'search' | 'ad'): Scan {
  const { cars, spans } = findCarSpans(text);
  const land = cars.length ? null : text.match(MANUAL_LAND);
  if (land) {
    const no = land[1] ?? land[2];
    const at = land.index! + land[0].indexOf(no);
    cars.push(...findCars(`land cruiser ${no}`));
    spans.push({ start: at, end: at + no.length });
  }
  const prius = cars.length ? null : text.match(SHORT_PRIUS);
  if (prius) {
    cars.push(...findCars(`prius ${prius[1]}`));
    spans.push({ start: prius.index!, end: prius.index! + prius[0].length });
  }
  const tokens = tokenize(text);
  const used = tokens.map((t) => spans.some((s) => t.start < s.end && t.end > s.start));
  // «fit 2014», «виш», «harrier rx хоёрын ялгаа»: маркаа хэлээгүй, энгийн үгтэй адил нэр. Зард бол хамгийн эхнийх нь.
  const named = cars.length;
  if (!named || (kind === 'search' && cars.every((c) => c.model))) {
    const alone = !named && tokens.length === 1;
    for (const [i, t] of tokens.entries()) {
      if (used[i] || (kind === 'ad' && cars.length) || (isOne(t, CC) && tokens[i - 1]?.num != null)) continue;
      const found = carByWord(t.raw, { alone, beside: named > 0 });
      if (!found.length) continue;
      used[i] = true;
      cars.push(...found.filter((c) => !cars.some((x) => x.make === c.make && x.model === c.model)));
    }
  }
  return { text, tokens, used, cars };
}

/** Сангийн хэллэгүүдийг олж, хэрэглэсэн үгийг тэмдэглэнэ. */
function scan<T>(s: Scan, entries: Entry<T>[], keep = false): { value: T; at: number }[] {
  const out: { value: T; at: number }[] = [];
  for (const entry of entries) {
    const n = entry.words.length;
    for (let i = 0; i + n <= s.tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < n && ok; k++) ok = !s.used[i + k] && matches(s.tokens[i + k], entry.words[k]);
      if (!ok) continue;
      out.push({ value: entry.value, at: i });
      if (!keep) for (let k = 0; k < n; k++) s.used[i + k] = true;
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** «хар салонтой цагаан»: хар нь дотор өнгө. Гаднах өнгөтэй андуурахгүйн тулд түрүүлж хасна. */
function dropInterior(s: Scan) {
  for (const { words: phrase } of COLOR_WORDS) {
    for (let i = 0; i + phrase.length <= s.tokens.length; i++) {
      if (!phrase.every((k, x) => !s.used[i + x] && matches(s.tokens[i + x], k))) continue;
      let next = i + phrase.length;
      while (isOne(s.tokens[next], INTERIOR_BETWEEN)) next++;
      const after = isOne(s.tokens[next], INTERIOR) && !/^(?:дотор|dotor)$/.test(s.tokens[next].raw);
      const before = isOne(s.tokens[i - 2], INTERIOR) && s.tokens[i - 1]?.raw === 'нь';
      if (!after && !before) continue;
      for (let x = i; x < i + phrase.length; x++) s.used[x] = true;
      if (next === i + phrase.length && after) s.used[next] = true;
      if (before) s.used[i - 2] = true;
    }
  }
}

/** «сая орж ирсэн» = саяхан ирсэн. Энд «сая» нь мөнгө биш. */
function takeRecent(s: Scan): boolean {
  for (let i = 0; i < s.tokens.length; i++) {
    if (!isOne(s.tokens[i], RECENT)) continue;
    const end = isOne(s.tokens[i + 1], CAME) ? i + 1 : isOne(s.tokens[i + 1], COME) && isOne(s.tokens[i + 2], CAME) ? i + 2 : 0;
    if (!end) continue;
    // «21 сая, орж ирсэн 2024»: өмнө нь үнийн тоо байвал «сая» нь нэгж.
    const before = s.tokens[i - 1];
    if (isOne(s.tokens[i], MILLION) && before?.num != null && !s.used[i - 1] && !isYear(before.num)) continue;
    for (let x = i; x <= end; x++) s.used[x] = true;
    return true;
  }
  return false;
}

const values = <T>(hits: { value: T }[]): T[] => [...new Set(hits.map((h) => h.value))];

type Kind = 'price' | 'year' | 'mileage' | 'engine' | 'percent' | 'seats' | 'months' | 'age' | 'plain';
type Quantity = {
  kind: Kind;
  value: number;
  /** Токены дугаар: [from, to]. */
  from: number;
  to: number;
  dir: 'max' | 'min' | 'around' | null;
  context: 'monthly' | 'down' | 'import' | null;
};

const YEAR_NOW = new Date().getFullYear();
const isYear = (n: number | null): n is number => n !== null && Number.isInteger(n) && n >= 1980 && n <= YEAR_NOW + 1;

function gap(s: Scan, i: number): string {
  const a = s.tokens[i];
  const b = s.tokens[i + 1];
  return a && b ? s.text.slice(a.end, b.start) : a ? s.text.slice(a.end) : '';
}

/** Нэг тоо ба түүний нэгжийг уншина. */
function readQuantity(s: Scan, i: number): Quantity | null {
  const t = s.tokens[i];
  if (t.num === null || s.used[i]) return null;
  const next = s.used[i + 1] ? undefined : s.tokens[i + 1];
  const next2 = s.used[i + 2] ? undefined : s.tokens[i + 2];
  const base = { from: i, dir: null, context: null } as const;
  const n = t.num;
  const q = (kind: Kind, value: number, to = i): Quantity => ({ ...base, kind, value, to });

  if (/^\s*%/.test(gap(s, i)) || isOne(next, PERCENT)) {
    return q('percent', n, isOne(next, PERCENT) ? i + 1 : i);
  }
  if (isOne(next, BILLION)) return q('price', n * 1e9, i + 1);
  if (isOne(next, MILLION) && !isYear(n)) return q('price', n * 1e6, isOne(next2, CURRENCY) ? i + 2 : i + 1);
  if (isOne(next, SHORT_MILLION) && n >= 3 && n < 1000) return q('price', n * 1e6, i + 1);
  if (isOne(next, THOUSAND)) {
    if (isOne(next2, KM)) return q('mileage', n * 1000, i + 2);
    if (isOne(next2, CURRENCY)) return q('price', n * 1000, i + 2);
    // "100к", "120 мянга" → гүйлт; "800 мянга" → сарын төлөлт байж болно.
    return q('mileage', n * 1000, i + 1);
  }
  if (isOne(next, KM)) return q('mileage', n < 1000 && n >= 10 ? n * 1000 : n, i + 1);
  if (isOne(next, LITRE) && n >= 0.6 && n <= 8) return q('engine', Math.round(n * 1000), i + 1);
  if (isOne(next, CC) && n >= 500) return q('engine', n, i + 1);
  if (isOne(next, YEAR)) {
    if (isYear(n)) return q('year', n, i + 1);
    if (Number.isInteger(n) && n >= 0 && n <= 99) {
      const full = n <= (YEAR_NOW % 100) + 1 ? 2000 + n : 1900 + n;
      if (isYear(full)) return q('year', full, i + 1);
    }
  }
  if (isYear(n)) return q('year', n);
  if (isOne(next, SEAT) && n >= 2 && n <= 60) return q('seats', n, i + 1);
  if (isOne(next, MONTH) && n >= 3 && n <= 120) return q('months', n, i + 1);
  if (isOne(next, AGE) && n <= 40) return q('age', n, i + 1);
  if (isOne(next, CURRENCY)) return q('price', n, i + 1);
  if (n >= 1_000_000) return q('price', n);
  // 1.8, 2.5 гэсэн бутархай тоо бол мотор.
  if (/^\d[.,]\d$/.test(t.raw) && n >= 0.6 && n <= 6.9) return q('engine', Math.round(n * 1000));
  if (n >= 10_000) return q('mileage', n);
  return q('plain', n);
}

type Range = { kind: Kind; min: number | null; max: number | null; context: Quantity['context']; said: number };

/** «12/24», «8/13», «12-24», «12 19 онтой» → үйлдвэрлэсэн, орж ирсэн он. */
function yearPair(s: Scan, a: Quantity, b: Quantity, ad: boolean): [number, number] | null {
  if (b.from !== a.to + 1 || a.to !== a.from) return null;
  const between = gap(s, a.to);
  const slash = /^\s*[/\\]\s*$/.test(between);
  const dash = /^\s*[-–—_]\s*$/.test(between);
  if (!slash && !dash && !/^\s+$/.test(between)) return null;
  const full = (q: Quantity) => {
    if (q.kind === 'year') return q.value;
    return q.kind === 'plain' && Number.isInteger(q.value) && q.value <= (YEAR_NOW % 100) + 1 ? 2000 + q.value : null;
  };
  const [made, came] = [full(a), full(b)];
  if (made === null || came === null || made > came) return null;
  if (slash) return [made, came];
  // «2012-2015» нь оны завсар. «12-15» ч мөн адил, харин «12-24» шиг хол зөрүү бол үйлдвэрлэсэн/орж ирсэн он.
  if (a.kind === 'year' || (!ad && came - made < 6)) return null;
  if (dash) return [made, came];
  const next = s.tokens[b.to + 1];
  return a.value >= 5 && (b.kind === 'year' || (s.cars.length > 0 && !isOne(next, [...MAX_WORDS, ...MIN_WORDS, ...AROUND_WORDS]))) ? [made, came] : null;
}

function readNumbers(s: Scan, ad = false): Range[] {
  const list: Quantity[] = [];
  for (let i = 0; i < s.tokens.length; i++) {
    const q = readQuantity(s, i);
    if (!q) continue;
    list.push(q);
    i = q.to;
  }

  const ablative = (q: Quantity) => {
    const last = s.tokens[q.to];
    if (last.num === null && /(?:[aeou]s|[^aeou]s)$/.test(last.strict) && last.raw.length > 2) return true;
    return isOne(s.tokens[q.to + 1], FROM);
  };

  const ranges: Range[] = [];
  const lone: Quantity[] = [];
  for (let k = 0; k < list.length; k++) {
    const a = list[k];
    const b = list[k + 1];
    for (let x = a.from; x <= a.to; x++) s.used[x] = true;

    // Хос тоо: "25-30 сая", "25 саяас 30 сая хүртэл", "2010-2015 он".
    if (b) {
      const pair = yearPair(s, a, b, ad);
      if (pair) {
        for (let x = b.from; x <= b.to; x++) s.used[x] = true;
        const year = { kind: 'year', min: null, max: null } as const;
        ranges.push({ ...year, context: null, said: pair[0] }, { ...year, context: 'import', said: pair[1] });
        k++;
        continue;
      }
      const joinedByDash = b.from === a.to + 1 && /^\s*[-–—~]\s*$/.test(gap(s, a.to));
      const joinedByFrom =
        (b.from === a.to + 1 && ablative(a)) || (b.from === a.to + 2 && isOne(s.tokens[a.to + 1], FROM));
      if (joinedByDash || joinedByFrom) {
        let kind = a.kind === 'plain' || (a.kind !== b.kind && a.to === a.from) ? b.kind : a.kind;
        const same = kind === b.kind;
        let scale = a.kind === 'plain' ? unitScale(b, s) : 1;
        let hi = b.value;
        // «20-30 приус»: нэгжгүй завсар. «12-15» бол он, бусад нь сая төгрөг.
        if (kind === 'plain' && !ad && a.value >= 3 && hi <= 500) {
          const years = hi <= (YEAR_NOW % 100) + 1;
          kind = years ? 'year' : 'price';
          [scale, hi] = years ? [1, 2000 + hi] : [1e6, hi * 1e6];
        }
        const lo = kind === 'year' && a.value < 100 ? 2000 + a.value : a.value * scale;
        if (same && lo <= hi) {
          for (let x = b.from; x <= b.to; x++) s.used[x] = true;
          markAfter(s, b.to);
          ranges.push({ kind, min: lo, max: hi, context: context(s, a.from, b.to, kind), said: hi });
          k++;
          continue;
        }
      }
    }

    const ctx = context(s, a.from, a.to, a.kind);
    const dir = direction(s, a, ablative(a));
    let kind = a.kind;
    let value = a.value;
    if (kind === 'mileage' && (ctx === 'monthly' || ctx === 'down')) kind = 'price';
    if (kind === 'plain') {
      // "үнэ нь 30 хүртэл", "30 орчим" → сая төгрөг.
      const near = [a.from - 1, a.from - 2, a.to + 1, a.to + 2].some((x) => isOne(s.tokens[x], PRICE_CONTEXT));
      if (value >= 3 && value <= 500 && (near || dir) && !isOne(s.tokens[a.to + 1], AGE_CONTEXT)) {
        kind = 'price';
        value *= 1e6;
      } else {
        lone.push(a);
        continue;
      }
    }
    const range: Range = { kind, min: null, max: null, context: ctx, said: value };
    if (dir === 'max') range.max = value;
    else if (dir === 'min') range.min = value;
    else if (dir === 'around') [range.min, range.max] = [value * 0.85, value * 1.15];
    ranges.push(range);
  }
  // «ланд 200 150»: загварынхаа яг ард ганцаараа үлдсэн, он байх боломжгүй тоо бол сая төгрөг.
  const [q] = lone;
  if (!ad && lone.length === 1 && q.value > (YEAR_NOW % 100) + 1 && q.value <= 500 && s.used[q.from - 1] &&
    s.cars.some((c) => c.series) && !ranges.some((r) => r.kind === 'price')) {
    ranges.push({ kind: 'price', min: null, max: null, context: null, said: q.value * 1e6 });
  }
  return ranges;
}

function unitScale(b: Quantity, s: Scan): number {
  const raw = s.tokens[b.from].num ?? 1;
  return raw ? b.value / raw : 1;
}

function markAfter(s: Scan, to: number) {
  for (const x of [to + 1, to + 2]) {
    if (isOne(s.tokens[x], [...MAX_WORDS, ...MIN_WORDS, ...AROUND_WORDS, ...FROM])) s.used[x] = true;
  }
}

function direction(s: Scan, q: Quantity, from: boolean): Quantity['dir'] {
  const before = s.tokens[q.from - 1];
  const sign = s.text.slice(before ? before.end : 0, s.tokens[q.from].start);
  for (const x of [q.to + 1, q.to + 2]) {
    const t = s.tokens[x];
    if (!t || s.used[x] || t.num !== null) break;
    // «10 жилээс хуучин» нь насаар их, «2015 оноос хуучин» нь оноор бага.
    if (from && isOne(t, LESS_WORDS)) return mark(s, x, q.kind === 'age' ? 'min' : 'max');
    if (from && isOne(t, MORE_WORDS)) return mark(s, x, q.kind === 'age' ? 'max' : 'min');
    if (isOne(t, MAX_WORDS)) return mark(s, x, 'max');
    if (isOne(t, MIN_WORDS)) {
      // «10 жилээс дээш болоогүй» = 10 жил хүртэл.
      return isOne(s.tokens[x + 1], NOT_YET) ? mark(s, x + 1, mark(s, x, 'max')) : mark(s, x, 'min');
    }
    if (isOne(t, AROUND_WORDS)) return mark(s, x, 'around');
    if (!isOne(t, FROM) && !isOne(t, CURRENCY)) break;
  }
  if (/[<≤]\s*$/.test(sign) || isOne(before, MAX_BEFORE)) return 'max';
  if (/[>≥]\s*$/.test(sign) || isOne(before, MIN_BEFORE)) return 'min';
  if (/~\s*$/.test(sign)) return 'around';
  return from ? 'min' : null;
}

function mark<T>(s: Scan, i: number, result: T): T {
  s.used[i] = true;
  return result;
}

function context(s: Scan, from: number, to: number, kind: Kind): Quantity['context'] {
  // Аль хэдийн өөр утгаар ойлгосон үгийг («сая орж ирсэн») дахин тооцохгүй.
  const around = [from - 1, from - 2, to + 1, to + 2, to + 3].map((x) => (s.used[x] && x > to ? undefined : s.tokens[x]));
  if (kind === 'price' || kind === 'mileage' || kind === 'percent') {
    if ([from - 1, from - 2, to + 1].some((x) => isOne(s.tokens[x], DOWN_CONTEXT))) return 'down';
    if (around.slice(0, 4).some((t) => isOne(t, MONTHLY_CONTEXT))) return 'monthly';
  }
  if (kind === 'year') {
    if (around.slice(2).some((t) => isOne(t, IMPORT_CONTEXT)) || isOne(s.tokens[from - 1], IMPORT_CONTEXT)) {
      // Эс бөгөөс «орж ирсэн» гэсэн үг бичвэрийн хайлт болж, юу ч олдохгүй.
      for (const x of [from - 2, from - 1, to + 1, to + 2, to + 3]) if (isOne(s.tokens[x], IMPORT_CONTEXT)) s.used[x] = true;
      return 'import';
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Хайлт
// ---------------------------------------------------------------------------

export type Wanted = {
  filters: Filters;
  uses: Use[];
  /** Сард төлж чадах дүн, урьдчилгаа — зээлийн тооцоонд. */
  monthlyMax: number | null;
  downMax: number | null;
  downPercent: number | null;
  months: number | null;
  /** Яг хэлсэн төсөв ("30 сая орчим" → 30,000,000). */
  budget: number | null;
  cars: CarMatch[];
  /** Ойлгоогүй үлдсэн үгс. */
  rest: string[];
  /** Ямар нэг юм ойлгосон уу. */
  understood: boolean;
};

export function understandSearch(text: string): Wanted {
  const s = start(text.slice(0, 600), 'search');
  const f = emptyFilters();
  const w: Wanted = {
    filters: f, uses: [], monthlyMax: null, downMax: null, downPercent: null, months: null, budget: null,
    cars: s.cars, rest: [], understood: false,
  };

  dropInterior(s);
  // «4wd»-ийн 4-ийг тоо гэж уншихаас өмнө.
  f.drive = values(scan(s, DRIVE_WORDS));
  // Оны эхэнд «саяхан» гэвэл өнгөрсөн жил ирсэн нь ч багтана.
  if (takeRecent(s)) f.importMin = new Date().getMonth() < 2 ? YEAR_NOW - 1 : YEAR_NOW;
  f.features = values(scan(s, FEATURE_WORDS));
  f.plateRegion = values(scan(s, PLATE_REGION_WORDS));
  f.barter = wantsBarter(s);
  for (const p of values(scan(s, PLACE_WORDS))) f.place.push(p.district ?? p.aimag);
  // "7 хүний" гэдэг нь төрлийг ч, суудлын тоог ч хэлдэг тул тоог нь үлдээнэ.
  const seats = [...text.toLowerCase().matchAll(/(?<!\d)([5-9]|1\d)\s*(?:хүний|хүн|суудал|hunii|hun|suudal)/gu)];
  if (seats.length) f.seatsMin = Math.max(...seats.map((m) => Number(m[1])));

  const numbers = readNumbers(s);
  f.steering = values(scan(s, STEERING_WORDS));
  f.plate = scan(s, NO_PLATE).length ? ['plate_removed', 'not_registered', 'zero_mn'] : values(scan(s, PLATE_WORDS));
  const sort = values(scan(s, SORT_WORDS));
  w.uses = values(scan(s, USE_WORDS));
  f.body = values(scan(s, BODY_WORDS));
  f.fuel = values(scan(s, FUEL_WORDS));
  f.gearbox = values(scan(s, GEARBOX_WORDS));
  f.color = values(scan(s, COLOR_WORDS));
  const leasing = values(scan(s, LEASING_WORDS)).filter((x) => x !== 'cash');
  f.leasing = leasing.includes('none') ? ['none'] : leasing.filter((x) => x !== 'any');
  if (f.leasing.length === 0 && leasing.includes('any')) f.leasing = ['any'];
  // "хар саарал" гэвэл хоёуланг нь ойролцоо өнгө гэж үзнэ.
  if (f.color.includes('white')) f.color.push('pearl');
  if (sort[0]) f.sort = sort[0];
  if (sort.includes('mileage_asc') && f.mileageMax === null) f.mileageMax = 100_000;

  // "jeep" гэж бичээд загвар хэлээгүй бол жийп машин гэсэн үг.
  const jeepOnly = s.cars.some((c) => c.make === 'jeep' && !c.model) && s.cars.length === 1;
  if (jeepOnly) {
    w.cars = [];
    if (!f.body.includes('jeep')) f.body.push('jeep');
  }
  const origin = scan(s, ORIGIN_WORDS)[0]?.value;
  if (origin && !w.cars.length) w.cars = origin.map(makeOnly);
  f.cars = w.cars.map((c) => carKey(c.make, c.model, c.series));
  // Загвараа хэлсэн бол төрлийг нь дахин шүүх шаардлагагүй.
  if (w.cars.some((c) => c.model)) f.body = [];

  for (const r of numbers) applyRange(w, r);

  w.rest = s.tokens
    .filter((t, i) => !s.used[i] && t.num === null && t.raw.length >= 3 && !STOP.some((k) => matches(t, k)))
    .map((t) => t.raw);
  w.understood =
    w.uses.length > 0 || w.monthlyMax !== null || w.downMax !== null || w.downPercent !== null ||
    f.cars.length > 0 || f.sort !== 'recommended' || f.seatsMin !== null || f.importMin !== null || numbers.length > 0 || f.barter ||
    [f.features, f.place, f.steering, f.plate, f.plateRegion, f.body, f.fuel, f.gearbox, f.drive, f.color, f.leasing].some(
      (x) => x.length > 0,
    );
  return w;
}

function applyRange(w: Wanted, r: Range) {
  const f = w.filters;
  const round = (n: number | null) => (n === null ? null : Math.round(n));
  switch (r.kind) {
    case 'price': {
      if (r.context === 'monthly') {
        w.monthlyMax = r.max ?? r.said;
        return;
      }
      if (r.context === 'down') {
        w.downMax = r.max ?? r.said;
        return;
      }
      // "800 мянга" гэх мэт машины үнэ байх боломжгүй дүн → сарын төлөлт.
      if (r.said < 2_000_000) {
        w.monthlyMax = r.max ?? r.said;
        return;
      }
      w.budget = r.said;
      const exact = r.min === null && r.max === null;
      f.priceMin = exact ? round(r.said * 0.8) : round(r.min);
      f.priceMax = exact ? round(r.said * 1.05) : round(r.max);
      return;
    }
    case 'year': {
      const lo = r.context === 'import' ? 'importMin' : 'yearMin';
      const hi = r.context === 'import' ? 'importMax' : 'yearMax';
      const exact = r.min === null && r.max === null;
      f[lo] = exact ? r.said : r.min === null ? null : Math.floor(r.min);
      f[hi] = exact ? r.said : r.max === null ? null : Math.ceil(r.max);
      return;
    }
    case 'mileage':
      if (r.min !== null && r.max === null) f.mileageMin = round(r.min);
      else {
        f.mileageMin = round(r.min);
        f.mileageMax = round(r.max ?? r.said);
      }
      return;
    case 'engine': {
      const exact = r.min === null && r.max === null;
      f.engineMin = exact ? r.said - 60 : round(r.min);
      f.engineMax = exact ? r.said + 60 : round(r.max);
      return;
    }
    case 'percent':
      w.downPercent = Math.min(90, r.said);
      if (!w.filters.leasing.length) w.filters.leasing = ['any'];
      return;
    case 'months':
      w.months = r.said;
      return;
    case 'age':
      // «10 жилээс дээш» бол хуучныг, бусад нь шинийг хэлж байна.
      if (r.min !== null) f.yearMax = YEAR_NOW - r.said;
      else f.yearMin = YEAR_NOW - r.said;
      return;
    case 'seats':
      f.seatsMin = r.said;
      return;
  }
}

export const USE_LABELS: Record<Use, string> = {
  winter: 'Өвөл сайн асах',
  economy: 'Шатахуун бага иддэг',
  country: 'Хөдөө явах',
  family: 'Гэр бүлдээ',
  first: 'Анхны машин',
  taxi: 'Такси, хүргэлт',
  cargo: 'Ачаа ачих',
  city: 'Хот дотор унах',
  comfort: 'Тансаг, тухтай',
  reliable: 'Эвдрэл багатай',
};

// ---------------------------------------------------------------------------
// Зарын бичвэр
// ---------------------------------------------------------------------------

export type AdDraft = {
  car: CarMatch | null;
  year: number | null;
  importYear: number | null;
  price: number | null;
  negotiable: boolean;
  barter: boolean;
  mileage: number | null;
  engineCc: number | null;
  fuel: Fuel | null;
  gearbox: Gearbox | null;
  drive: Drive | null;
  steering: Steering | null;
  color: Color | null;
  body: Body | null;
  plate: PlateStatus | null;
  plateRegion: PlateRegion | null;
  leasing: Leasing[];
  downPercent: number | null;
  features: Feature[];
  phone: string | null;
  aimag: string | null;
  district: string | null;
};

/** Хүний бичсэн зарын бичвэрээс талбаруудыг ялгана. Олдоогүй нь null. */
export function understandAd(input: string): AdDraft {
  const { text, phone } = takePhone(input.slice(0, 4000));
  const years = takeYearPair(text);
  // «Приус 41, 2012/2023 он»: оныг авсны дараа үлдсэн «он» нь 41-ийг он болгож уншуулахаас сэргийлнэ.
  const s = start(years.year ? years.text.replace(/(?<![\p{L}\d])(?:он|on)(?![\p{L}\d])/iu, ' ') : years.text, 'ad');
  const ad: AdDraft = {
    car: s.cars.find((c) => c.model) ?? s.cars[0] ?? null,
    year: years.year, importYear: years.importYear, price: null, negotiable: false, barter: false, mileage: null, engineCc: null,
    fuel: null, gearbox: null, drive: null, steering: null, color: null, body: null, plate: null, plateRegion: null,
    leasing: [], downPercent: null, features: [], phone, aimag: null, district: null,
  };

  dropInterior(s);
  takeRecent(s);
  ad.drive = scan(s, DRIVE_WORDS)[0]?.value ?? null;
  ad.features = values(scan(s, FEATURE_WORDS));
  ad.plateRegion = scan(s, PLATE_REGION_WORDS)[0]?.value ?? null;
  ad.barter = wantsBarter(s);
  const place = values(scan(s, PLACE_WORDS)).sort((a, b) => Number(!!b.district) - Number(!!a.district))[0];
  if (place) [ad.aimag, ad.district] = [place.aimag, place.district];

  for (const r of readNumbers(s, true)) {
    if (r.kind === 'price' && r.context === null && r.said >= 1_000_000) ad.price ??= Math.round(r.said);
    else if (r.kind === 'year') {
      if (r.min !== null && r.max !== null && r.max - r.min >= 1) {
        ad.year ??= r.min;
        ad.importYear ??= r.max;
      } else if (r.context === 'import') ad.importYear ??= r.said;
      else if (ad.year === null) ad.year = r.said;
      else if (ad.importYear === null && r.said > ad.year) ad.importYear = r.said;
    } else if (r.kind === 'mileage') ad.mileage ??= Math.round(r.said);
    else if (r.kind === 'engine') ad.engineCc ??= Math.round(r.said);
    else if (r.kind === 'percent' && (r.context === 'down' || r.said >= 10)) ad.downPercent ??= Math.min(90, r.said);
  }

  ad.steering = scan(s, STEERING_WORDS)[0]?.value ?? null;
  ad.plate = ad.plateRegion ? 'with_plate' : (scan(s, PLATE_WORDS)[0]?.value ?? null);
  ad.negotiable = scan(s, NEGOTIABLE).length > 0;
  const body = scan(s, BODY_WORDS)[0]?.value;
  ad.fuel = scan(s, FUEL_WORDS)[0]?.value ?? null;
  ad.gearbox = scan(s, GEARBOX_WORDS)[0]?.value ?? null;
  ad.color = scan(s, COLOR_WORDS)[0]?.value ?? null;
  const leasing = values(scan(s, LEASING_WORDS));
  ad.leasing = leasing.filter((x): x is Leasing => x !== 'any' && x !== 'none' && x !== 'cash');
  if (!ad.leasing.length && leasing.includes('any')) ad.leasing = ['own'];

  const typical = ad.car?.model ? typicalOf(ad.car.make, ad.car.model, ad.car.series) : {};
  ad.body = typical.body ?? (body ? BODY_OF_GROUP[body] : null);
  return ad;
}

const BODY_OF_GROUP: Record<BodyGroup, Body> = {
  jeep: 'suv', sedan: 'sedan', family: 'minivan', small: 'hatchback', pickup: 'pickup', van: 'van', sport: 'coupe',
  truck: 'truck',
};

/** Эхний утсыг авч, бүх утасны оронд хоосон зай үлдээнэ: үнэ, гүйлттэй андуурахгүй. */
function takePhone(text: string): { text: string; phone: string | null } {
  let phone: string | null = null;
  const rest = replacePhones(text, (p, found) => {
    phone ??= p;
    return ' '.repeat(found.length);
  });
  return { text: rest, phone };
}

/** "2012/2026", "12/26" → үйлдвэрлэсэн он / орж ирсэн он. */
function takeYearPair(text: string): { text: string; year: number | null; importYear: number | null } {
  const re = /(?<![\d./])((?:19|20)?\d{2})\s*[/\\]\s*((?:20)?\d{2})(?![\d./])/;
  const m = text.match(re);
  if (!m) return { text, year: null, importYear: null };
  const full = (raw: string) => (raw.length === 4 ? Number(raw) : Number(raw) > (YEAR_NOW % 100) + 1 ? 1900 + Number(raw) : 2000 + Number(raw));
  const [year, importYear] = [full(m[1]), full(m[2])];
  if (!isYear(year) || !isYear(importYear) || year > importYear) return { text, year: null, importYear: null };
  return { text: text.replace(re, ' '), year, importYear };
}

/** Ойлгосноо хүнд буцааж хэлэх: "Prius 41, 23.8 сая ₮, 185 мянган км". */
export function describeAd(ad: AdDraft): string {
  const car = ad.car ? [ad.car.makeName, ad.car.modelName, ad.car.series].filter(Boolean).join(' ') : null;
  const years = ad.year ? (ad.importYear ? `${ad.year}/${ad.importYear}` : String(ad.year)) : null;
  return [car, years, ad.price ? formatPrice(ad.price) : null, ad.mileage !== null ? formatMileage(ad.mileage) : null]
    .filter(Boolean)
    .join(', ');
}

/** Сард төлөх дүнг машины үнэ рүү хөрвүүлэх ердийн нөхцөл: 15% урьдчилгаа, сарын 2.8%, 48 сар. */
const USUAL = { downPercent: 15, rate: 2.8, months: 48 };

/** Хайлтын хуудас зориулалтаар эрэмбэлдэггүй тул хамгийн ойр шүүлтүүрээр нь орлуулна. Үлдсэнийг нь зөвлөх хариулна. */
const USE_FILTERS: Partial<Record<Use, Partial<Pick<Filters, 'body' | 'fuel' | 'drive'>>>> = {
  family: { body: ['family'] },
  economy: { fuel: ['hybrid'] },
  country: { drive: ['awd'] },
  cargo: { body: ['pickup', 'van', 'truck'] },
};
export function searchFilters(w: Wanted): Filters {
  const f = wantedFilters(w);
  if (w.cars.some((c) => c.model)) return f;
  const needs = w.uses.map((u) => USE_FILTERS[u]);
  const fill = <K extends 'body' | 'fuel' | 'drive'>(k: K): Filters[K] => (f[k].length ? f[k] : (needs.find((n) => n?.[k])?.[k] ?? f[k]));
  return { ...f, body: fill('body'), fuel: fill('fuel'), drive: fill('drive') };
}

/** Ойлгосон зүйлийг хайлтын шүүлтүүр болгоно. Сарын төлбөр хэлсэн бол даах үнийг нь тооцно. */
export function wantedFilters(w: Wanted): Filters {
  const f: Filters = { ...w.filters, q: w.rest.join(' ') };
  if (w.monthlyMax && !f.priceMax) {
    const down = Math.min(90, w.downPercent ?? USUAL.downPercent);
    const loan = principalFor(w.monthlyMax, USUAL.rate, w.months ?? USUAL.months);
    f.priceMax = Math.round(loan / (1 - down / 100) / 1_000_000) * 1_000_000;
    if (!f.leasing.length) f.leasing = ['any'];
  }
  return f;
}
