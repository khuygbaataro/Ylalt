import { open, preflight } from '@/server/api/handler';
import { carDictionary } from '@/server/api/read';

export const dynamic = 'force-dynamic';

export const GET = open(async () => carDictionary());
export const OPTIONS = preflight();
