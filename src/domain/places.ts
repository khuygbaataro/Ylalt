/** Байршил: нийслэлийн дүүргүүд ба 21 аймаг. */

export type Place = { value: string; label: string; aliases?: string[] };

export const UB = 'ub';

/** Зарын тоогоор нь эрэмбэлсэн (их зартай дүүрэг эхэндээ). */
export const DISTRICTS: readonly Place[] = [
  { value: 'hud', label: 'Хан-Уул', aliases: ['худ', 'khan-uul', 'han uul', 'hanuul'] },
  { value: 'bzd', label: 'Баянзүрх', aliases: ['бзд', 'bayanzurkh', 'bayanzurh'] },
  { value: 'bgd', label: 'Баянгол', aliases: ['бгд', 'bayangol'] },
  { value: 'shd', label: 'Сонгинохайрхан', aliases: ['схд', 'songinohairhan', 'songinokhairkhan', 'сонгино хайрхан', 'сонгино'] },
  { value: 'sbd', label: 'Сүхбаатар дүүрэг', aliases: ['сбд', 'suhbaatar duureg'] },
  { value: 'chd', label: 'Чингэлтэй', aliases: ['чд', 'chingeltei'] },
  { value: 'nad', label: 'Налайх', aliases: ['nalaikh', 'nalaih'] },
  { value: 'bnd', label: 'Багануур', aliases: ['baganuur'] },
  { value: 'bhd', label: 'Багахангай', aliases: ['bagakhangai', 'bagahangai'] },
];

export const AIMAGS: readonly Place[] = [
  { value: UB, label: 'Улаанбаатар', aliases: ['уб', 'ulaanbaatar', 'хот', 'нийслэл'] },
  { value: 'darkhan', label: 'Дархан-Уул', aliases: ['дархан', 'darhan'] },
  { value: 'orkhon', label: 'Орхон', aliases: ['эрдэнэт', 'erdenet', 'orhon'] },
  { value: 'arkhangai', label: 'Архангай', aliases: ['arhangai'] },
  { value: 'bayan-ulgii', label: 'Баян-Өлгий', aliases: ['өлгий', 'ulgii', 'bayan ulgii'] },
  { value: 'bayankhongor', label: 'Баянхонгор', aliases: ['bayanhongor'] },
  { value: 'bulgan', label: 'Булган' },
  { value: 'govi-altai', label: 'Говь-Алтай', aliases: ['govi altai', 'gobi altai'] },
  { value: 'govisumber', label: 'Говьсүмбэр', aliases: ['чойр', 'choir'] },
  { value: 'dornogovi', label: 'Дорноговь', aliases: ['сайншанд', 'замын-үүд', 'zamiin uud'] },
  { value: 'dornod', label: 'Дорнод', aliases: ['чойбалсан', 'choibalsan'] },
  { value: 'dundgovi', label: 'Дундговь' },
  { value: 'zavkhan', label: 'Завхан', aliases: ['zavhan', 'улиастай'] },
  { value: 'uvurkhangai', label: 'Өвөрхангай', aliases: ['арвайхээр', 'uvurhangai'] },
  { value: 'umnugovi', label: 'Өмнөговь', aliases: ['даланзадгад', 'umnugobi', 'omnogovi'] },
  { value: 'sukhbaatar', label: 'Сүхбаатар аймаг', aliases: ['баруун-урт'] },
  { value: 'selenge', label: 'Сэлэнгэ', aliases: ['сүхбаатар хот'] },
  { value: 'tuv', label: 'Төв', aliases: ['төв аймаг', 'зуунмод', 'tov'] },
  { value: 'uvs', label: 'Увс', aliases: ['улаангом'] },
  { value: 'khovd', label: 'Ховд', aliases: ['hovd'] },
  { value: 'khuvsgul', label: 'Хөвсгөл', aliases: ['мөрөн', 'huvsgul'] },
  { value: 'khentii', label: 'Хэнтий', aliases: ['өндөрхаан', 'чингис хот', 'hentii'] },
];

/** Аймгийн төвийн ойролцоо байрлал [өргөрөг, уртраг]. Facebook каталог байршлыг тоогоор шаарддаг. */
export const CENTERS: Record<string, readonly [number, number]> = {
  ub: [47.918, 106.918], darkhan: [49.487, 105.923], orkhon: [49.028, 104.044], arkhangai: [47.475, 101.454], 'bayan-ulgii': [48.968, 89.963],
  bayankhongor: [46.194, 100.718], bulgan: [48.813, 103.535], 'govi-altai': [46.372, 96.258], govisumber: [46.361, 108.361],
  dornogovi: [44.892, 110.137], dornod: [48.078, 114.535], dundgovi: [45.763, 106.271], zavkhan: [47.742, 96.844], uvurkhangai: [46.264, 102.775],
  umnugovi: [43.571, 104.425], sukhbaatar: [46.681, 113.279], selenge: [50.231, 106.208], tuv: [47.707, 106.953], uvs: [49.981, 92.067],
  khovd: [48.006, 91.642], khuvsgul: [49.634, 100.163], khentii: [47.319, 110.656],
};

export function placeLabel(aimag?: string | null, district?: string | null): string {
  if (district) {
    const d = DISTRICTS.find((p) => p.value === district);
    if (d) return d.label;
  }
  return AIMAGS.find((p) => p.value === aimag)?.label ?? '';
}

export function isDistrict(value: unknown): value is string {
  return DISTRICTS.some((p) => p.value === value);
}

export function isAimag(value: unknown): value is string {
  return AIMAGS.some((p) => p.value === value);
}
