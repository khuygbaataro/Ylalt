import type { Metadata } from 'next';
import Link from 'next/link';
import { Code } from '@/components/api/code';
import { addCode, feedCode, findCode, mcpCode, verifyCode } from '@/components/api/examples';
import { Hooks, Keys } from '@/components/api/manage';
import { Errors, Reference } from '@/components/api/reference';
import { Prose } from '@/components/site/prose';
import { ButtonLink } from '@/components/ui/button';
import { absoluteUrl } from '@/config/site';
import { WEBHOOK_EVENTS } from '@/db/schema';
import { formatAgo, formatNumber } from '@/domain/format';
import { ANON_PER_MINUTE, ERROR_CODES } from '@/server/api/handler';
import { listHooks } from '@/server/api/hooks';
import { listKeys } from '@/server/api/keys';
import { openapi } from '@/server/api/openapi';
import { WEBHOOK_LABELS } from '@/server/api/schema';
import { getUser } from '@/server/session';

export const metadata: Metadata = { title: 'Хөгжүүлэгчдэд', description: 'Машины зарыг өөрийн сайт, системтэй холбох нээлттэй API, webhook, Facebook каталог, AI туслахын холболт.', alternates: { canonical: '/hugjuulegch' } };

const MENU = [
  ['#tulhuur', 'Түлхүүр'], ['#ehleh', 'Зар унших'], ['#nemeh', 'Зар нэмэх'], ['#webhook', 'Webhook'], ['#facebook', 'Facebook каталог'],
  ['#file', 'Файлаар холбох'], ['#ai', 'AI туслах'], ['#lavlah', 'Лавлах'], ['#aldaa', 'Алдаа, хязгаар'],
] as const;

export default async function DevelopersPage() {
  const user = await getUser();
  const [keys, hooks] = user ? await Promise.all([listKeys(user.id), listHooks(user.id)]) : [[], []];
  const api = absoluteUrl('/api/v1');
  const events = WEBHOOK_EVENTS.map((value) => ({ value, label: WEBHOOK_LABELS[value] }));
  const login = <ButtonLink href="/nevtreh?next=/hugjuulegch" className="mt-3 text-ink! no-underline!">Нэвтрэх</ButtonLink>;
  return (
    <Prose title="Хөгжүүлэгчдэд" intro={<>
      <p>Машины заруудыг өөрийн сайт, програм, AI туслахтайгаа холбоорой. Уншихад түлхүүр ч хэрэггүй.</p>
      <nav aria-label="Энэ хуудсанд" className="mt-4 flex flex-wrap gap-x-5 text-base">{MENU.map(([href, label]) => <a key={href} href={href} className="py-2 link">{label}</a>)}</nav>
    </>}>
      <section id="tulhuur" className="min-w-0">
        <h2>Түлхүүр</h2>
        <p>Зар нэмэх, засахад түлхүүр хэрэгтэй. Түлхүүрээ сервер дээрээ хадгална уу. Вэб хуудас, гар утасны програм дотор бичвэл хэн ч харж чадна.</p>
        <div className="mt-4">
          {user ? <Keys rows={keys.filter((k) => !k.revokedAt).map((k) => ({
            id: k.id, name: k.name, prefix: k.prefix, write: k.scopes.includes('write'), calls: formatNumber(k.calls), used: k.lastUsedAt && formatAgo(k.lastUsedAt),
          }))} /> : <><p>Нэвтэрч ороод түлхүүрээ үүсгэнэ үү.</p>{login}</>}
        </div>
      </section>

      <section id="ehleh" className="min-w-0">
        <h2>Зар унших</h2>
        <p>Сайт дээр хайлтаа хийгээд, холбоосын асуултын тэмдгээс хойших хэсгийг хуулж тавихад ижил үр дүн ирнэ.</p>
        <div className="my-4"><Code samples={findCode(api)} /></div>
        <ul>
          <li>Утас, имэйл, хувь хүний нэрийг API-аар өгөхгүй. Холбогдох хүнийг зарын <code>url</code> руу оруулна уу.</li>
          <li><code>vip: true</code> гэсэн зар төлбөртэй онцолсон зар. Харуулахдаа VIP гэж тэмдэглэнэ үү.</li>
          <li>Зарын бичвэрийг хүмүүс өөрсдөө бичдэг. HTML болгож шууд бүү гарга.</li>
        </ul>
      </section>

      <section id="nemeh" className="min-w-0">
        <h2>Зар нэмэх</h2>
        <ol>
          <li><code>POST /listings</code> дуудахад зар ноорог болж үүснэ. Хариуны <code>missing</code> дотор юу дутууг хэлнэ.</li>
          <li><code>POST /listings/ID/publish</code> дуудаж нийтэлнэ. Утас, нэр, байршлаа зар дээр харуулахыг зөвшөөрвөл анхны удаа <code>consent: true</code> илгээнэ.</li>
          <li>Үнэ өөрчлөгдвөл <code>PATCH</code>, зарагдвал <code>sold</code> дуудна.</li>
        </ol>
        <div className="my-4"><Code samples={addCode(api)} /></div>
        <p>Танай системийн дугаарыг <code>external_id</code> талбарт өгвөл сүлжээ тасарч дахин илгээсэн ч зар давхардахгүй.</p>
      </section>

      <section id="webhook" className="min-w-0">
        <h2>Webhook</h2>
        <p>Сайт дээрх аль нэг зар нийтлэгдэх, өөрчлөгдөх, зарагдах, буух бүрд таны хаяг руу <code>POST</code> хүсэлт илгээнэ. Өөрөө дахин дахин асуух шаардлагагүй.</p>
        <div className="mt-4">{user ? <Hooks rows={hooks.map(({ id, url, events: on, active }) => ({ id, url, events: on, active }))} events={events} /> : <><p>Нэвтэрч ороод хаягаа нэмнэ үү.</p>{login}</>}</div>
        <h3 className="mt-9">Манайхаас ирснийг шалгах</h3>
        <p className="mt-2">Хүсэлт бүр <code className="wrap-anywhere">X-Ylalt-Signature: t=…,v1=…</code> толгойтой ирнэ. Нууцаараа доорх шиг тооцож тулгана.</p>
        <div className="my-4"><Code samples={verifyCode} /></div>
        <ul>
          <li>Бие нь <code>id</code>, <code>event</code>, <code>createdAt</code>, <code>listing</code> гэсэн талбартай. Зарын мэдээлэл илгээх үеийнх байна.</li>
          <li>Буусан зар дээр зөвхөн <code>id</code>, <code>status: removed</code> ирнэ.</li>
          <li>10 секундэд багтааж 200 хариу өгнө үү. Үгүй бол 1, 5, 30 минут, 3, 12 цагийн дараа дахин илгээнэ.</li>
          <li>Нэг мэдэгдэл хоёр удаа ирж болно. <code>X-Ylalt-Delivery</code> дугаараар нь ялгаарай.</li>
        </ul>
      </section>

      <section id="facebook" className="min-w-0">
        <h2>Facebook каталог</h2>
        <p>Машинуудаа Facebook каталогт оруулах файл. Commerce Manager дотор машины каталог үүсгээд, мэдээллийн эх сурвалжид энэ хаягийг өгнө.</p>
        <div className="my-4"><Code samples={[{ name: 'Хаяг', code: `${api}/feeds/facebook.csv?dealer=tanai-ner` }]} /></div>
        <p><code>dealer</code> нь <Link href="/hudaldaa">авто худалдааны</Link> хуудасны холбоосын сүүлийн хэсэг. Бичихгүй бол бүх машин орно. Үнэ, гүйлт, зураг нь дутуу машиныг Facebook авдаггүй тул орохгүй.</p>
      </section>

      <section id="file" className="min-w-0">
        <h2>Файлаар холбох</h2>
        <p>Код бичихгүйгээр машинуудаа оруулж болно. Сайт дээрээ ийм JSON файл гаргаад, хаягийг нь бидэнд өгвөл тогтмол татаж шинэчилнэ. Талбарын нэр <a href="#ListingInput">зар нэмэхтэй</a> ижил.</p>
        <div className="my-4"><Code samples={feedCode} /></div>
        <p>Зарагдсан машины <code>status</code>-ыг <code>sold</code> болгоно.</p>
      </section>

      <section id="ai" className="min-w-0">
        <h2>AI туслах</h2>
        <p>MCP дэмждэг AI туслах машин хайж, нэг зарыг нээж, зах зээлийн үнэ асууж чадна. Түлхүүр хэрэггүй, зөвхөн уншина.</p>
        <div className="my-4"><Code samples={mcpCode(absoluteUrl('/api/mcp'))} /></div>
      </section>

      <section id="lavlah" className="min-w-0">
        <h2>Лавлах</h2>
        <p>Бүх хаяг <code className="wrap-anywhere">{api}</code> гэж эхэлнэ. Програмд уншуулах тодорхойлолт: <a href="/api/v1/openapi.json">openapi.json</a></p>
        <div className="mt-4"><Reference doc={openapi()} /></div>
      </section>

      <section id="aldaa" className="min-w-0">
        <h2>Алдаа, хязгаар</h2>
        <p>Түлхүүргүй бол минутад {ANON_PER_MINUTE}, түлхүүртэй бол 60 хүсэлт. Үлдсэн тоо <code>X-RateLimit-Remaining</code> толгойд ирнэ. Илүү хэрэгтэй бол бидэнд хэлээрэй.</p>
        <p>Алдаа үргэлж ийм хэлбэртэй: <code className="break-words">{'{"error": {"code", "message", "fields"}}'}</code>. Програмдаа <code>code</code>-оор нь шалгана уу, <code>message</code> өөрчлөгдөж болно.</p>
        <div className="mt-4"><Errors codes={ERROR_CODES} /></div>
      </section>
    </Prose>
  );
}
