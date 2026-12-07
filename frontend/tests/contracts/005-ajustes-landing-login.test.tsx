import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { LoginPage } from '../../src/features/access/LoginPage';
import { LandingPage } from '../../src/features/landing/LandingPage';
import { approvedSiteFixture } from './fixtures/001-landing';

// Contratos travados de 005-ajustes-landing-login. Não editar: a implementação deve satisfazê-los.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ABOUT_BLOCKS = [
  'Cuidado especializado, acolhimento humanizado.',
  'Acreditamos que cada idoso possui uma história, necessidades e particularidades que devem ser respeitadas. Por isso, oferecemos assistência individualizada, com uma equipe multidisciplinar capacitada, preparada para promover saúde, autonomia, segurança e bem-estar.',
  'Unimos conhecimento profissional, atenção e carinho para proporcionar qualidade de vida aos nossos residentes e tranquilidade aos seus familiares.',
];

const SERVICES = [
  {
    title: 'Moradia permanente',
    intro:
      'Um novo lar com cuidado integral, conforto, segurança e qualidade de vida, oferecendo assistência individualizada conforme as necessidades de cada idoso.',
    items: [
      'Acompanhamento médico e nutricional;',
      'Enfermagem e cuidadores 24 horas;',
      'Fisioterapia, terapia ocupacional e musicoterapia;',
      'Seis refeições diárias;',
      'Administração de medicamentos e cuidados pessoais;',
      'Atividades recreativas e de socialização;',
      'Serviços de lavanderia e limpeza.',
    ],
    closing: [
      'Mais do que uma moradia, um lar onde o cuidado, o respeito e o carinho estão presentes todos os dias.',
    ],
  },
  {
    title: 'Moradia temporária',
    intro:
      'Cuidado e acolhimento por um período determinado, ideal para idosos que necessitam de reabilitação, recuperação pós-cirúrgica ou assistência durante viagens e compromissos familiares.',
    items: [
      'Acompanhamento médico e nutricional;',
      'Enfermagem e cuidadores 24 horas;',
      'Fisioterapia, terapia ocupacional e musicoterapia;',
      'Seis refeições diárias;',
      'Reabilitação física e funcional;',
      'Cuidados pessoais e administração de medicamentos;',
      'Atividades recreativas e de socialização;',
      'Serviços de lavanderia e limpeza.',
    ],
    closing: [
      'O período de permanência é definido conforme as necessidades do idoso e mediante consulta à disponibilidade de vagas.',
      'Todo o cuidado da moradia permanente, pelo tempo que você precisar.',
    ],
  },
  {
    title: 'Day Use',
    intro:
      'Cuidado, acolhimento e qualidade de vida durante o dia, proporcionando ao idoso momentos de convivência, socialização e bem-estar, enquanto a família realiza seus compromissos com tranquilidade.',
    items: [
      'Assistência de enfermagem e cuidadores;',
      'Administração de medicamentos;',
      'Fisioterapia, terapia ocupacional e musicoterapia;',
      'Seis refeições diárias;',
      'Atividades recreativas e de socialização;',
      'Estímulos físicos e cognitivos.',
    ],
    closing: [
      'As atividades terapêuticas são realizadas conforme a programação semanal da instituição.',
      'Um dia de cuidado, carinho e novas experiências, com segurança e qualidade de vida.',
    ],
  },
];

const text = (node: Element) => (node.textContent ?? '').replace(/\s+/g, ' ').trim();

function readContent(file: string) {
  return JSON.parse(readFileSync(resolve('..', 'content', file), 'utf-8')) as {
    site: {
      institution: { about: string };
      contact: { hours: string };
      hero: { tagline?: string | null };
      seo: {
        title: string;
        description: string;
        localBusiness: {
          openingHours: Array<{ dayOfWeek: string[]; opens: string; closes: string }>;
        };
      };
    };
  };
}

it('US1/FR-001/007/009/010/011: preview e produção têm o texto novo, o horário 7h–19h e nada de "diária" nem de subtítulo no hero', () => {
  for (const file of ['belotti.preview.json', 'belotti.production.json']) {
    const { site } = readContent(file);
    expect(site.hero.tagline ?? null, file).toBeNull();
    expect(site.institution.about.split(/\n{2,}/).map((block) => block.trim()), file).toEqual(
      ABOUT_BLOCKS,
    );
    expect(site.contact.hours, file).toBe('Segunda a sexta, 7:00 às 19:00');
    const hours = site.seo.localBusiness.openingHours;
    expect(hours, file).toHaveLength(1);
    expect(hours[0]?.dayOfWeek, file).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
    ]);
    expect([hours[0]?.opens, hours[0]?.closes], file).toEqual(['07:00', '19:00']);
    const everything = JSON.stringify(site).toLowerCase();
    expect(everything, file).not.toContain('diária');
    expect(everything, file).not.toContain('hospedagem temporária');
    expect(site.seo.description.length, file).toBeLessThanOrEqual(170);
  }
});

it('US1/FR-002 a FR-008: "Como podemos cuidar" lista só três serviços com o texto do cliente e a seção própria de Day Use não existe', () => {
  render(<LandingPage site={approvedSiteFixture()} />);
  const section = document.getElementById('servicos') as HTMLElement;
  expect(section).not.toBeNull();
  const details = Array.from(section.querySelectorAll('details'));
  expect(details.map((d) => text(d.querySelector('h3') as Element))).toEqual(
    SERVICES.map((s) => s.title),
  );
  expect(details.map((d) => d.open)).toEqual([true, false, false]);
  details.forEach((d, index) => {
    const expected = SERVICES[index];
    if (!expected) throw new Error('serviço inesperado');
    const body = text(d);
    expect(Array.from(d.querySelectorAll('li')).map(text)).toEqual(expected.items);
    const ordered = [
      expected.intro,
      'O que oferecemos:',
      expected.items[0] as string,
      ...expected.closing,
    ].map((part) => body.indexOf(part));
    expect(ordered.every((position) => position >= 0), expected.title).toBe(true);
    expect([...ordered].sort((a, b) => a - b), expected.title).toEqual(ordered);
  });
  expect(text(section)).not.toMatch(/Diária/);
  expect(document.getElementById('day-use')).toBeNull();
  expect(
    screen.queryByRole('heading', { name: 'Um dia de cuidado, enquanto a família trabalha.' }),
  ).toBeNull();
  const ids = Array.from(document.querySelectorAll('main > section')).map((s) => s.id);
  expect(ids.slice(-3)).toEqual(['equipe', 'servicos', 'contato']);
});

it('US1/FR-009: o "Sobre" mostra a frase de abertura e cada parágrafo como bloco próprio', () => {
  const site = approvedSiteFixture();
  site.institution.about = ABOUT_BLOCKS.join('\n\n');
  render(<LandingPage site={site} />);
  const about = within(document.getElementById('a-casa') as HTMLElement);
  const nodes = ABOUT_BLOCKS.map((block) => about.getByText(block));
  expect(new Set(nodes).size).toBe(ABOUT_BLOCKS.length);
  expect(
    ((nodes[0] as Node).compareDocumentPosition(nodes[1] as Node) &
      Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  ).toBe(true);
  expect(screen.queryByText(/A Belotti nasceu do sonho/)).toBeNull();
});

it('US2/FR-020 a FR-026: o login tem painel de marca, logo, "Voltar à página institucional" e ajuda sem perfis nem demonstração', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ error: 'unauthenticated' }), { status: 401 })),
  );
  const site = approvedSiteFixture();
  render(<LoginPage site={site} />);
  const userField = await screen.findByLabelText('Usuário');
  expect((userField as HTMLInputElement).type).toBe('text');
  expect(screen.getByLabelText('Senha')).toBeTruthy();
  expect(screen.getByText('Por perto, em cada cuidado.')).toBeTruthy();
  expect(
    screen.getByText('Uma rotina organizada por residente, com autoria e histórico de cada registro.'),
  ).toBeTruthy();
  const heading = screen.getByRole('heading', { level: 1, name: 'Acesso da equipe' });
  const logo = screen.getByAltText(site.institution.name);
  expect(logo.getAttribute('src')).toBe(site.branding.logoLight);
  expect(
    (logo.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  ).toBe(true);
  expect(screen.getByRole('link', { name: 'Voltar à página institucional' }).getAttribute('href')).toBe(
    '/',
  );
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.queryByText(/demonstra/i)).toBeNull();
  const help = screen.getByRole('button', { name: 'Preciso de ajuda com o acesso' });
  expect(help.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText(/gestor da casa/i)).toBeNull();
  fireEvent.click(help);
  await waitFor(() => expect(help.getAttribute('aria-expanded')).toBe('true'));
  expect(screen.getByText(/gestor da casa/i)).toBeTruthy();
});
