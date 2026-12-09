import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import * as navigation from '../../src/features/access/navigation';
import { CatalogPage } from '../../src/features/care/CatalogPage';
import type { CareField, Template } from '../../src/features/care/types';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import { ENFERMEIRA, mockFetch } from './access-helpers';

// 010, US1: a lista do catálogo, as abas, a busca, "Ver campos" e a Prévia. A tela segue o protótipo
// aprovado em .docs/prototipos/catalogo-cuidados/.

const field = (label: string, type: CareField['type'], extra: Partial<CareField> = {}): CareField => ({
  key: `k-${label}`,
  label,
  type,
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
  ...extra,
});

const template = (id: string, name: string, extra: Partial<Template> = {}): Template => ({
  id,
  name,
  description: null,
  fields: [field('Observações', 'textarea')],
  active: true,
  version: 1,
  builtIn: true,
  used: false,
  canDelete: true,
  updatedAt: '2026-12-09T12:00:00Z',
  updatedBy: 'Sistema',
  ...extra,
});

const VITALS = template('t-vitais', 'Sinais vitais', {
  description: 'Faixas de exemplo.',
  fields: [
    field('Temperatura', 'decimal', { unit: '°C', min: 35, max: 36.9, required: true }),
    field('Sistólica', 'decimal', { unit: 'mmHg', group: 'Pressão arterial', min: 90, max: 140 }),
    field('Diastólica', 'decimal', { unit: 'mmHg', group: 'Pressão arterial', min: 60, max: 90 }),
  ],
});
const GLICEMIA = template('t-glicemia', 'Glicemia', {
  fields: [field('Glicemia', 'decimal', { unit: 'mg/dL', required: true })],
  canDelete: false,
  used: true,
});
const CURATIVO = template('t-curativo', 'Curativo', {
  active: false,
  version: 2,
  builtIn: false,
  fields: [field('Local', 'text'), field('Aspecto', 'single', { options: ['Limpo', 'Com secreção'] })],
});

function serve(templates: Template[], canEdit = true) {
  return mockFetch((url, init) => {
    if (url === '/api/care/templates' && (init?.method ?? 'GET') === 'GET') {
      return { body: { templates, permissions: { canEdit } } };
    }
    return { status: 200, body: { template: templates[0], deleted: true } };
  });
}

function phone(isPhone: boolean) {
  const media = (query: string) => ({
    matches: isPhone && /max-width/.test(query),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  });
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: media });
}

function open(go = vi.fn()) {
  render(<CatalogPage go={go} />);
  return go;
}

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, 'matchMedia');
  window.history.replaceState(null, '', '/');
});

const count = () => screen.getByRole('status').textContent;

describe('catálogo: abas, busca e lista (010, US1)', () => {
  it('cabeçalho, abas do módulo e aviso das faixas de exemplo (FR-008)', async () => {
    serve([VITALS]);
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Cuidados' })).toBeTruthy();
    const tabs = screen.getByRole('navigation', { name: 'Abas de cuidados' });
    // Rotina e Residente existem, mas ainda não abrem nada.
    for (const name of ['Rotina', 'Residente']) {
      const item = within(tabs).getByText(name, { selector: 'span' });
      expect(item.getAttribute('aria-disabled')).toBe('true');
      expect(item.closest('a')).toBeNull();
      expect(item.textContent).toContain('Em breve');
    }
    const current = within(tabs).getByRole('link', { name: 'Cuidados' });
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText(/As faixas iniciais são exemplos/)).toBeTruthy();
    // O selo "Modelo pronto" não existe (R-012).
    expect(screen.queryByText(/modelo pronto/i, { selector: '.care-pill' })).toBeNull();
  });

  it('abas Disponíveis e Indisponíveis mostram a contagem e trocam a lista', async () => {
    serve([VITALS, GLICEMIA, CURATIVO]);
    open();
    const on = await screen.findByRole('tab', { name: 'Disponíveis (2)' });
    const off = screen.getByRole('tab', { name: 'Indisponíveis (1)' });
    expect(on.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Sinais vitais' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Curativo' })).toBeNull();
    expect(count()).toBe('2 cuidados na lista');

    fireEvent.click(off);
    expect(off.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Curativo' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Sinais vitais' })).toBeNull();
    expect(screen.getByText('Indisponível', { selector: '.care-pill' })).toBeTruthy();
    expect(count()).toBe('1 cuidado na lista');
    expect(screen.getByText('2 campos · Versão 2')).toBeTruthy();
  });

  it('busca sem acento nem maiúscula, com anúncio; "Limpar busca" volta tudo', async () => {
    serve([VITALS, GLICEMIA]);
    open();
    const search = await screen.findByRole('searchbox', { name: 'Buscar cuidado' });
    fireEvent.change(search, { target: { value: 'GLICÊMIA' } });
    expect(screen.getByRole('heading', { name: 'Glicemia' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Sinais vitais' })).toBeNull();
    expect(count()).toBe('1 cuidado na lista');

    // A descrição também entra na busca.
    fireEvent.change(search, { target: { value: 'exemplo' } });
    expect(screen.getByRole('heading', { name: 'Sinais vitais' })).toBeTruthy();

    fireEvent.change(search, { target: { value: 'nada disso' } });
    expect(screen.getByText('Nenhum cuidado encontrado')).toBeTruthy();
    expect(count()).toBe('0 cuidados na lista');
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
    expect((search as HTMLInputElement).value).toBe('');
    expect(count()).toBe('2 cuidados na lista');
  });

  it('Ver campos lista rótulo, unidade, grupo e resumo de cada campo', async () => {
    serve([VITALS]);
    open();
    const details = (await screen.findByText('Ver campos')).closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByText('Ver campos'));
    expect(details.open).toBe(true);
    const items = within(details).getAllByRole('listitem');
    expect(items[0].textContent).toBe('Temperatura (°C)Número decimal · faixa 35 a 36,9 · obrigatório');
    // Um título para o grupo, uma vez só.
    expect(within(details).getAllByText('Pressão arterial')).toHaveLength(1);
    expect(details.textContent).toContain('Sistólica (mmHg)Número decimal · faixa 90 a 140');
  });

  it('sem nenhum cuidado: orienta e oferece "Criar cuidado" a quem pode editar', async () => {
    serve([]);
    open();
    expect(await screen.findByText('Nenhum cuidado no catálogo')).toBeTruthy();
    // O botão do cabeçalho e o do aviso levam ao mesmo lugar.
    const links = screen.getAllByRole('link', { name: 'Criar cuidado' });
    expect(links.length).toBeGreaterThanOrEqual(1);
    for (const link of links) expect(link.getAttribute('href')).toBe('/app/cuidados/catalogo/novo');
  });

  it('falha ao carregar: mensagem e "Tentar novamente" refaz o pedido', async () => {
    let attempts = 0;
    mockFetch(() => {
      attempts += 1;
      return attempts === 1
        ? { status: 500, body: { error: 'x' } }
        : { body: { templates: [GLICEMIA], permissions: { canEdit: true } } };
    });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe('Não foi possível carregar os cuidados.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { name: 'Glicemia' })).toBeTruthy();
  });
});

describe('catálogo: quem pode e quem não pode alterar (FR-004)', () => {
  it('cuidador só consulta: Prévia e Histórico, sem criar, editar, duplicar nem desativar', async () => {
    serve([VITALS, GLICEMIA], false);
    open();
    await screen.findByRole('heading', { name: 'Sinais vitais' });
    expect(screen.queryByRole('link', { name: /Criar cuidado/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Editar/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Duplicar/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Prévia de Sinais vitais' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    expect(screen.getByRole('link', { name: 'Histórico' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Desativar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull();
  });

  it('enfermeiro: Editar e Duplicar; o menu ⋯ tem Histórico e Desativar, e Excluir só se puder', async () => {
    serve([VITALS, GLICEMIA]);
    open();
    await screen.findByRole('heading', { name: 'Sinais vitais' });
    expect(screen.getByRole('link', { name: 'Editar Sinais vitais' }).getAttribute('href')).toBe(
      '/app/cuidados/catalogo/t-vitais/editar',
    );
    expect(screen.getByRole('link', { name: 'Duplicar Sinais vitais' }).getAttribute('href')).toBe(
      '/app/cuidados/catalogo/novo?de=t-vitais',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    expect(screen.getByRole('link', { name: 'Histórico' }).getAttribute('href')).toBe(
      '/app/cuidados/catalogo/t-vitais/historico',
    );
    expect(screen.getByRole('button', { name: 'Desativar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeTruthy();

    // Modelo já usado (canDelete falso): sem Excluir.
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Glicemia' }));
    const menus = screen.getAllByRole('list').filter((list) => list.classList.contains('care-pop'));
    expect(within(menus[menus.length - 1]).queryByRole('button', { name: 'Excluir' })).toBeNull();
  });

  it('Desativar envia um requestId e atualiza a lista; Esc fecha o menu e devolve o foco', async () => {
    let list = [VITALS, GLICEMIA];
    const { calls } = mockFetch((url) => {
      if (url.endsWith('/deactivate')) {
        list = [VITALS, { ...GLICEMIA, active: false }];
        return { body: { template: list[1] } };
      }
      return { body: { templates: list, permissions: { canEdit: true } } };
    });
    open();
    await screen.findByRole('heading', { name: 'Glicemia' });
    const more = screen.getByRole('button', { name: 'Mais ações de Glicemia' });
    fireEvent.click(more);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Desativar' })).toBeNull();
    expect(document.activeElement).toBe(more);

    fireEvent.click(more);
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Glicemia' })).toBeNull());
    const post = calls.find((call) => call.url.endsWith('/deactivate'));
    expect(post?.url).toBe('/api/care/templates/t-glicemia/deactivate');
    expect(JSON.parse(String(post?.init?.body)).requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByRole('tab', { name: 'Indisponíveis (1)' })).toBeTruthy();
    expect(screen.getByText(/Glicemia: desativado/)).toBeTruthy();
  });

  it('Excluir pede confirmação; recusando, nada é enviado', async () => {
    const { calls } = serve([VITALS]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    open();
    await screen.findByRole('heading', { name: 'Sinais vitais' });
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(calls.filter((call) => call.init?.method === 'POST')).toHaveLength(0);

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() =>
      expect(calls.some((call) => call.url === '/api/care/templates/t-vitais/delete')).toBe(true),
    );
  });

  it('erro do servidor numa ação aparece em mensagem, sem apagar a lista', async () => {
    mockFetch((url) =>
      url.endsWith('/deactivate')
        ? { status: 403, body: { error: 'forbidden' } }
        : { body: { templates: [VITALS], permissions: { canEdit: true } } },
    );
    open();
    await screen.findByRole('heading', { name: 'Sinais vitais' });
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    expect(await screen.findByText('Seu perfil não pode alterar os cuidados.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Sinais vitais' })).toBeTruthy();
  });
});

describe('prévia do formulário (FR-007)', () => {
  it('abre a janela com os controles, indica fora da faixa sem bloquear e não escreve na rede', async () => {
    const { calls } = serve([VITALS]);
    open();
    const button = await screen.findByRole('button', { name: 'Prévia de Sinais vitais' });
    fireEvent.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Prévia — Sinais vitais' });
    expect(within(dialog).getByText('Teste o preenchimento. Nada desta prévia é gravado.')).toBeTruthy();
    expect(within(dialog).getByRole('group', { name: 'Pressão arterial' })).toBeTruthy();

    const temperature = within(dialog).getByRole('textbox', { name: /Temperatura/ });
    expect(temperature.getAttribute('inputmode')).toBe('decimal');
    expect(within(dialog).getByText('Faixa de referência: 35 a 36,9')).toBeTruthy();
    fireEvent.change(temperature, { target: { value: '37,8' } });
    expect(within(dialog).getByText(/Acima da faixa de referência \(35 – 36,9\)/)).toBeTruthy();
    fireEvent.change(temperature, { target: { value: '34' } });
    expect(within(dialog).getByText(/Abaixo da faixa de referência/)).toBeTruthy();
    fireEvent.change(temperature, { target: { value: '36' } });
    expect(within(dialog).queryByText(/da faixa de referência \(/)).toBeNull();

    // Só a leitura da lista saiu: nenhuma escrita.
    expect(calls.every((call) => (call.init?.method ?? 'GET') === 'GET')).toBe(true);

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('os oito controles: texto, texto longo, números, escolhas, Sim/Não e horário', async () => {
    const all = template('t-todos', 'Todos os tipos', {
      fields: [
        field('Local', 'text'),
        field('Observações', 'textarea'),
        field('Quantas vezes', 'integer'),
        field('Volume', 'decimal', { unit: 'mL' }),
        field('Via', 'single', { options: ['Oral', 'Enteral'] }),
        field('Intercorrências', 'multiple', { options: ['Febre', 'Queda'] }),
        field('Evacuou', 'yesno'),
        field('Horário', 'time'),
      ],
    });
    serve([all]);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Prévia de Todos os tipos' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('textbox', { name: 'Local' })).toBeTruthy();
    expect(within(dialog).getByRole('textbox', { name: 'Observações' }).tagName).toBe('TEXTAREA');
    expect(within(dialog).getByRole('textbox', { name: 'Quantas vezes' }).getAttribute('inputmode')).toBe(
      'numeric',
    );
    expect(within(dialog).getByText('mL')).toBeTruthy();
    const via = within(dialog).getByRole('group', { name: 'Via' });
    expect(within(via).getAllByRole('radio')).toHaveLength(2);
    const incidents = within(dialog).getByRole('group', { name: /Intercorrências/ });
    expect(within(incidents).getAllByRole('checkbox')).toHaveLength(2);
    const yes = within(within(dialog).getByRole('group', { name: 'Evacuou' })).getByRole('button', {
      name: 'Sim',
    });
    fireEvent.click(yes);
    expect(yes.getAttribute('aria-pressed')).toBe('true');
    expect((within(dialog).getByLabelText('Horário') as HTMLInputElement).type).toBe('time');
  });
});

describe('celular (390 px): uma só versão no DOM', () => {
  it('＋ flutuante no lugar do botão do cabeçalho; Duplicar vai para dentro do ⋯', async () => {
    phone(true);
    serve([VITALS]);
    open();
    await screen.findByRole('heading', { name: 'Sinais vitais' });
    // Um único "Criar cuidado": o flutuante.
    const create = screen.getAllByRole('link', { name: 'Criar cuidado' });
    expect(create).toHaveLength(1);
    expect(create[0].className).toContain('care-fab');
    expect(screen.queryByRole('link', { name: 'Duplicar Sinais vitais' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    expect(screen.getByRole('link', { name: 'Duplicar' }).getAttribute('href')).toBe(
      '/app/cuidados/catalogo/novo?de=t-vitais',
    );
  });

  it('no PC o botão está no cabeçalho e o Duplicar fica ao lado de Editar', async () => {
    phone(false);
    serve([VITALS]);
    open();
    await screen.findByRole('heading', { name: 'Sinais vitais' });
    const create = screen.getAllByRole('link', { name: 'Criar cuidado' });
    expect(create).toHaveLength(1);
    expect(create[0].className).not.toContain('care-fab');
    expect(screen.getByRole('link', { name: 'Duplicar Sinais vitais' })).toBeTruthy();
  });
});

describe('módulo na área da equipe (D-003)', () => {
  const site = approvedSiteFixture();
  const app = (path: string) => {
    window.history.replaceState(null, '', path);
    return render(<AccessApp site={site} />);
  };

  it('desligado: Cuidados segue desativado no menu e a rota cai em "não encontrada"', async () => {
    const { calls } = mockFetch((url) =>
      url === '/api/access/me' ? { body: ENFERMEIRA } : { body: { residents: [], permissions: {}, hidden: [] } },
    );
    app('/app/cuidados/catalogo');
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
    const side = screen.getByRole('complementary');
    expect(within(side).queryByRole('link', { name: 'Cuidados' })).toBeNull();
    expect(within(side).getByText('Cuidados').closest('[aria-disabled="true"]')).toBeTruthy();
    expect(calls.some((call) => call.url.startsWith('/api/care'))).toBe(false);
  });

  it('ligado: o menu abre o catálogo e /app/cuidados leva a ele', async () => {
    mockFetch((url) => {
      if (url === '/api/access/me') return { body: { ...ENFERMEIRA, modules: { care: true } } };
      if (url === '/api/care/templates') {
        return { body: { templates: [GLICEMIA], permissions: { canEdit: true } } };
      }
      return { body: { residents: [], permissions: {}, hidden: [] } };
    });
    app('/app/cuidados');
    expect(await screen.findByRole('heading', { name: 'Modelos de cuidado' })).toBeTruthy();
    expect(window.location.pathname).toBe('/app/cuidados/catalogo');
    const side = screen.getByRole('complementary');
    const item = within(side).getByRole('link', { name: 'Cuidados' });
    expect(item.getAttribute('aria-current')).toBe('page');
    expect(document.title).toContain('Cuidados');
  });
});
