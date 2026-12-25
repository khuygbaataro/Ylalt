import { describe, expect, it } from 'vitest';
import { absoluteUrl } from '@/config/site';
import { formatAgo, formatDate, formatMileage, formatPhone, formatPrice, formatPriceRange, formatYears, normalizePhone } from '@/domain/format';
import { monthlyPayment, principalFor } from '@/domain/loan';
import { photoUrl, shareImage } from '@/lib/listing';

describe('хэлбэржүүлэх', () => {
  it('үнэ', () => {
    expect(formatPrice(23_800_000)).toBe('23.8 сая ₮');
    expect(formatPrice(1_250_000_000)).toBe('1.25 тэрбум ₮');
    expect(formatPrice(0)).toBe('Үнэ тохирно');
    expect(formatPrice(null)).toBe('Үнэ тохирно');
  });
  it('үнийн завсар', () => {
    expect(formatPriceRange(12_500_000, 23_800_000)).toBe('12.5–23.8 сая ₮');
    expect(formatPriceRange(20_000_000, 20_000_000)).toBe('20 сая ₮');
  });
  it('зургийн бүтэн хаяг: импортынх гадны хаягтай, өөрсдийнх сайтын хаягтай', () => {
    const imported = 'https://res.cloudinary.com/salon/image/upload/v1/cars/a.jpg';
    expect(absoluteUrl(shareImage(imported))).toBe('https://res.cloudinary.com/salon/image/upload/c_limit,w_1600,q_auto,f_jpg/v1/cars/a.jpg');
    expect(absoluteUrl(photoUrl(imported, 1600))).toMatch(/^https:\/\/res\.cloudinary\.com\//);
    expect(absoluteUrl(shareImage('ab/cd'))).toBe(absoluteUrl('/media/ab/cd-1600.jpg'));
    expect(absoluteUrl('mashin')).toBe(absoluteUrl('/mashin'));
  });
  it('гүйлт, он', () => {
    expect(formatMileage(180_000)).toBe('180 мянган км');
    expect(formatMileage(0)).toBe('0 км');
    expect(formatMileage(null)).toBe('');
    expect(formatYears(2012, 2026)).toBe('2012/2026');
  });
  it('утас', () => {
    expect(normalizePhone('+976 9911-2233')).toBe('99112233');
    expect(normalizePhone('123')).toBeNull();
    expect(formatPhone('99112233')).toBe('9911 2233');
  });
  it('хугацаа Улаанбаатарын цагаар', () => {
    const now = Date.UTC(2026, 11, 24, 0, 0);
    expect(formatAgo(now - 5 * 60_000, now)).toBe('5 минутын өмнө');
    expect(formatAgo(now - 30 * 3_600_000, now)).toBe('Өчигдөр');
    expect(formatDate(Date.UTC(2026, 11, 23, 17, 0))).toBe('2026.12.24');
  });
});

it('зээлийн сарын төлөлт', () => {
  const monthly = monthlyPayment(20_000_000, 2, 48);
  expect(monthly).toBeGreaterThan(640_000);
  expect(monthly).toBeLessThan(655_000);
  expect(Math.abs(principalFor(monthly, 2, 48) - 20_000_000)).toBeLessThan(1_000);
});
