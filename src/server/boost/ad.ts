import type { BoostCall, Listing } from '@/db/schema';
import { absoluteUrl } from '@/config/site';
import { carTitle } from '@/domain/cars';
import { formatKm, formatPrice, formatYears } from '@/domain/format';
import { FUELS, labelOf } from '@/domain/options';
import { placeLabel } from '@/domain/places';
import { shareImage } from '@/lib/listing';

/** Зарын бичвэр, төсөв, Facebook руу явах хүсэлтийн бие. Цэвэр функц: dry_run, live, урьдчилан харах гурвуулаа үүнийг ашиглана. */

/** Click-д хамаарах доод хэмжээ: өдөрт $2.50. */
const MIN_CENTS_PER_DAY = 250;

/** Facebook төгрөгөөр төсөв авдаггүй. Цент рүү доош нь бөөрөнхийлж, өдрийн доод хэмжээнд хүрэх хоногоор явуулна. */
export function budgetOf(budget: number, days: number, usdRate: number): { cents: number; runDays: number } {
  const cents = Math.floor((budget / usdRate) * 100);
  return { cents, runDays: Math.max(1, Math.min(days, Math.floor(cents / MIN_CENTS_PER_DAY))) };
}

type Car = Pick<Listing, 'id' | 'makeName' | 'modelName' | 'series' | 'year' | 'importYear' | 'price' | 'mileage' | 'fuel' | 'aimag' | 'district' | 'photos'>;

/** Зөвхөн зарын талбаруудаас. Зарагчийн чөлөөт бичвэр, зээл, амлалт орохгүй. */
export function adText(l: Car): { message: string; name: string; description: string } {
  const facts = [l.mileage !== null && formatKm(l.mileage), labelOf(FUELS, l.fuel).toLowerCase(), placeLabel(l.aimag, l.district)].filter(Boolean).join(', ');
  return {
    message: [`${carTitle(l)}, ${formatYears(l.year, l.importYear)}`, formatPrice(l.price), facts].filter(Boolean).map((s) => `${s}.`).join(' '),
    name: `${carTitle(l)}, ${l.year}`,
    description: 'Зураг, үзүүлэлт, утсыг сайтаас үзнэ үү',
  };
}

export type AdPlan = {
  boostId: number; listing: Car; landingUrl: string; accountId: string; pageId: string;
  cents: number; runDays: number; endsAt: Date;
};
export type AdIds = { campaignId: string | null; adSetId: string | null; creativeId: string | null; adId: string | null };
export const CREATE_STEPS = ['campaign', 'adset', 'creative', 'ad'] as const;
export type CreateStep = (typeof CREATE_STEPS)[number];
export const ID_OF = { campaign: 'campaignId', adset: 'adSetId', creative: 'creativeId', ad: 'adId' } as const satisfies Record<CreateStep, keyof AdIds>;

const fbTime = (d: Date) => d.toISOString().replace(/\.\d+Z$/, '+0000');
const post = (step: string, path: string, body: unknown): BoostCall => ({ step, method: 'POST', path, body });

export function createRequest(step: CreateStep, p: AdPlan, ids: AdIds): BoostCall {
  const name = `VIP car ${p.listing.id} boost ${p.boostId}`;
  const account = `act_${p.accountId.replace(/^act_/, '')}`;
  if (step === 'campaign') {
    return post(step, `${account}/campaigns`, {
      name, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: [], is_adset_budget_sharing_enabled: false,
    });
  }
  if (step === 'adset') {
    return post(step, `${account}/adsets`, {
      name: `${name} / MN / ${p.runDays}d`, campaign_id: ids.campaignId, lifetime_budget: p.cents, end_time: fbTime(p.endsAt),
      billing_event: 'IMPRESSIONS', optimization_goal: 'LINK_CLICKS', bid_strategy: 'LOWEST_COST_WITHOUT_CAP', destination_type: 'WEBSITE',
      targeting: {
        geo_locations: { countries: ['MN'] }, age_min: 18, publisher_platforms: ['facebook'], targeting_automation: { advantage_audience: 1 },
      },
      status: 'PAUSED',
    });
  }
  if (step === 'creative') {
    const photo = p.listing.photos[0];
    return post(step, `${account}/adcreatives`, {
      name,
      object_story_spec: {
        page_id: p.pageId,
        link_data: {
          link: p.landingUrl, ...adText(p.listing), ...(photo && { picture: absoluteUrl(shareImage(photo.src)) }),
          call_to_action: { type: 'LEARN_MORE', value: { link: p.landingUrl } },
        },
      },
      url_tags: `utm_source=facebook&utm_medium=paid&utm_campaign=vip_${p.boostId}`,
      degrees_of_freedom_spec: {
        creative_features_spec: Object.fromEntries(
          ['product_extensions', 'inline_comment', 'adapt_to_placement', 'description_automation'].map((k) => [k, { enroll_status: 'OPT_OUT' }]),
        ),
      },
    });
  }
  return post(step, `${account}/ads`, { name, adset_id: ids.adSetId, creative: { creative_id: ids.creativeId }, status: 'PAUSED' });
}

/** Шалгалт давсны дараа. Хугацааг эндээс эхлүүлж тоолно; ad set-ийг нэг дуудлагаар засна (30 секундэд нэг л удаа засаж болно). */
export const activateRequests = (ids: AdIds, endsAt: Date): BoostCall[] => [
  post('activate_adset', ids.adSetId ?? '', { end_time: fbTime(endsAt), status: 'ACTIVE' }),
  post('activate_campaign', ids.campaignId ?? '', { status: 'ACTIVE' }),
  post('activate_ad', ids.adId ?? '', { status: 'ACTIVE' }),
];
export const stopRequest = (adId: string): BoostCall => post('stop', adId, { status: 'PAUSED' });

/** dry_run: Facebook-ээс ирэх дугааруудын оронд тэмдэглэгээ тавьсан бүх хүсэлт, дарааллаараа. */
export function dryRunCalls(p: AdPlan): BoostCall[] {
  const ids: AdIds = { campaignId: '{CAMPAIGN_ID}', adSetId: '{ADSET_ID}', creativeId: '{CREATIVE_ID}', adId: '{AD_ID}' };
  return [...CREATE_STEPS.map((s) => createRequest(s, p, ids)), ...activateRequests(ids, p.endsAt)];
}
