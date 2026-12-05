import type {
  PublicationCandidate,
  PublicSiteConfiguration,
} from '../../../src/features/landing/types';

// Dados sintéticos exclusivos de testes. Não copiar para conteúdo publicado.
export function approvedSiteFixture(): PublicSiteConfiguration {
  return {
    schemaVersion: 1,
    preview: false,
    institution: {
      id: 'fixture-only',
      name: 'Instituição de teste',
      summary: 'Apresentação sintética para validação automatizada.',
      about: 'Texto de teste, sem alegações sobre a Casa Belotti.',
      teamDescription: 'Equipe fictícia para verificar a apresentação.',
    },
    branding: { logoLight: '/brand/test-light.svg', logoDark: '/brand/test-dark.svg' },
    contact: {
      whatsappDigits: '5511999999999',
      phoneLabel: '(11) 99999-9999 — dado sintético',
      address: 'Endereço sintético de teste',
      hours: 'Horário sintético de teste',
    },
    spaces: [{
      id: 'space-fixture',
      title: 'Espaço de teste',
      description: 'Ambiente fictício.',
      image: { src: '/media/test-space.webp', alt: 'Imagem sintética de ambiente' },
    }],
    teamImage: { src: '/media/test-team.webp', alt: 'Imagem sintética de equipe' },
    hero: {
      poster: { src: '/media/test-poster.webp', alt: 'Imagem sintética da apresentação' },
      video: { desktopSrc: '/media/test-tour.mp4', mobileSrc: null },
    },
  };
}

export function publicationCandidateFixture(): PublicationCandidate {
  return {
    site: approvedSiteFixture(),
    approval: { confirmed: true, reference: 'fixture-only-approval' },
  };
}
