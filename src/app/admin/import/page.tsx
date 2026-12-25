import { ActionButton, ActionForm } from '@/components/admin/actions';
import { Box, Empty, Heading } from '@/components/admin/parts';
import { Tag } from '@/components/ui/signs';
import type { ImportRun } from '@/db/schema';
import { formatDateTime, formatNumber } from '@/domain/format';
import { dealerOptions, importOverview, redact, staffPage } from '@/server/admin';
import { addFeed, importNow, importToggle } from '../actions';

export const maxDuration = 300;

export default async function ImportPage() {
  const u = await staffPage('/admin/import');
  const [sources, dealers] = await Promise.all([importOverview(u), dealerOptions()]);
  return (
    <>
      <Heading title="Импорт">Өөр сайтын машиныг автоматаар татах эх сурвалжууд.</Heading>
      {!sources.length && <Empty>Эх сурвалж алга. Доорх маягтаар нэмнэ үү.</Empty>}
      <ul className="grid grid-cols-1 gap-3">
        {sources.map(({ source: s, runs }) => (
          <li key={s.id}>
            <Box>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-2xl!">{s.name}</h2>
                  <p className="text-[.9375rem] break-all text-muted">{redact(s.url)}</p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-2">
                    <Tag tone={s.enabled ? 'good' : 'plain'}>{s.enabled ? `${s.everyMinutes} минут тутам татна` : 'Зогсоосон'}</Tag>
                    <span className="text-[.9375rem] text-muted">{s.lastRunAt ? `Сүүлд ${formatDateTime(s.lastRunAt)}` : 'Хараахан татаагүй'}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton label="Одоо татах" kind="main" action={importNow.bind(null, s.id)} done="Татаж дууслаа." />
                  <ActionButton label={s.enabled ? 'Зогсоох' : 'Асаах'} action={importToggle.bind(null, s.id, !s.enabled)}
                    done={s.enabled ? 'Автомат таталтыг зогсоолоо.' : 'Автомат таталтыг асаалаа.'} />
                </div>
              </div>
              {runs.length
                ? <ul className="mt-3 divide-y divide-line border-t border-line">{runs.map((r) => <Run key={r.id} run={r} />)}</ul>
                : <p className="mt-3 border-t border-line pt-3 text-muted">Ажиллалтын бүртгэл алга. «Одоо татах» дарж шалгана уу.</p>}
            </Box>
          </li>
        ))}
      </ul>
      <section aria-labelledby="add" className="mt-9 max-w-xl">
        <h2 id="add" className="mb-3">Шинэ эх сурвалж нэмэх</h2>
        <Box>
          <ActionForm id="feed" action={addFeed} submit="Эх сурвалж нэмэх" done="Эх сурвалж нэмлээ. «Одоо татах» дарж шалгана уу." fields={[
            { name: 'name', label: 'Нэр' },
            { name: 'url', label: 'Хаяг', type: 'url', hint: 'https:// хаягтай, JSON хэлбэрийн жагсаалт' },
            { name: 'dealerId', label: 'Авто худалдаа', type: 'select', options: [{ value: '', label: 'Аль нь ч биш' }, ...dealers.map((d) => ({ value: String(d.id), label: d.name }))] },
            { name: 'everyMinutes', label: 'Хэдэн минут тутам татах', type: 'number', value: 15 },
          ]} />
        </Box>
      </section>
    </>
  );
}

function Run({ run: r }: { run: ImportRun }) {
  const counts = [['Үзсэн', r.seen], ['Шинэ', r.created], ['Шинэчилсэн', r.updated], ['Зарагдсан', r.sold], ['Буулгасан', r.removed], ['Өөрчлөлтгүй', r.skipped]] as const;
  return (
    <li className="py-2.5">
      <p className="flex flex-wrap items-center gap-2">
        <Tag tone={r.status === 'ok' ? 'good' : r.status === 'failed' ? 'bad' : 'plain'}>{r.status === 'ok' ? 'Амжилттай' : r.status === 'failed' ? 'Амжилтгүй' : 'Татаж байна'}</Tag>
        <span className="text-[.9375rem]">{formatDateTime(r.startedAt)}</span>
      </p>
      {r.status === 'ok' && <p className="mt-1 flex flex-wrap gap-x-3 text-[.9375rem] text-muted">{counts.map(([label, n]) => <span key={label}>{label} {formatNumber(n)}</span>)}</p>}
      {r.error && <p className="mt-1 break-words text-stop">{redact(r.error).slice(0, 300)}</p>}
      {r.notes.length > 0 && (
        <details className="mt-1">
          <summary className="min-h-11 content-center font-semibold">Тэмдэглэл: {r.notes.length}</summary>
          <ul className="grid gap-1 text-[.9375rem]">
            {r.notes.slice(0, 50).map((n, i) => <li key={i} className="break-words"><b>{n.name || n.externalId}</b> {redact(n.note)}</li>)}
          </ul>
        </details>
      )}
    </li>
  );
}
