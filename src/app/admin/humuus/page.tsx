import { ActionButton, FormButton } from '@/components/admin/actions';
import { Box, Empty, Heading, Pager, query } from '@/components/admin/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Tag } from '@/components/ui/signs';
import { ROLES, type Role } from '@/db/schema';
import { formatDate, formatNumber } from '@/domain/format';
import { adminPage, allDealers, apiKeyList, findUsers, pageOf, phoneText, type Person } from '@/server/admin';
import { ban, changeRole, linkDealer, revokeApiKey, verifyDealer, verifyPhone } from '../actions';

const ROLE: Record<Role, string> = { user: 'Хэрэглэгч', moderator: 'Модератор', admin: 'Админ' };
type Option = { value: string; label: string };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const u = await adminPage('/admin/humuus');
  const sp = await searchParams;
  const q = sp.q?.trim() ?? '';
  const [people, dealers, keys] = await Promise.all([findUsers(u, { q, page: pageOf(sp.page) }), allDealers(u), apiKeyList(u)]);
  const options = [{ value: '', label: 'Аль нь ч биш' }, ...dealers.map((d) => ({ value: String(d.id), label: d.name }))];
  const nameOf = new Map(dealers.map((d) => [d.id, d.name]));
  return (
    <>
      <Heading title="Хүмүүс" />
      <form action="/admin/humuus" role="search" className="flex gap-2">
        <Input type="search" name="q" defaultValue={q} aria-label="Нэр, имэйл эсвэл утас" placeholder="Нэр, имэйл, утас" autoComplete="off" />
        <Button type="submit">Хайх</Button>
      </form>
      <p className="my-3 text-muted">{people.total} хүн</p>
      {people.rows.length
        ? (
          <ul className="grid grid-cols-1 gap-2.5">
            {people.rows.map((p) => <li key={p.id}><PersonRow p={p} self={p.id === u.id} options={options} dealer={p.dealerId ? nameOf.get(p.dealerId) : undefined} /></li>)}
          </ul>
        )
        : <Empty>Тохирох хүн алга. Нэр, имэйл эсвэл 8 оронтой утсаар хайна уу.</Empty>}
      <Pager {...people} href={(page) => query('/admin/humuus', { q, page })} />

      <section aria-labelledby="dealers" className="mt-9">
        <h2 id="dealers" className="mb-3">Авто худалдаа</h2>
        {dealers.length
          ? (
            <ul className="grid grid-cols-1 gap-2.5">
              {dealers.map((d) => (
                <li key={d.id}>
                  <Box className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex flex-wrap items-center gap-2">
                      <b>{d.name}</b>{d.verified ? <Tag tone="good">Баталгаажсан</Tag> : <Tag>Баталгаажаагүй</Tag>}
                    </p>
                    <ActionButton label={d.verified ? 'Баталгааг цуцлах' : 'Баталгаажуулах'} action={verifyDealer.bind(null, d.id, !d.verified)}
                      done={d.verified ? 'Баталгааг цуцаллаа.' : 'Авто худалдааг баталгаажууллаа.'}
                      ask={{ title: d.verified ? 'Баталгааг цуцлах уу?' : 'Авто худалдааг баталгаажуулах уу?', text: d.verified ? `${d.name}-ийн хуудаснаас баталгааны тэмдэг арилна.` : `${d.name}-ийн хуудсанд баталгааны тэмдэг гарна. Бичиг баримтыг нь шалгасан эсэхээ нягтална уу.`, yes: d.verified ? 'Цуцлах' : 'Баталгаажуулах' }} />
                  </Box>
                </li>
              ))}
            </ul>
          )
          : <Empty>Авто худалдаа бүртгээгүй байна.</Empty>}
      </section>

      <section aria-labelledby="keys" className="mt-9">
        <h2 id="keys" className="mb-3">API түлхүүр</h2>
        {keys.length
          ? (
            <ul className="grid grid-cols-1 gap-2.5">
              {keys.map((k) => (
                <li key={k.id}>
                  <Box className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <b className="break-words">{k.name}</b>{k.revokedAt ? <Tag tone="bad">Цуцалсан</Tag> : <Tag tone="good">Идэвхтэй</Tag>}
                      </p>
                      <p className="flex flex-wrap gap-x-3 text-[.9375rem] break-all text-muted">
                        <span>{k.owner}</span><span>{k.prefix}...</span><span>{k.scopes.includes('write') ? 'Унших, бичих' : 'Зөвхөн унших'}</span>
                        <span>{formatNumber(k.calls)} хүсэлт</span>{k.lastUsedAt && <span>Сүүлд {formatDate(k.lastUsedAt)}</span>}
                      </p>
                    </div>
                    {!k.revokedAt && (
                      <ActionButton label="Цуцлах" kind="stop" action={revokeApiKey.bind(null, k.id)} done="Түлхүүрийг цуцаллаа."
                        ask={{ title: 'Түлхүүрийг цуцлах уу?', text: `${k.owner}-ийн «${k.name}» түлхүүрээр холбогдсон систем тэр даруй тасарна. Буцаах боломжгүй.`, yes: 'Цуцлах' }} />
                    )}
                  </Box>
                </li>
              ))}
            </ul>
          )
          : <Empty>Түлхүүр үүсгээгүй байна.</Empty>}
      </section>
    </>
  );
}

function PersonRow({ p, self, options, dealer }: { p: Person; self: boolean; options: Option[]; dealer?: string }) {
  const name = p.name || 'Нэргүй';
  return (
    <Box>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <b className="break-words">{name}</b>
          {p.role !== 'user' && <Tag tone="good">{ROLE[p.role]}</Tag>}
          {p.banned && <Tag tone="bad">Хориглосон</Tag>}
          {dealer && <Tag>{dealer}</Tag>}
          {self && <Tag>Та</Tag>}
        </p>
        <p className="mt-1 text-[.9375rem] break-all text-muted">{p.email}</p>
        <p className="flex flex-wrap gap-x-3 text-[.9375rem] text-muted">
          <span>{phoneText(p.phone)}{p.phone && (p.phoneVerifiedAt ? ', баталгаажсан' : ', баталгаажаагүй')}</span>
          <span>{p.listings} зар</span><span>{formatDate(p.createdAt)}-нд бүртгүүлсэн</span>
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {p.phone && (
          <ActionButton label={p.phoneVerifiedAt ? 'Утасны баталгааг цуцлах' : 'Утас баталгаажуулах'} action={verifyPhone.bind(null, p.id, !p.phoneVerifiedAt)}
            done={p.phoneVerifiedAt ? 'Утасны баталгааг цуцаллаа.' : 'Утсыг баталгаажууллаа.'} />
        )}
        <FormButton label="Авто худалдаатай холбох" title={`${name}: авто худалдаа`} id={`dealer-${p.id}`} action={linkDealer.bind(null, p.id)} submit="Хадгалах" done="Хадгаллаа."
          fields={[{ name: 'dealerId', label: 'Авто худалдаа', type: 'select', value: p.dealerId, options, hint: 'Холбосон хүн тэр худалдааны бүх зарыг удирдана' }]} />
        {!self && (
          <>
            <FormButton label="Эрх солих" title={`${name}: эрх`} id={`role-${p.id}`} action={changeRole.bind(null, p.id)} submit="Эрхийг хадгалах" done="Эрхийг сольж хадгаллаа."
              fields={[{ name: 'role', label: 'Эрх', type: 'select', value: p.role, options: ROLES.map((r) => ({ value: r, label: ROLE[r] })), hint: 'Админ бүх тохиргоо, төлбөрийг удирдана' }]} />
            <ActionButton label={p.banned ? 'Хоригийг цуцлах' : 'Хориглох'} kind={p.banned ? 'plain' : 'stop'} action={ban.bind(null, p.id, !p.banned)}
              done={p.banned ? 'Хоригийг цуцаллаа.' : 'Хориглолоо.'}
              ask={p.banned
                ? { title: 'Хоригийг цуцлах уу?', text: `${name} дахин нэвтэрч чадна. Нуугдсан зарууд нь «Хянах» хэсэгт хүлээсээр байна.`, yes: 'Цуцлах' }
                : { title: `${name}-г хориглох уу?`, text: 'Бүх төхөөрөмжөөс нь гарна. Идэвхтэй зарууд нь хайлтаас нуугдаж, хянах дараалалд орно.', yes: 'Тийм, хориглох' }} />
          </>
        )}
      </div>
    </Box>
  );
}
