import { afterEach, expect, it } from 'vitest';
import {
  CONSENT_STORAGE_KEY,
  readConsent,
  writeConsent,
} from '../../src/features/consent/consent';
import {
  startMeasurement,
  stopMeasurement,
  trackWhatsappClick,
} from '../../src/features/consent/measurement';

const NOW = new Date('2026-12-06T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const config = {
  ga4Id: 'G-TEST1234',
  adsId: 'AW-123456789',
  adsConversionLabel: 'TestLabel_1',
};
const store = (value: string | null) => ({ getItem: () => value });
const setCookie = (value: string) => {
  // biome-ignore lint/suspicious/noDocumentCookie: o teste semeia cookies de medição para provar a revogação.
  document.cookie = value;
};
const saved = (choice: string, at: string) => JSON.stringify({ choice, at });

afterEach(() => {
  for (const script of document.querySelectorAll('script[data-measurement]'))
    script.remove();
  (window as unknown as { dataLayer?: unknown }).dataLayer = undefined;
  (window as unknown as { gtag?: unknown }).gtag = undefined;
});

it('FR-012: a choice is valid for 183 days, then treated as absent', () => {
  const at = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
  expect(readConsent(store(saved('granted', at(10))), NOW)).toBe('granted');
  expect(readConsent(store(saved('denied', at(183))), NOW)).toBe('denied');
  expect(readConsent(store(saved('granted', at(184))), NOW)).toBeNull();
});

it('FR-012: unreadable, future, unknown or missing values are treated as absent', () => {
  const future = new Date(NOW.getTime() + DAY).toISOString();
  expect(readConsent(store(saved('granted', future)), NOW)).toBeNull();
  expect(readConsent(store(saved('maybe', NOW.toISOString())), NOW)).toBeNull();
  expect(readConsent(store('not json'), NOW)).toBeNull();
  expect(readConsent(store('null'), NOW)).toBeNull();
  expect(readConsent(store(null), NOW)).toBeNull();
  expect(readConsent(null, NOW)).toBeNull();
  expect(
    readConsent(
      {
        getItem: () => {
          throw new Error('blocked');
        },
      },
      NOW,
    ),
  ).toBeNull();
});

it('writeConsent stores choice and date and never throws without storage', () => {
  const data = new Map<string, string>();
  writeConsent({ setItem: (k, v) => void data.set(k, v) }, 'granted', NOW);
  expect(JSON.parse(data.get(CONSENT_STORAGE_KEY) as string)).toEqual({
    choice: 'granted',
    at: NOW.toISOString(),
  });
  expect(() => writeConsent(null, 'denied', NOW)).not.toThrow();
  expect(() =>
    writeConsent(
      {
        setItem: () => {
          throw new Error('quota');
        },
      },
      'denied',
      NOW,
    ),
  ).not.toThrow();
});

it('startMeasurement loads one script, pushes `arguments` objects and is idempotent', () => {
  startMeasurement(config);
  startMeasurement(config);
  const scripts = document.querySelectorAll('script[data-measurement="gtag"]');
  expect(scripts).toHaveLength(1);
  expect(scripts[0].getAttribute('src')).toBe(
    'https://www.googletagmanager.com/gtag/js?id=G-TEST1234',
  );
  const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer;
  const names = layer.map((entry) => Array.from(entry)[0]);
  expect(names.slice(0, 4)).toEqual(['consent', 'js', 'config', 'config']);
  expect(Array.isArray(layer[0])).toBe(false);
  expect(Array.from(layer[0])[1]).toBe('default');
  expect(Array.from(layer[layer.length - 1])[1]).toBe('update');
});

it('trackWhatsappClick sends one GA4 event and one Ads conversion; silent without gtag', () => {
  expect(() => trackWhatsappClick(config, 'hero')).not.toThrow();
  startMeasurement(config);
  const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer;
  const before = layer.length;
  trackWhatsappClick(config, 'floating');
  const added = Array.from(layer).slice(before).map((entry) => Array.from(entry));
  expect(added).toEqual([
    ['event', 'whatsapp_click', { link_location: 'floating' }],
    ['event', 'conversion', { send_to: 'AW-123456789/TestLabel_1', transport_type: 'beacon' }],
  ]);
});

it('FR-013: stopMeasurement denies consent, disables GA4 and expires measurement cookies', () => {
  startMeasurement(config);
  setCookie('_ga=1; path=/');
  setCookie('_ga_TEST1234=1; path=/');
  setCookie('_gcl_au=1; path=/');
  setCookie('outro=1; path=/');
  stopMeasurement(config);
  expect(document.cookie).toBe('outro=1');
  expect(
    (window as unknown as Record<string, unknown>)['ga-disable-G-TEST1234'],
  ).toBe(true);
  const layer = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer;
  const last = Array.from(layer[layer.length - 1]);
  expect(last[1]).toBe('update');
  expect(last[2]).toMatchObject({ analytics_storage: 'denied', ad_storage: 'denied' });
  setCookie('outro=; Max-Age=0; path=/');
});
