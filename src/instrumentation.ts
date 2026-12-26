export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  const [{ boot }, { logError }] = await Promise.all([import('./server/boot'), import('./server/log')]);
  // Энд алдаа шидвэл Next энэ серверийн бүх хуудсыг хаадаг. Дараагийн хүсэлт дахин оролдоно (server/ready.ts).
  await boot().catch((e: unknown) => logError('асах', e));
}
