import { ActionButton, ActionForm, type FieldSpec } from '@/components/admin/actions';
import { Box, Empty, Heading } from '@/components/admin/parts';
import { Tag } from '@/components/ui/signs';
import { formatDateTime } from '@/domain/format';
import { adminPage, redact } from '@/server/admin';
import { connected, onVercel } from '@/server/env';
import { JOBS, jobStates, type JobState } from '@/server/jobs';
import { getSetting } from '@/server/settings';
import { chatMenu, saveBoost, saveListingRules, savePlans } from '../actions';

/** Зөвхөн хувьсагчийн нэр: утгыг нь хэзээ ч уншиж гаргахгүй. */
const LINKS = [
  { key: 'google', label: 'Google нэвтрэлт', need: 'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET' },
  { key: 'claude', label: 'Claude зөвлөх', need: 'ANTHROPIC_API_KEY' },
  { key: 'qpay', label: 'QPay', need: 'QPAY_CLIENT_ID, QPAY_CLIENT_SECRET, QPAY_INVOICE_CODE' },
  { key: 'bank', label: 'Банкны шилжүүлэг', need: 'BANK_NAME, BANK_ACCOUNT, BANK_OWNER' },
  { key: 'messenger', label: 'Messenger бот', need: 'MESSENGER_PAGE_ACCESS_TOKEN, MESSENGER_APP_SECRET, MESSENGER_VERIFY_TOKEN' },
  { key: 'facebookAds', label: 'Facebook зар', need: 'FB_ADS_ACCESS_TOKEN, FB_AD_ACCOUNT_ID, FB_PAGE_ID' },
  { key: 'supabase', label: 'Supabase зураг', need: 'SUPABASE_URL, SUPABASE_SECRET_KEY' },
  { key: 'cloudinary', label: 'Cloudinary зураг', need: 'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET' },
  { key: 'contact', label: 'Сайт дээр харагдах утас, имэйл', need: 'NEXT_PUBLIC_SUPPORT_PHONE, NEXT_PUBLIC_SUPPORT_EMAIL' },
] as const;

export default async function SettingsPage() {
  await adminPage('/admin/tohirgoo');
  const [plans, boost, rules, states] = await Promise.all([getSetting('vipPlans'), getSetting('boost'), getSetting('listing'), jobStates()]);
  const stateOf = new Map(states.map((s) => [s.key.slice('job:'.length), s]));
  const planFields: FieldSpec[] = plans.flatMap((p, i) => [
    { name: `${i}.name`, label: `${i + 1}-р багцын нэр`, value: p.name },
    { name: `${i}.days`, label: 'Хоног', type: 'number', value: p.days },
    { name: `${i}.price`, label: 'Үнэ, ₮', type: 'number', value: p.price },
    { name: `${i}.adBudget`, label: 'Үүнээс Facebook-ийн зарт, ₮', type: 'number', value: p.adBudget },
  ]);
  return (
    <>
      <Heading title="Тохиргоо" />
      <div className="grid max-w-3xl gap-9">
        <section aria-labelledby="plans">
          <h2 id="plans" className="mb-3">VIP багц</h2>
          <Box>
            {/* Дөрвөн талбар нэг багц: өргөн дэлгэцэнд нэг мөрөнд. */}
            <ActionForm id="plans" action={savePlans.bind(null, plans.map((p) => p.id))} fields={planFields} submit="Багцыг хадгалах" done="Багцыг хадгаллаа."
              className="sm:grid-cols-4 sm:items-end sm:[&>button]:col-span-full" />
          </Box>
        </section>
        <section aria-labelledby="boost">
          <h2 id="boost" className="mb-3">Facebook зарцуулалт</h2>
          <Box>
            <ActionForm id="boost" action={saveBoost} submit="Зарцуулалтыг хадгалах" done="Зарцуулалтын тохиргоог хадгаллаа." fields={[
              { name: 'enabled', label: 'VIP зарыг Facebook-т түгээх. Унтраавал багцын үнээс Facebook-ийн дүн хасагдана.', type: 'check', value: boost.enabled },
              { name: 'monthlyCap', label: 'Нэг сарын дээд дүн, ₮', type: 'number', value: boost.monthlyCap, hint: '0-ээс 100 сая ₮ хүртэл' },
              { name: 'usdRate', label: '1 ам.долларын ханш, ₮', type: 'number', value: boost.usdRate, hint: '2,000-аас 10,000 хүртэл' },
            ]} />
          </Box>
        </section>
        <section aria-labelledby="rules">
          <h2 id="rules" className="mb-3">Энгийн зар</h2>
          <Box>
            <ActionForm id="rules" action={saveListingRules} submit="Дүрмийг хадгалах" done="Зарын дүрмийг хадгаллаа." fields={[
              { name: 'days', label: 'Зар хэдэн хоног харагдах', type: 'number', value: rules.days },
              { name: 'freePerDay', label: 'Нэг хүн өдөрт хэдэн зар нэмэх', type: 'number', value: rules.freePerDay },
            ]} />
          </Box>
        </section>
        <section aria-labelledby="links">
          <h2 id="links" className="mb-1">Холболт</h2>
          <p className="mb-3 text-muted">{onVercel
            ? 'Түлхүүрээ Vercel дээр «Settings», «Environment Variables» хэсэгт нэмээд, «Deployments» хэсгийн хамгийн дээд мөрийн гурван цэгээс «Redeploy» дарна.'
            : 'Түлхүүрийг серверийн .env.local файлд бичиж, серверээ дахин асаана.'}</p>
          <Box>
            <ul className="divide-y divide-line">
              {LINKS.map((l) => {
                const on = connected[l.key]();
                const [yes, no] = l.key === 'contact' ? ['Бичсэн', 'Бичээгүй'] : ['Холбогдсон', 'Холбогдоогүй'];
                return (
                  <li key={l.key} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="flex flex-wrap items-center justify-between gap-2"><b>{l.label}</b><Tag tone={on ? 'good' : 'plain'}>{on ? yes : no}</Tag></p>
                    {!on && <p className="text-[.9375rem] break-all text-muted">Хэрэгтэй: {l.need}</p>}
                    {on && l.key === 'messenger' && (
                      <div className="mt-2">
                        <ActionButton label="Чатын цэс тавих" action={chatMenu} done="Чатын цэс тавилаа."
                          ask={{ title: 'Чатын цэс тавих уу?', text: 'Facebook хуудасны чатад «Зар нэмэх», «Машин хайх» цэс нэмнэ. Үргэлжлүүлэх үү?', yes: 'Үргэлжлүүлэх' }} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Box>
        </section>
        <section aria-labelledby="jobs">
          <h2 id="jobs" className="mb-3">Давтан ажил</h2>
          {!states.length && <Empty>Ажил хараахан ажиллаагүй. Хагас минутын дараа дахин нээгээрэй.</Empty>}
          <Box>
            <ul className="divide-y divide-line">
              {JOBS.map((job) => {
                const row = stateOf.get(job.name);
                const s = row?.value as Partial<JobState> | undefined;
                return (
                  <li key={job.name} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="flex flex-wrap items-center justify-between gap-2">
                      <b>{job.label}</b>
                      <Tag tone={s?.ok === false ? 'bad' : s?.ok ? 'good' : 'plain'}>{s?.ok === false ? 'Алдаатай' : s?.ok ? 'Хэвийн' : 'Хүлээж байна'}</Tag>
                    </p>
                    <p className="text-[.9375rem] text-muted">{job.every} минут тутам{row && `, сүүлд ${formatDateTime(row.updatedAt)}`}</p>
                    {s?.error && <p className="text-[.9375rem] break-words text-stop">{redact(s.error).slice(0, 300)}</p>}
                  </li>
                );
              })}
            </ul>
          </Box>
        </section>
      </div>
    </>
  );
}
