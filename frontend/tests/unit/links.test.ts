import { expect, it } from 'vitest';
import { telHref, whatsappUrl } from '../../src/features/landing/links';

it('whatsappUrl encodes the message and omits it when empty', () => {
  expect(whatsappUrl('5511999999999')).toBe('https://wa.me/5511999999999');
  expect(whatsappUrl('5511999999999', '  ')).toBe('https://wa.me/5511999999999');
  expect(whatsappUrl('5511999999999', 'Olá & vim pelo site?')).toBe(
    `https://wa.me/5511999999999?text=${encodeURIComponent('Olá & vim pelo site?')}`,
  );
});

it('telHref builds E.164 for Brazilian numbers and refuses the rest', () => {
  expect(telHref('(11) 99999-9999 — dado sintético')).toBe('tel:+5511999999999');
  expect(telHref('(31) 3333-4444')).toBe('tel:+553133334444');
  expect(telHref('+55 31 98461-6431')).toBe('tel:+5531984616431');
  expect(telHref('12345')).toBeNull();
  expect(telHref(null)).toBeNull();
});
