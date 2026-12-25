import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, type Filters } from '@/domain/filters';
import { searchFilters, understandAd, understandSearch, wantedFilters } from '@/domain/understand';

const f = (text: string) => understandSearch(text).filters;

describe('хайлтын үгийг ойлгох', () => {
  it('үнэ', () => {
    expect(f('30 саяас доош приус 41')).toMatchObject({ cars: ['toyota.prius.41'], priceMax: 30_000_000 });
    expect(f('prius 41 30saya hvrtel')).toMatchObject({ cars: ['toyota.prius.41'], priceMax: 30_000_000 });
    expect(f('25-30 сая хайбрид')).toMatchObject({ priceMin: 25_000_000, priceMax: 30_000_000, fuel: ['hybrid'] });
  });
  it('он, гүйлт, төрөл', () => {
    expect(f('2012 оноос хойш приус 30')).toMatchObject({ cars: ['toyota.prius.30'], yearMin: 2012 });
    expect(f('100 мянган км хүртэл гүйлттэй жийп')).toMatchObject({ mileageMax: 100_000, body: ['jeep'] });
  });
  it('өнгө, байршил галигаар', () => {
    const r = f('ulaanbaatar tsagaan prius41 2012 onoos hoish');
    expect(r).toMatchObject({ cars: ['toyota.prius.41'], place: ['ub'], yearMin: 2012 });
    expect(r.color).toContain('white');
  });
  it('лизинг, урьдчилгаа, сарын төлбөр', () => {
    const w = understandSearch('лизингээр урьдчилгаа 10 сая сард 800 мянга');
    expect(w.downMax).toBe(10_000_000);
    expect(w.monthlyMax).toBe(800_000);
  });
  it('хэрэглээ', () => {
    expect(understandSearch('өвөл сайн асдаг бензин бага иддэг машин').uses).toEqual(
      expect.arrayContaining(['winter', 'economy']),
    );
  });
  it('мэндчилгээг хайлт гэж ойлгохгүй', () => {
    expect(understandSearch('сайн байна уу').understood).toBe(false);
  });
});

const THIS_YEAR = new Date().getFullYear();
const RECENT_FROM = new Date().getMonth() < 2 ? THIS_YEAR - 1 : THIS_YEAR;

/** docs/research/01 §7.12: хүмүүсийн бодитоор бичдэг хайлт. Хүлээгээгүй шүүлтүүр нэмэгдвэл ч алдаа. */
const REAL_SEARCHES: [string, Partial<Filters>][] = [
  ['prius 30 20 saya hurtel', { cars: ['toyota.prius.30'], priceMax: 20e6 }],
  ['pruis 41 hotiin dugaartai', { cars: ['toyota.prius.41'], plateRegion: ['ub'] }],
  ['дархан дугаартай приус 30', { cars: ['toyota.prius.30'], plateRegion: ['rural'] }],
  ['орон нутгийн дугаартай приус', { cars: ['toyota.prius'], plateRegion: ['rural'] }],
  ['дугаартай приус 30 дархан', { cars: ['toyota.prius.30'], plate: ['with_plate'], place: ['darkhan'] }],
  ['бартертай 40 сая хүртэл', { barter: true, priceMax: 40e6 }],
  ['25 саяд багтаах бензин бага иддэг машин', { priceMax: 25e6 }],
  ['30 sayad bagtah prius', { cars: ['toyota.prius'], priceMax: 30e6 }],
  ['prius 30 barter', { cars: ['toyota.prius.30'], barter: true }],
  ['приус 41 дугаар аваагүй 30 саяас доош', { cars: ['toyota.prius.41'], plate: ['not_registered'], priceMax: 30e6 }],
  ['ланд 200 хар зөв хүрдтэй дизель', { cars: ['toyota.land-cruiser.200'], color: ['black'], steering: ['left'], fuel: ['diesel'] }],
  ['land 105 mihanik', { cars: ['toyota.land-cruiser.105'], gearbox: ['manual'] }],
  ['harrier 2016 ontoi haibrid lizingtei', { cars: ['toyota.harrier'], yearMin: 2016, yearMax: 2016, fuel: ['hybrid'], leasing: ['any'] }],
  ['12-24 prius 30', { cars: ['toyota.prius.30'], yearMin: 2012, yearMax: 2012, importMin: 2024, importMax: 2024 }],
  ['8/13 land 100', { cars: ['toyota.land-cruiser.100'], yearMin: 2008, yearMax: 2008, importMin: 2013, importMax: 2013 }],
  ['prius 12 19', { cars: ['toyota.prius'], yearMin: 2012, yearMax: 2012, importMin: 2019, importMax: 2019 }],
  ['сая орж ирсэн alphard', { cars: ['toyota.alphard'], importMin: RECENT_FROM }],
  ['saya orj irsen prius', { cars: ['toyota.prius'], importMin: RECENT_FROM }],
  ['сай 2011', { cars: ['toyota.sai'], yearMin: 2011, yearMax: 2011 }],
  ['хар салонтой цагаан camry 55', { cars: ['toyota.camry.55'], color: ['white', 'pearl'] }],
  ['цахилгаан машин 10 жил болоогүй', { fuel: ['electric'], yearMin: THIS_YEAR - 10 }],
  ['10 жилээс дээш болоогүй', { yearMin: THIS_YEAR - 10 }],
  ['10 жилээс хуучин', { yearMax: THIS_YEAR - 10 }],
  ['prado 150 80-90s belneer', { cars: ['toyota.land-cruiser-prado.150'], priceMin: 80e6, priceMax: 90e6 }],
  ['50 мянгаас бага гүйлттэй аква', { cars: ['toyota.aqua'], mileageMax: 50_000 }],
  ['хагас цахилгаан 2020', { fuel: ['plugin'], yearMin: 2020, yearMax: 2020 }],
  ['ланд 200 150', { cars: ['toyota.land-cruiser.200'], priceMin: 120e6, priceMax: 157.5e6 }],
  ['20-30 приус', { cars: ['toyota.prius'], priceMin: 20e6, priceMax: 30e6 }],
    ['20–30 сая', { priceMin: 20e6, priceMax: 30e6 }],
  ['12-15 оны приус', { cars: ['toyota.prius'], yearMin: 2012, yearMax: 2015 }],
  ['механик 80', { cars: ['toyota.land-cruiser.80'], gearbox: ['manual'] }],
  ['газ приус', { cars: ['toyota.prius'], fuel: ['gas'] }],
  ['газ 66', { cars: ['gaz.66'] }],
  ['п30 цагаан', { cars: ['toyota.prius.30'], color: ['white', 'pearl'] }],
  ['2024 онд орж ирсэн приус', { cars: ['toyota.prius'], importMin: 2024, importMax: 2024 }],
  ['орос номертой машин', { plate: ['not_registered'] }],
  ['33aas doosh', { priceMax: 33e6 }],
  ['rx', { cars: ['lexus.rx'] }],
  ['rx 2015', { cars: ['lexus.rx'], yearMin: 2015, yearMax: 2015 }],
  ['es', { cars: ['lexus.es'] }],
  ['fit', { cars: ['honda.fit'] }],
  ['фит 2014', { cars: ['honda.fit'], yearMin: 2014, yearMax: 2014 }],
  ['виш 10 сая хүртэл', { cars: ['toyota.wish'], priceMax: 10e6 }],
  ['note', { cars: ['nissan.note'] }],
  ['harrier rx хоёрын ялгаа', { cars: ['toyota.harrier', 'lexus.rx'] }],
  ['prado gx', { cars: ['toyota.land-cruiser-prado'] }],
  ['41', { cars: ['toyota.prius.41'] }],
  ['41 приус', { cars: ['toyota.prius.41'] }],
  ['200 ланд 2012', { cars: ['toyota.land-cruiser.200'], yearMin: 2012, yearMax: 2012 }],
  ['30 сая', { priceMin: 24e6, priceMax: 31.5e6 }],
  ['газтай приус 30', { cars: ['toyota.prius.30'], fuel: ['gas'] }],
  ['газ 69', { cars: ['uaz.hunter'] }],
  ['солонгос машин', { cars: ['hyundai', 'kia', 'ssangyong', 'genesis'] }],
  ['солонгос sonata', { cars: ['hyundai.sonata'] }],
  ['япон жийп', { body: ['jeep'] }],
];

describe('бодит хайлтууд', () => {
  it.each(REAL_SEARCHES)('%s', (text, want) => {
    expect(wantedFilters(understandSearch(text))).toEqual({ ...EMPTY_FILTERS, ...want });
  });
  it('төсвийг ойролцоогоор ойлгож, хүссэн үнийг санана', () => {
    const w = understandSearch('darhand 15s mashin');
    expect(w).toMatchObject({ budget: 15e6, filters: { place: ['darkhan'] } });
    expect(understandSearch('25s dotor jiip 4wd').filters).toMatchObject({ body: ['jeep'], drive: ['awd'], priceMax: 25e6 });
  });
  it.each([
    ['харрьер', { cars: ['toyota.harrier'], color: [] }],
    ['приус 61', { cars: ['toyota.prius.61'] }],
    ['NX300h', { cars: ['lexus.nx.300h'] }],
    ['экстриал', { cars: ['nissan.x-trail'] }],
    ['WV', { cars: ['volkswagen'] }],
    ['өвгөн портер', { cars: ['hyundai.porter'] }],
    ['цагаан салонтой хар краун', { cars: ['toyota.crown'], color: ['black'] }],
    ['краун 210', { cars: ['toyota.crown.210'], priceMin: null, priceMax: null }],
    ['prius 30 20', { cars: ['toyota.prius.30', 'toyota.prius.20'], yearMin: null }],
    ['сайн машин 2011', { cars: [], yearMin: 2011 }],
    ['харах', { color: [] }],
    ['газар', { fuel: [], cars: [] }],
    ['газ', { fuel: ['gas'], cars: [] }],
    ['бид 5 хүнтэй айл', { cars: [], seatsMin: 5 }],
    ['хүйтэнд сул биш машин', { cars: [] }],
    ['мини вэн', { cars: [], body: ['family'] }],
    ['1800 куб', { cars: [], engineMin: 1740 }],
    ['xss', { cars: [] }],
    ['hot dotor unah mashin 25 say hurtel', { cars: [], priceMax: 25e6 }],
  ])('андуурдаг үг: %s', (text, want) => {
    expect(f(text)).toMatchObject(want);
  });
});

describe('хайлтын хуудасны шүүлтүүр', () => {
  const page = (text: string) => searchFilters(understandSearch(text));
  it('зориулалтыг хамгийн ойр шүүлтүүрээр нь орлуулна', () => {
    expect(page('30 саяд багтах гэр бүлийн машин')).toEqual({ ...EMPTY_FILTERS, body: ['family'], priceMax: 30e6 });
    expect(page('бензин бага иддэг жижиг машин')).toEqual({ ...EMPTY_FILTERS, body: ['small'], fuel: ['hybrid'] });
    expect(page('хөдөө явах машин')).toEqual({ ...EMPTY_FILTERS, drive: ['awd'] });
  });
  it('загвараа хэлсэн бол дахин шүүхгүй, шүүж болохгүйг зөвлөхөд үлдээнэ', () => {
    expect(page('хөдөө явах приус')).toEqual({ ...EMPTY_FILTERS, cars: ['toyota.prius'] });
    expect(page('анхны машин')).toEqual(EMPTY_FILTERS);
  });
});

describe('зарын бичвэрийг ойлгох', () => {
  it('энгийн үгтэй адил нэрийг машин өөрөөр нь хэлээгүй үед л таньна', () => {
    expect(understandAd('Фит зарна 2014/2022 хар өнгөтэй 12.5 сая').car).toMatchObject({ make: 'honda', model: 'fit' });
    expect(understandAd('Приус 30 2010 он 16 сая fit байна').car).toMatchObject({ model: 'prius', series: '30' });
    expect(understandAd('Орос машин зарна 5 сая').car).toBeNull();
  });
  it('Facebook-ээс хуулсан зар', () => {
    const ad = understandAd('sonata dn8 lpg 2020 on 38 say 120000km 99887766 songino hairhan');
    expect(ad.car).toMatchObject({ make: 'hyundai', model: 'sonata', series: 'DN8' });
    expect(ad).toMatchObject({
      year: 2020, price: 38_000_000, mileage: 120_000, fuel: 'gas', phone: '99887766', aimag: 'ub', district: 'shd',
    });
  });
  it.each([
    ['Prius 30 12/24 хар салонтой цагаан 18.5 сая 99112233', { year: 2012, importYear: 2024, color: 'white', price: 18.5e6, phone: '99112233' }],
    ['Prius 41 11_21on 28с 172к', { year: 2011, importYear: 2021, price: 28e6, mileage: 172_000 }],
    ['land cruiser 200 хар 150 saya 2010 mihanik', { year: 2010, price: 150e6, gearbox: 'manual', color: 'black' }],
    ['Aqua 2014 сая орж ирсэн дугаар аваагүй 21 сая', { year: 2014, price: 21e6, plate: 'not_registered' }],
    ['сай 2011 17s', { year: 2011, price: 17e6 }],
    ['Приус 30 2010/2022 УБ дугаартай, 16 сая, бартер сонсоно', { price: 16e6, plate: 'with_plate', plateRegion: 'ub', barter: true, aimag: null }],
    ['Приус 30 2010 дархан дугаартай 15 сая бартер хийхгүй', { plate: 'with_plate', plateRegion: 'rural', barter: false, aimag: null }],
    ['Приус 20 7,5сая тохирно, шаргал салонтой хар', { price: 7.5e6, negotiable: true, color: 'black' }],
    ['camry 2.0s 2015 35 saya', { year: 2015, price: 35e6, engineCc: 2000 }],
    ['Harrier 2013-2019 онтой zuv hurdtei une 45', { year: 2013, importYear: 2019, price: 45e6, steering: 'left' }],
  ])('%s', (text, want) => {
    expect(understandAd(text)).toMatchObject(want);
  });
});
