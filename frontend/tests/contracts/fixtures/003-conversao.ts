import type { PublicSiteConfiguration } from '../../../src/features/landing/types';
import { approvedSiteFixture } from './001-landing';

// Dados sintéticos exclusivos de testes da 003. IDs de medição fictícios; não copiar para conteúdo publicado.
export const SYNTHETIC_MESSAGE = 'Olá! Vim pelo site & quero saber sobre a casa — teste?';
export const SYNTHETIC_TAGLINE = 'Casa de repouso sintética em Cidade Teste e região';
export const SYNTHETIC_MEASUREMENT = {
  ga4Id: 'G-TEST1234',
  adsId: 'AW-123456789',
  adsConversionLabel: 'TestLabel_1',
};

export function conversionSiteFixture(
  options: { measurement?: boolean; preview?: boolean } = {},
): PublicSiteConfiguration {
  const site = approvedSiteFixture();
  site.preview = options.preview ?? false;
  site.contact.whatsappMessage = SYNTHETIC_MESSAGE;
  site.hero.tagline = SYNTHETIC_TAGLINE;
  site.seo = {
    title: 'Instituição de teste — casa de repouso sintética',
    description: 'Descrição sintética para validação automatizada.',
    siteUrl: 'https://example.test',
    shareImage: { src: '/media/test-poster.webp', alt: 'Imagem sintética' },
    localBusiness: null,
  };
  site.privacy = {
    controller: 'Controlador sintético',
    contact: 'contato@example.test',
    updatedOn: '2026-12-06',
    paragraphs: ['Aviso de privacidade sintético.'],
  };
  site.measurement = options.measurement ? { ...SYNTHETIC_MEASUREMENT } : null;
  return site;
}
