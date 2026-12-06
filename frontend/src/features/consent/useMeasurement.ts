import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicSiteConfiguration } from '../landing/types';
import {
  browserStorage,
  type ConsentChoice,
  readConsent,
  writeConsent,
} from './consent';
import {
  startMeasurement,
  stopMeasurement,
  trackWhatsappClick,
} from './measurement';

const WHATSAPP_LINK = 'a[href^="https://wa.me/"]';

export interface MeasurementControls {
  /** Medição configurada para este site (produção com IDs); falso = nenhum aviso nem script. */
  active: boolean;
  bannerOpen: boolean;
  accept: () => void;
  reject: () => void;
  reopen: () => void;
}

/** Regras em logic/consent-measurement.md. Só produção com `site.measurement` mede (FR-009). */
export function useMeasurement(
  site: Pick<PublicSiteConfiguration, 'preview' | 'measurement'>,
): MeasurementControls {
  const config = !site.preview && site.measurement ? site.measurement : null;
  const [choice, setChoice] = useState<ConsentChoice | null>(() =>
    config ? readConsent(browserStorage(), new Date()) : null,
  );
  const [bannerOpen, setBannerOpen] = useState(
    () => config !== null && choice === null,
  );
  // O listener lê sempre o consentimento atual, nunca um valor capturado na criação.
  const choiceRef = useRef<ConsentChoice | null>(choice);
  choiceRef.current = choice;

  useEffect(() => {
    if (config && choice === 'granted') startMeasurement(config);
  }, [config, choice]);

  useEffect(() => {
    if (!config) return;
    const onClick = (event: MouseEvent) => {
      if (choiceRef.current !== 'granted') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest<HTMLElement>(WHATSAPP_LINK);
      if (link) trackWhatsappClick(config, link.dataset.cta ?? 'other');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [config]);

  const decide = useCallback(
    (next: ConsentChoice) => {
      if (!config) return;
      writeConsent(browserStorage(), next, new Date());
      if (next === 'denied' && choiceRef.current === 'granted')
        stopMeasurement(config);
      setChoice(next);
      setBannerOpen(false);
    },
    [config],
  );

  return {
    active: config !== null,
    bannerOpen,
    accept: () => decide('granted'),
    reject: () => decide('denied'),
    reopen: () => setBannerOpen(true),
  };
}
