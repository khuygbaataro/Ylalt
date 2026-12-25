import { formatEngine, formatKm, formatPrice } from './format';
import { COLORS, DRIVES, FEATURES, FUELS, GEARBOXES, labelOf, PLATE_REGIONS, PLATE_STATUSES, shortOf, STEERINGS } from './options';

export type AdFacts = {
  brand: string; model: string; year: number | null; importYear?: number | null; price?: number | null; negotiable?: boolean;
  barter?: boolean; plateRegion?: string | null;
  mileage?: number | null; engineCc?: number | null; fuel?: string | null; gearbox?: string | null; drive?: string | null;
  steering?: string | null; color?: string | null; plate?: string | null; features?: readonly string[];
};

/** Зарын тайлбарын ноорог. Зөвхөн зарагчийн өгсөн баримтыг бичнэ: "маш сайхан", "асуудалгүй" гэж өөрөөсөө нэмэхгүй. */
export function writeAd(a: AdFacts): string {
  const list = (...parts: (string | number | false | null | undefined)[]) => parts.filter(Boolean).join(', ');
  const years = list(a.year && `${a.year} онд үйлдвэрлэгдсэн`, a.importYear && `${a.importYear} онд орж ирсэн`);
  const lines = [
    `${a.brand} ${a.model}${years && `, ${years}`}.`,
    list(a.mileage !== null && a.mileage !== undefined && `Явсан ${formatKm(a.mileage)}`, a.color && `${labelOf(COLORS, a.color).toLowerCase()} өнгөтэй`),
    list(`${formatEngine(a.engineCc)} ${labelOf(FUELS, a.fuel).toLowerCase()}`.trim(), a.gearbox && `${labelOf(GEARBOXES, a.gearbox).toLowerCase()} хайрцаг`, a.drive && `хөтлөгч: ${shortOf(DRIVES, a.drive).toLowerCase()}`),
    list(a.steering && `${labelOf(STEERINGS, a.steering)} хүрдтэй`, a.plateRegion ? `${shortOf(PLATE_REGIONS, a.plateRegion)} дугаартай` : a.plate && labelOf(PLATE_STATUSES, a.plate).toLowerCase()),
    a.features?.length ? `Тоноглол: ${a.features.map((f) => labelOf(FEATURES, f).toLowerCase()).join(', ')}` : '',
    a.price ? `Үнэ ${formatPrice(a.price)}${a.negotiable ? ', тохиролцоно' : ''}` : '',
    a.barter ? 'Бартер авна' : '',
  ];
  return lines.filter(Boolean).map((l) => (l.endsWith('.') ? l : `${l[0].toUpperCase()}${l.slice(1)}.`)).join('\n');
}
