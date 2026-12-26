import net, { type AddressInfo, type Socket } from 'node:net';
import type { PGlite } from '@electric-sql/pglite';

/**
 * Postgres-ийн протоколоор ярьдаг жижиг сервер, дотор нь PGlite. Сервер дээр ажилладаг драйвер, холболт, гүйлгээг
 * интернэтгүйгээр туршина. Supabase-ийн "transaction pooler" хариугаа хүлээлгүй илгээсэн асуулгад төөрдөг тул түүнийг тоолно.
 */
const message = (type: string, body = Buffer.alloc(0)) => {
  const head = Buffer.alloc(5, type);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const text = (...parts: string[]) => Buffer.from([...parts, ''].join('\0'));

export async function pooler(lite: PGlite) {
  await lite.waitReady;
  const sockets = new Set<Socket>();
  const state = {
    port: 0, startup: {} as Record<string, string>, overlaps: 0, most: 0, asked: '',
    /** Нэвтрэлтийг буцаах шалтгаан: [Postgres-ийн код, бичвэр]. */
    refuse: null as [string, string] | null,
    /** Нэг дор авах холболт. Илүүг нь Supabase шиг буцаана. */
    limit: Infinity, full: 0,
    drop: () => sockets.forEach((s) => s.destroy()),
    open: () => sockets.size,
    close: () => new Promise((done) => { server.close(done); state.drop(); }),
  };
  // PGlite ганц холболттой: нэг нь гүйлгээгээ дуустал бусад нь хүлээнэ.
  let turn = Promise.resolve();
  const take = () => { let free = () => {}; const mine = turn; turn = new Promise((ok) => { free = ok; }); return mine.then(() => free); };

  const server = net.createServer((socket) => {
    let buffer = Buffer.alloc(0);
    let parts: Buffer[] = [];
    let started = false;
    let asking = false;
    let free: (() => void) | null = null;
    sockets.add(socket);
    state.most = Math.max(state.most, sockets.size);

    const answer = async (ask: Buffer) => {
      free ??= await take();
      const out = Buffer.from(await lite.execProtocolRaw(new Uint8Array(ask)));
      asking = false;
      socket.write(out);
      // Сүүлийн 6 байт нь ReadyForQuery: I бол гүйлгээ дууссан.
      if (out.toString('latin1').endsWith('I') || socket.destroyed) release();
    };
    const release = () => { free?.(); free = null; };

    socket.on('error', () => {});
    socket.on('close', () => {
      sockets.delete(socket);
      if (free) void lite.exec('rollback').finally(release);
    });
    socket.on('data', (data) => {
      buffer = Buffer.concat([buffer, data]);
      for (;;) {
        const at = started ? 1 : 0;
        if (buffer.length < at + 4 || buffer.length < at + buffer.readInt32BE(at)) return;
        const one = buffer.subarray(0, at + buffer.readInt32BE(at));
        buffer = buffer.subarray(one.length);
        if (!started) {
          const words = one.subarray(8).toString().split('\0');
          state.startup = Object.fromEntries(words.flatMap((w, i) => (i % 2 || !w ? [] : [[w, words[i + 1]]])));
          if (state.refuse) { socket.end(message('E', text('SFATAL', 'VFATAL', `C${state.refuse[0]}`, `M${state.refuse[1]}`, ''))); return; }
          if (sockets.size > state.limit) {
            state.full++;
            socket.end(message('E', text('SFATAL', 'VFATAL', 'CXX000', `M(EMAXCONN) max client connections reached, limit: ${state.limit}`, '')));
            return;
          }
          started = true;
          socket.write(Buffer.concat([message('R', Buffer.alloc(4)), message('S', text('client_encoding', 'UTF8')), message('Z', Buffer.from('I'))]));
          continue;
        }
        if (one[0] === 0x58) { socket.end(); return; } // Terminate
        if (asking) state.overlaps++;
        parts.push(one);
        state.asked += one.toString('latin1');
        if (!'QS'.includes(String.fromCharCode(one[0]))) continue;
        asking = true;
        void answer(Buffer.concat(parts));
        parts = [];
      }
    });
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  state.port = (server.address() as AddressInfo).port;
  return state;
}
