/**
 * Зарын сонголтууд ба тэдгээрийн монгол нэр.
 * Сайт, API, AI, Messenger бот бүгд эндээс уншина — нэг үг хаана ч нэг янз байна.
 */

export type Option<K extends string = string> = {
  value: K;
  /** Дэлгэцэнд харагдах нэр. */
  label: string;
  /** Картан дээр багтах богино нэр. */
  short?: string;
  /** Анх харж байгаа хүнд зориулсан тайлбар. */
  hint?: string;
};

function defineOptions<const T extends readonly Option[]>(options: T): T {
  return options;
}

export const FUELS = defineOptions([
  { value: 'petrol', label: 'Бензин' },
  { value: 'hybrid', label: 'Хайбрид' },
  { value: 'plugin', label: 'Залгадаг хайбрид', short: 'Плаг-ин' },
  { value: 'electric', label: 'Цахилгаан' },
  { value: 'diesel', label: 'Дизель' },
  { value: 'gas', label: 'Газ' },
]);
export type Fuel = (typeof FUELS)[number]['value'];

export const GEARBOXES = defineOptions([
  { value: 'automatic', label: 'Автомат' },
  { value: 'manual', label: 'Механик' },
]);
export type Gearbox = (typeof GEARBOXES)[number]['value'];

export const DRIVES = defineOptions([
  { value: 'fwd', label: 'Урдаа FWD', short: 'Урдаа', hint: 'Урд хоёр дугуй нь зүтгэнэ' },
  { value: 'rwd', label: 'Хойноо RWD', short: 'Хойноо', hint: 'Хойд хоёр дугуй нь зүтгэнэ' },
  { value: 'awd', label: 'Бүх дугуй 4WD', short: '4WD', hint: 'Дөрвөн дугуй бүгд зүтгэнэ' },
]);
export type Drive = (typeof DRIVES)[number]['value'];

export const STEERINGS = defineOptions([
  { value: 'left', label: 'Зөв', hint: 'Жолоо нь зүүн талдаа' },
  { value: 'right', label: 'Буруу', hint: 'Жолоо нь баруун талдаа' },
]);
export type Steering = (typeof STEERINGS)[number]['value'];

export const BODIES = defineOptions([
  { value: 'suv', label: 'Жийп' },
  { value: 'sedan', label: 'Суудлын' },
  { value: 'hatchback', label: 'Хэтчбек' },
  { value: 'wagon', label: 'Вагон' },
  { value: 'minivan', label: 'Гэр бүлийн' },
  { value: 'pickup', label: 'Пикап' },
  { value: 'van', label: 'Микроавтобус' },
  { value: 'coupe', label: 'Спорт' },
  { value: 'truck', label: 'Ачааны' },
]);
export type Body = (typeof BODIES)[number]['value'];

/**
 * Хайлтад харагдах төрлүүд. Нэг төрөлд хэд хэдэн их бие багтана:
 * вагон машиныг "Суудлын" гэж хайсан ч, "Гэр бүлийн" гэж хайсан ч олно.
 */
export const BODY_GROUPS = [
  { value: 'jeep', label: 'Жийп', bodies: ['suv'] },
  { value: 'sedan', label: 'Суудлын', bodies: ['sedan', 'hatchback', 'wagon'] },
  { value: 'family', label: 'Гэр бүлийн', bodies: ['minivan', 'wagon'] },
  { value: 'small', label: 'Жижиг', bodies: ['hatchback'] },
  { value: 'pickup', label: 'Пикап', bodies: ['pickup'] },
  { value: 'van', label: 'Микроавтобус', bodies: ['van'] },
  { value: 'sport', label: 'Спорт', bodies: ['coupe'] },
  { value: 'truck', label: 'Ачааны', bodies: ['truck'] },
] as const satisfies readonly (Option & { bodies: readonly Body[] })[];
export type BodyGroup = (typeof BODY_GROUPS)[number]['value'];

export const PLATE_STATUSES = defineOptions([
  { value: 'with_plate', label: 'Дугаартай нь', hint: 'Улсын дугаартай нь хамт зарна' },
  { value: 'plate_removed', label: 'Дугаар авсан', hint: 'Дугаарыг эзэн нь авч үлдэнэ' },
  { value: 'not_registered', label: 'Дугаар аваагүй', hint: 'Орж ирээд бүртгүүлээгүй' },
  { value: 'zero_mn', label: '00 гүйлттэй', hint: 'Монголд огт яваагүй' },
]);
export type PlateStatus = (typeof PLATE_STATUSES)[number]['value'];

/** Улаанбаатарт хуучин машин шинээр бүртгэхээ больсон тул аль газрын дугаартай нь чухал. */
export const PLATE_REGIONS = defineOptions([
  { value: 'ub', label: 'Улаанбаатарын дугаар', short: 'Улаанбаатар' },
  { value: 'rural', label: 'Орон нутгийн дугаар', short: 'Орон нутаг' },
]);
export type PlateRegion = (typeof PLATE_REGIONS)[number]['value'];

export const LEASINGS = defineOptions([
  { value: 'bank', label: 'Банкны лизинг' },
  { value: 'own', label: 'Хувь лизинг' },
  { value: 'nbfi', label: 'ББСБ-ын лизинг' },
]);
export type Leasing = (typeof LEASINGS)[number]['value'];

export type ColorOption = Option & { hex: string };
export const COLORS = [
  { value: 'white', label: 'Цагаан', hex: '#FFFFFF' },
  { value: 'pearl', label: 'Сувдан цагаан', hex: '#F3EFE4' },
  { value: 'black', label: 'Хар', hex: '#16181C' },
  { value: 'silver', label: 'Мөнгөлөг', hex: '#C3C8CE' },
  { value: 'grey', label: 'Саарал', hex: '#8B9199' },
  { value: 'dark_grey', label: 'Хар саарал', hex: '#4A4F57' },
  { value: 'blue', label: 'Хөх', hex: '#1F4FA3' },
  { value: 'light_blue', label: 'Цайвар цэнхэр', hex: '#8FBCE0' },
  { value: 'red', label: 'Улаан', hex: '#C3202B' },
  { value: 'burgundy', label: 'Хүрэн улаан', hex: '#6E1A2A' },
  { value: 'brown', label: 'Бор', hex: '#6B4A32' },
  { value: 'beige', label: 'Шаргал', hex: '#D8C7A3' },
  { value: 'gold', label: 'Алтлаг', hex: '#B9995A' },
  { value: 'yellow', label: 'Шар', hex: '#F2C230' },
  { value: 'orange', label: 'Улбар шар', hex: '#E2701E' },
  { value: 'green', label: 'Ногоон', hex: '#2F6B45' },
  { value: 'purple', label: 'Ягаан', hex: '#7B4A86' },
  { value: 'other', label: 'Бусад', hex: '#D0D4DA' },
] as const satisfies readonly ColorOption[];
export type Color = (typeof COLORS)[number]['value'];

export const FEATURES = defineOptions([
  { value: 'camera', label: 'Ухрах камер' },
  { value: 'camera_360', label: '360 камер' },
  { value: 'parking_sensor', label: 'Зогсоолын мэдрэгч' },
  { value: 'cruise', label: 'Хурд баригч' },
  { value: 'adaptive_cruise', label: 'Зай баригч' },
  { value: 'lane_assist', label: 'Эгнээ сахигч' },
  { value: 'auto_brake', label: 'Автомат тоормос' },
  { value: 'keyless', label: 'Түлхүүргүй асаалт' },
  { value: 'heated_seats', label: 'Суудал халаагч' },
  { value: 'cooled_seats', label: 'Суудал хөргөгч' },
  { value: 'heated_wheel', label: 'Жолоо халаагч' },
  { value: 'leather', label: 'Арьсан суудал' },
  { value: 'power_seats', label: 'Цахилгаан суудал' },
  { value: 'sunroof', label: 'Дээврийн цонх' },
  { value: 'led', label: 'LED гэрэл' },
  { value: 'fog', label: 'Манангийн гэрэл' },
  { value: 'alloy', label: 'Хөнгөн цагаан обуд' },
  { value: 'winter_tires', label: 'Өвлийн дугуй' },
  { value: 'remote_start', label: 'Алсаас асаагч' },
  { value: 'webasto', label: 'Хөдөлгүүр халаагч' },
  { value: 'winter_package', label: 'Өвлийн багц' },
  { value: 'android_auto', label: 'Android / CarPlay' },
  { value: 'power_doors', label: 'Автомат хаалга' },
  { value: 'third_row', label: '3 эгнээ суудал' },
  { value: 'towbar', label: 'Чиргүүлийн дэгээ' },
  { value: 'new_battery', label: 'Шинэ батарей' },
]);
export type Feature = (typeof FEATURES)[number]['value'];

export const REPORT_REASONS = defineOptions([
  { value: 'sold', label: 'Аль хэдийн зарагдсан' },
  { value: 'wrong_price', label: 'Үнэ нь худал' },
  { value: 'wrong_info', label: 'Мэдээлэл нь буруу' },
  { value: 'scam', label: 'Луйвар байж магадгүй' },
  { value: 'duplicate', label: 'Давхардсан зар' },
  { value: 'other', label: 'Бусад' },
]);
export type ReportReason = (typeof REPORT_REASONS)[number]['value'];

export const SORTS = defineOptions([
  { value: 'recommended', label: 'Тохирох нь' },
  { value: 'new', label: 'Шинэ зар' },
  { value: 'price_asc', label: 'Хямд нь' },
  { value: 'price_desc', label: 'Үнэтэй нь' },
  { value: 'year_desc', label: 'Шинэ онтой' },
  { value: 'mileage_asc', label: 'Бага гүйсэн' },
  { value: 'deal', label: 'Боломжийн үнэ' },
]);
export type Sort = (typeof SORTS)[number]['value'];

/** Нэг утгын монгол нэрийг олно. Танихгүй утга ирвэл хоосон мөр. */
export function labelOf(options: readonly Option[], value: string | null | undefined): string {
  if (!value) return '';
  return options.find((o) => o.value === value)?.label ?? '';
}

export function shortOf(options: readonly Option[], value: string | null | undefined): string {
  if (!value) return '';
  const found = options.find((o) => o.value === value);
  return found?.short ?? found?.label ?? '';
}

export function isValue<const T extends readonly Option[]>(
  options: T,
  value: unknown,
): value is T[number]['value'] {
  return typeof value === 'string' && options.some((o) => o.value === value);
}

/** zod, drizzle-д өгөх утгын жагсаалт. */
export function valuesOf<const T extends readonly Option[]>(
  options: T,
): [T[number]['value'], ...T[number]['value'][]] {
  return options.map((o) => o.value) as [T[number]['value'], ...T[number]['value'][]];
}
