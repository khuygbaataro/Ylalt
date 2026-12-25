import { describe, expect, it } from 'vitest';
import { inApp, outsideLink } from '@/lib/in-app';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83';
const URL_ = 'https://ylalt.test/nevtreh?next=%2Fzar-oruulah%3Fid%3D5';

describe('Facebook мэтийн доторх browser', () => {
  it.each([
    [`${ANDROID} [FB_IAB/FB4A;FBAV/490.0.0.50.80;]`, 'Facebook'],
    [`${ANDROID} [FB_IAB/Orca-Android;FBAV/485.0.0.71.109;]`, 'Messenger'],
    [`${ANDROID} Instagram 360.0.0.52.192 Android (34/14; 450dpi; 1080x2125; samsung; SM-A546E; mn_MN)`, 'Instagram'],
    [ANDROID, 'Энэ програм'],
    [`${IPHONE} [FBAN/FBIOS;FBAV/490.0.0.37.104;FBDV/iPhone15,3;FBSN/iOS;FBSV/18.1;FBLC/mn_MN]`, 'Facebook'],
    [`${IPHONE} [FBAN/MessengerForiOS;FBAV/485.0.0.42.110;FBDV/iPhone15,3]`, 'Messenger'],
    [`${IPHONE} Instagram 360.0.0.30.109 (iPhone15,3; iOS 18_1; mn_MN; scale=3.00)`, 'Instagram'],
  ])('%s', (agent, app) => expect(inApp(agent)).toBe(app));

  it.each([
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    '',
  ])('жирийн браузер: %s', (agent) => expect(inApp(agent)).toBeNull());

  it('утас бүрт тохирох холбоосоор яг тэр хуудсыг нээнэ', () => {
    expect(outsideLink(URL_, `${ANDROID} [FB_IAB/FB4A;]`)).toBe('intent://ylalt.test/nevtreh?next=%2Fzar-oruulah%3Fid%3D5#Intent;scheme=https;end');
    expect(outsideLink(URL_, `${IPHONE} [FBAN/FBIOS;]`)).toBe('x-safari-https://ylalt.test/nevtreh?next=%2Fzar-oruulah%3Fid%3D5');
    expect(outsideLink(URL_, `${IPHONE} Instagram 360.0`)).toBe(`instagram://extbrowser/?url=${encodeURIComponent(URL_)}`);
    expect(outsideLink(URL_, 'Mozilla/5.0 (Windows NT 10.0) [FBAN/x]')).toBeNull();
  });
});
