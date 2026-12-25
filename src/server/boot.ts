import 'server-only';
import { migrate } from '@/db';
import { startScheduler } from './jobs';
import { seed } from './seed';

const store = globalThis as unknown as { __boot?: Promise<void> };

/** Сервер асахад нэг удаа: хүснэгт шинэчлэх, анхны өгөгдөл, давтан ажлууд. */
export function boot(): Promise<void> {
  return (store.__boot ??= (async () => {
    await migrate();
    await seed();
    startScheduler();
  })());
}
