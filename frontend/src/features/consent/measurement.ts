// Único módulo que conhece gtag/Google/IDs (Constitution II, ADR-008).
// Regras em .sdd/specs/003-landing-seo-conversao/logic/consent-measurement.md.
import type { MeasurementConfiguration } from '../landing/types';

type Gtag = (...args: unknown[]) => void;
type MeasurementWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  [flag: `ga-disable-${string}`]: boolean | undefined;
};

const SCRIPT_SELECTOR = 'script[data-measurement="gtag"]';
const COOKIE_NAMES = /^(_ga|_ga_.+|_gcl_au|_gcl_aw|_gcl_gb)$/;

// O gtag.js só entende o objeto `arguments`; um array comum é ignorado.
function ensureGtag(win: MeasurementWindow): Gtag {
  win.dataLayer = win.dataLayer || [];
  if (!win.gtag) {
    win.gtag = function gtag() {
      // biome-ignore lint/complexity/noArguments: o gtag.js exige `arguments` no dataLayer.
      (win.dataLayer as unknown[]).push(arguments);
    };
  }
  return win.gtag;
}

/** Carrega gtag.js uma única vez e configura GA4 + Ads. Só chamar após o aceite. */
export function startMeasurement(config: MeasurementConfiguration): void {
  try {
    const win = window as unknown as MeasurementWindow;
    const gtag = ensureGtag(win);
    win[`ga-disable-${config.ga4Id}`] = false;
    if (document.querySelector(SCRIPT_SELECTOR)) {
      gtag('consent', 'update', {
        analytics_storage: 'granted',
        ad_storage: 'granted',
        ad_user_data: 'granted',
      });
      return;
    }
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'denied',
    });
    const script = document.createElement('script');
    script.async = true;
    script.dataset.measurement = 'gtag';
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.ga4Id)}`;
    document.head.appendChild(script);
    gtag('js', new Date());
    gtag('config', config.ga4Id);
    gtag('config', config.adsId);
  } catch {
    // Falha de medição nunca pode ter efeito visível (FR-015).
  }
}

function expireCookie(name: string, domain?: string): void {
  const scope = domain ? `; domain=${domain}` : '';
  // biome-ignore lint/suspicious/noDocumentCookie: remoção de cookies de medição na revogação; sem Cookie Store API no alvo.
  document.cookie = `${name}=; Max-Age=0; path=/${scope}`;
}

/** Revoga: consent denied, desabilita o GA4, remove cookies de medição e para de enviar eventos. */
export function stopMeasurement(config: MeasurementConfiguration): void {
  try {
    const win = window as unknown as MeasurementWindow;
    if (win.gtag) {
      win.gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      });
    }
    win[`ga-disable-${config.ga4Id}`] = true;
    const host = window.location.hostname;
    const labels = host.split('.');
    const parent = labels.length >= 3 ? `.${labels.slice(1).join('.')}` : null;
    for (const entry of document.cookie.split(';')) {
      const name = entry.split('=')[0].trim();
      if (!COOKIE_NAMES.test(name)) continue;
      expireCookie(name);
      expireCookie(name, host);
      if (parent) expireCookie(name, parent);
    }
  } catch {
    // Ignorado: a revogação já foi registrada pelo consentimento negado.
  }
}

/** Um `whatsapp_click` (GA4) e uma `conversion` (Ads) por ativação. Sem `await` nem efeito na navegação. */
export function trackWhatsappClick(
  config: MeasurementConfiguration,
  location: string,
): void {
  try {
    const win = window as unknown as MeasurementWindow;
    if (!win.gtag) return;
    win.gtag('event', 'whatsapp_click', { link_location: location });
    win.gtag('event', 'conversion', {
      send_to: `${config.adsId}/${config.adsConversionLabel}`,
      transport_type: 'beacon',
    });
  } catch {
    // Falha de medição nunca impede a abertura do WhatsApp.
  }
}
