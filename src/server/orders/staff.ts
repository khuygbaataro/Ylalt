import 'server-only';
import { inArray } from 'drizzle-orm';
import { db } from '@/db';
import { notifications, user } from '@/db/schema';
import { hit } from '../limits';

/** Бүх ажилтанд мэдэгдэнэ. `daily` өгвөл тэр түлхүүрээр өдөрт нэг л удаа: 5 минут тутам ижил мэдэгдэл ирэхгүй. */
export async function notifyStaff(message: { title: string; body?: string; href?: string }, daily?: string): Promise<void> {
  if (daily && !(await hit(`staff:${daily}`, 1, 86_400)).ok) return;
  const staff = await db.select({ id: user.id }).from(user).where(inArray(user.role, ['admin', 'moderator']));
  if (staff.length) await db.insert(notifications).values(staff.map((s) => ({ userId: s.id, ...message })));
}
