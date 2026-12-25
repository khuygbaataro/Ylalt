import 'server-only';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { settings } from '@/db/schema';

/** Админ сайтаас өөрчилж болох тохиргоо. Утга хадгалаагүй бол эндхийг хэрэглэнэ. */
export type VipPlan = {
  id: string;
  name: string;
  days: number;
  /** Нийт үнэ, ₮ */
  price: number;
  /** Үүнээс Facebook-ийн зарт зарцуулах дүн, ₮ */
  adBudget: number;
};

export const DEFAULTS = {
  vipPlans: [
    { id: 'vip3', name: '3 хоног', days: 3, price: 39_000, adBudget: 27_000 },
    { id: 'vip7', name: '7 хоног', days: 7, price: 79_000, adBudget: 63_000 },
    { id: 'vip14', name: '14 хоног', days: 14, price: 149_000, adBudget: 126_000 },
  ] as VipPlan[],
  boost: {
    /** Унтраавал шинэ VIP зар Facebook руу явахгүй (сайт дээрх VIP хэвээр). */
    enabled: true,
    /** Нэг сард Facebook-т зарцуулах дээд дүн, ₮ */
    monthlyCap: 3_000_000,
    /** 1 доллар хэдэн төгрөг вэ: Facebook төгрөгөөр төсөв авдаггүй. */
    usdRate: 3_600,
  },
  listing: { days: 60, freePerDay: 5 },
};

type Settings = typeof DEFAULTS;

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  if (!row) return DEFAULTS[key];
  const saved = row.value as Settings[K];
  return Array.isArray(DEFAULTS[key]) ? saved : { ...DEFAULTS[key], ...saved };
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}
