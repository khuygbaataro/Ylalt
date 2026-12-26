import { AppError } from '@/server/errors';
import { logError } from '@/server/log';
import { qpayCallback } from '@/server/orders';
import { ready } from '@/server/ready';

export const dynamic = 'force-dynamic';

/** QPay төлбөр орсныг мэдэгдэнэ. Биеийг нь уншихгүй: гарын үсгээр захиалгаа олж, дүнг QPay-ээс өөрөөс нь асууна. */
async function handle(req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  try {
    await ready();
    const known = await qpayCallback(Number(q.get('order')), q.get('t') ?? '');
    return known ? new Response('SUCCESS') : new Response('Хаяг буруу', { status: 403 });
  } catch (e) {
    // Шалгаж чадаагүйг амжилттай гэж хариулахгүй. Хэрэглэгч «Төлбөр шалгах» дарж бас болно.
    if (!(e instanceof AppError)) logError('qpay callback', e);
    return new Response('Түр шалгаж чадсангүй', { status: 503 });
  }
}

export const POST = handle;
export const GET = handle;
