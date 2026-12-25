import type { PlateStatus } from './options';

/** 2025.06.01-ээс Улаанбаатарт 10-аас дээш жилийн настай машинд шинээр дугаар олгохгүй болсон. */
export const PLATE_AGE_LIMIT = 10;

/**
 * Дугаар аваагүй хуучин машин авах хүнд анхааруулах бичвэр. Дүрэм өөрчлөгдөж болох тул
 * "болохгүй" гэж шийдэж хэлэхгүй, лавлахыг сануулна.
 */
export function plateNotice(l: { year: number; plate: PlateStatus | null; aimag: string | null }, now = new Date()): string | null {
  if (l.plate !== 'not_registered' && l.plate !== 'zero_mn' && l.plate !== 'plate_removed') return null;
  const age = now.getFullYear() - l.year;
  if (age <= PLATE_AGE_LIMIT) return null;
  const why = l.plate === 'plate_removed' ? 'Энэ машин дугааргүй зарагдана' : 'Энэ машин улсын дугаар аваагүй';
  return `${why}, ${age} настай. Улаанбаатарт ${PLATE_AGE_LIMIT}-аас дээш жилийн настай машинд шинээр дугаар олгохыг 2025 оны 6-р сараас зогсоосон. Дугаар яаж авахыг зарагчаас болон Авто тээврийн үндэсний төвөөс урьдчилж лавлаарай.`;
}
