import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editPath } from '../../src/features/residents/CompletionSummary';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import { ResidentFormPage } from '../../src/features/residents/ResidentFormPage';
import { ResidentsListPage } from '../../src/features/residents/ResidentsListPage';

// 008: lista no celular (US2) e etiqueta de cadastro incompleto (FR-029). Complementam o contrato
// travado tests/contracts/008-residentes-celular.test.tsx.

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const ACTIVE = [
  {
    id: 'a',
    name: 'José Almeida',
    archived: false,
    photo: null,
    room: '8',
    birthDate: '1941-03-14',
    completion: { percent: 40, incomplete: true },
  },
  { id: 'b', name: 'Ana Lúcia Ferreira', archived: false, photo: null, completion: { percent: 72, incomplete: false } },
];
const ARCHIVED = [
  { id: 'z', name: 'Olga Batista', archived: true, photo: null, completion: { percent: 8, incomplete: true } },
];

function serve(active = ACTIVE, archived = ARCHIVED) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      json({
        residents: String(input).includes('status=archived') ? archived : active,
        permissions: { canCreate: true },
        hidden: [],
      }),
    ),
  );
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

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'matchMedia');
});

describe('lista no celular', () => {
  it('abas com a contagem das duas listas; residente inteiro é o link do perfil', async () => {
    phone(true);
    serve();
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByRole('button', { name: 'Ativos (2)' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Arquivados (1)' })).toBeTruthy();
    const link = screen.getByRole('link', { name: /José Almeida/ });
    expect(link.getAttribute('href')).toBe('/app/residentes/a');
    expect(link.textContent).toMatch(/Acomodação 8 · \d+ anos/);
    expect(link.textContent).toContain('Cadastro incompleto · 40%');
    expect(screen.getByRole('link', { name: /Ana Lúcia/ }).textContent).not.toContain('incompleto');
    expect(screen.queryByText('Abrir perfil ›')).toBeNull();
    expect(screen.queryByText('＋ Cadastrar residente')).toBeNull(); // sem o botão do título
  });

  it('acomodação e idade somem quando a lista não as traz (ocultas ou vazias)', async () => {
    phone(true);
    serve();
    render(<ResidentsListPage go={() => undefined} />);
    const link = await screen.findByRole('link', { name: /Ana Lúcia/ });
    expect(link.textContent).not.toMatch(/Acomodação|anos/);
  });

  it('busca numa linha com ✕ para limpar e vazio com o termo', async () => {
    phone(true);
    serve();
    render(<ResidentsListPage go={() => undefined} />);
    await screen.findByText('José Almeida');
    const search = screen.getByLabelText('Buscar por nome ou prontuário');
    expect(screen.queryByRole('button', { name: 'Limpar busca' })).toBeNull();
    fireEvent.change(search, { target: { value: 'jose' } });
    expect(screen.queryByText('Ana Lúcia Ferreira')).toBeNull();
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('Nenhum residente encontrado para “zzz”.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Limpar busca' })[0]);
    expect((search as HTMLInputElement).value).toBe('');
    expect(screen.getByText('Ana Lúcia Ferreira')).toBeTruthy();
  });

  it('cards mostram a etiqueta curta; arquivados também têm etiqueta', async () => {
    phone(true);
    serve();
    render(<ResidentsListPage go={() => undefined} />);
    await screen.findByText('José Almeida');
    fireEvent.click(screen.getByRole('button', { name: 'Cards' }));
    expect(screen.getByRole('link', { name: /José Almeida/ }).textContent).toContain('Incompleto · 40%');
    fireEvent.click(screen.getByRole('button', { name: /^Arquivados/ }));
    const olga = await screen.findByRole('link', { name: /Olga Batista/ });
    expect(olga.textContent).toContain('Arquivado');
    expect(olga.textContent).toContain('Incompleto · 8%');
  });

  it('lista vazia: mensagem e o ＋ continua sendo o caminho para cadastrar', async () => {
    phone(true);
    serve([], []);
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByText('Nenhum residente cadastrado ainda.')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Cadastrar residente' })).toHaveLength(1);
  });
});

describe('lista no PC', () => {
  it('mantém os cartões da 006 e ganha a etiqueta "Cadastro incompleto · n%"', async () => {
    phone(false);
    serve();
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByText('Cadastro incompleto · 40%')).toBeTruthy();
    expect(screen.getAllByText('Abrir perfil ›')).toHaveLength(2);
    expect(screen.getByLabelText('Buscar por nome ou prontuário')).toBeTruthy();
    // 2026-12-22: sem escolha guardada o PC abre em cards, como sempre foi.
    expect(screen.getByRole('button', { name: 'Cards' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('alterna para a lista (tabela), lembra a escolha e volta aos cards', async () => {
    phone(false);
    serve();
    const { unmount } = render(<ResidentsListPage go={() => undefined} />);
    await screen.findByText('Cadastro incompleto · 40%');
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    const table = screen.getByRole('table', { name: 'Residentes' });
    expect(within(table).getAllByRole('row')).toHaveLength(3); // cabeçalho + 2 residentes
    expect(within(table).getAllByRole('link', { name: /Abrir perfil/ })).toHaveLength(2);
    expect(window.localStorage.getItem('neonur.residentes.exibicao')).toBe('list');
    expect(screen.queryByText('Abrir perfil ›', { selector: 'li *' })).toBeNull();
    unmount();
    // Outra visita no mesmo aparelho abre direto em lista.
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByRole('table', { name: 'Residentes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cards' }));
    expect(screen.queryByRole('table')).toBeNull();
    expect(window.localStorage.getItem('neonur.residentes.exibicao')).toBe('cards');
  });
});

// ---- Edição em sanfona (US3) ----

const RID = 'r1';

function editing({ hidden = [] as string[], hiddenFilled = 0 } = {}) {
  const patches: Record<string, unknown>[] = [];
  const resident = (version: number) => ({
    id: RID,
    version,
    archived: false,
    name: 'Maria Aparecida Souza',
    photo: null,
    data: { name: 'Maria Aparecida Souza', contacts: [] },
    hidden,
    files: {},
    qrUrl: '',
    createdAt: '2026-12-08T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-08T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
    completion: {
      percent: 8,
      incomplete: true,
      missing: [],
      missingHidden: 0,
      sections: {
        personal: { filled: 1 + hiddenFilled, total: 7, hiddenFilled },
        health: { filled: 0, total: 7, hiddenFilled: 0 },
        contacts: { filled: 0, total: 3, hiddenFilled: 0 },
        admission: { filled: 0, total: 8, hiddenFilled: 0 },
        files: { filled: 0, total: 0, hiddenFilled: 0 },
      },
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        patches.push(JSON.parse(String(init.body)));
        return json({ resident: resident(2) });
      }
      if (String(input) === `/api/residents/${RID}`) return json({ resident: resident(1) });
      return json({ residents: [], permissions: { canCreate: true }, hidden: [] });
    }),
  );
  return { patches };
}

const head = (name: RegExp) => screen.getByRole('button', { name });

describe('edição em sanfona no celular', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('uma seção aberta por vez; "Próxima seção" fecha a atual e abre a seguinte', async () => {
    phone(true);
    editing();
    render(<ResidentFormPage residentId={RID} go={() => undefined} />);
    expect((await screen.findByRole('button', { name: /^Dados pessoais/ })).getAttribute('aria-expanded')).toBe('true');
    expect(head(/^Saúde/).getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('tab')).toBeNull(); // sem as abas do PC
    fireEvent.click(screen.getByRole('button', { name: 'Próxima seção: Saúde ›' }));
    expect(head(/^Saúde/).getAttribute('aria-expanded')).toBe('true');
    expect(head(/^Dados pessoais/).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(head(/^Saúde/));
    expect(head(/^Saúde/).getAttribute('aria-expanded')).toBe('false'); // dá para fechar todas
    expect(screen.getAllByRole('button', { name: 'Salvar' })).toHaveLength(1);
  });

  it('"x de y" ao vivo soma o que o perfil não vê (hiddenFilled)', async () => {
    phone(true);
    editing({ hidden: ['cpf'], hiddenFilled: 1 });
    render(<ResidentFormPage residentId={RID} go={() => undefined} />);
    const personal = await screen.findByRole('button', { name: /^Dados pessoais/ });
    expect(personal.textContent).toContain('2 de 7 preenchidos');
    fireEvent.change(screen.getByLabelText('Data de nascimento'), { target: { value: '1941-03-14' } });
    expect(head(/^Dados pessoais/).textContent).toContain('3 de 7 preenchidos');
    expect(head(/^Saúde/).textContent).toContain('Nada preenchido ainda');
    expect(head(/^Pertences e anexos/).textContent).toContain('Nada adicionado ainda');
  });

  it('?secao= abre a seção pedida; erro ao salvar reabre a seção do campo', async () => {
    phone(true);
    const { patches } = editing();
    window.history.replaceState(null, '', `/app/residentes/${RID}/editar?secao=health`);
    render(<ResidentFormPage residentId={RID} go={() => undefined} />);
    expect((await screen.findByRole('button', { name: /^Saúde/ })).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(head(/^Dados pessoais/));
    fireEvent.change(screen.getByLabelText(/^Nome completo/), { target: { value: '' } });
    fireEvent.click(head(/^Admissão/));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(head(/^Dados pessoais/).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Informe o nome completo para salvar o cadastro.')).toBeTruthy();
    expect(patches).toEqual([]);
  });

  it('"Salvar" grava tudo de uma vez, como hoje, e há aviso de saída com alteração', async () => {
    phone(true);
    const { patches } = editing();
    const go = vi.fn();
    render(<ResidentFormPage residentId={RID} go={go} />);
    await screen.findByRole('button', { name: /^Dados pessoais/ });
    fireEvent.change(screen.getByLabelText('Data de nascimento'), { target: { value: '1941-03-14' } });
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith(`/app/residentes/${RID}`));
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({ version: 1, data: { name: 'Maria Aparecida Souza', birthDate: '1941-03-14' } });
  });

  it('no PC, ?secao= abre a aba pedida e as abas continuam', async () => {
    phone(false);
    editing();
    window.history.replaceState(null, '', `/app/residentes/${RID}/editar?secao=contacts`);
    render(<ResidentFormPage residentId={RID} go={() => undefined} />);
    const tab = await screen.findByRole('tab', { name: /Responsáveis/ });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('button', { name: /^Dados pessoais/ })).toBeNull();
  });
});

describe('"Editar" do topo do perfil (FR-017)', () => {
  const base = { percent: 40, incomplete: true, missingHidden: 0, sections: {} as never };
  it('aponta para a seção do primeiro essencial faltando que o perfil vê', () => {
    expect(editPath({ id: 'r1', completion: { ...base, missing: ['dependency', 'contact'] } })).toBe(
      '/app/residentes/r1/editar?secao=health',
    );
    expect(editPath({ id: 'r1', completion: { ...base, missing: ['room'] } })).toBe(
      '/app/residentes/r1/editar?secao=admission',
    );
    expect(editPath({ id: 'r1', completion: { ...base, missing: [], missingHidden: 1 } })).toBe(
      '/app/residentes/r1/editar',
    );
  });
});

// ---- Tela do residente (US4/US5) ----

function profile({
  hidden = [] as string[],
  data = {} as Record<string, unknown>,
  permissions = { canEdit: true, canArchive: true, canViewHistory: true },
  completion = { percent: 40, incomplete: true, missing: ['photo', 'contact'], missingHidden: 1 },
} = {}) {
  const posts: string[] = [];
  const view = {
    id: RID,
    version: 3,
    archived: false,
    name: 'Maria Aparecida Souza',
    photo: null,
    data: { name: 'Maria Aparecida Souza', ...data },
    hidden,
    files: {},
    qrUrl: '',
    createdAt: '2026-12-08T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-08T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions,
    completion: {
      ...completion,
      sections: {
        personal: { filled: 3, total: 7, hiddenFilled: 0 },
        health: { filled: 1, total: 7, hiddenFilled: 0 },
        contacts: { filled: 0, total: 3, hiddenFilled: 0 },
        admission: { filled: 1, total: 8, hiddenFilled: 0 },
        files: { filled: 0, total: 0, hiddenFilled: 0 },
      },
    },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(String(input));
        return json({ resident: { ...view, archived: true, version: 4 } });
      }
      return json({ resident: view });
    }),
  );
  return { posts };
}

describe('tela do residente', () => {
  it('cartão com nome (h1), nome de preferência, idade, acomodação, grau e o QR', async () => {
    phone(true);
    profile({ data: { preferredName: 'Dona Cida', birthDate: '1941-03-14', room: '8', dependency: 'Grau II' } });
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    const card = await screen.findByRole('region', { name: 'Identificação' });
    expect(within(card).getByRole('heading', { level: 1 }).textContent).toBe('Maria Aparecida Souza');
    expect(card.textContent).toContain('“Dona Cida”');
    expect(card.textContent).toMatch(/\d+ anos/);
    expect(card.textContent).toContain('Acomodação 8');
    expect(card.textContent).toContain('Grau II');
    expect(within(card).getByRole('link', { name: /Ver QR/ }).getAttribute('href')).toBe(`/app/residentes/${RID}/qr`);
    expect(screen.queryByText('Perfil do residente')).toBeNull();
    expect(screen.queryByText('Acesso rápido')).toBeNull();
    expect(screen.queryByText('Trocar residente')).toBeNull();
    expect(screen.getAllByRole('link', { name: /^Editar$/ })).toHaveLength(1); // só um "Editar" no topo
  });

  it('itens ocultos ficam fora do cartão', async () => {
    phone(true);
    profile({
      hidden: ['preferredName', 'birthDate', 'room', 'dependency'],
      data: {},
    });
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    const card = await screen.findByRole('region', { name: 'Identificação' });
    expect(card.textContent).not.toMatch(/anos|Acomodação|Grau|“/);
  });

  it('"o que falta" só com o que o perfil vê; "Completar cadastro" e o "Editar" do topo vão à seção', async () => {
    phone(false);
    profile();
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    const fill = await screen.findByRole('region', { name: 'Preenchimento do cadastro' });
    expect(fill.textContent).toContain('Cadastro incompleto');
    expect(fill.textContent).toContain('Faltam: Foto e Responsável com telefone e mais 1 item que seu perfil não vê.');
    expect(within(fill).getByRole('link', { name: 'Completar cadastro' }).getAttribute('href')).toBe(
      `/app/residentes/${RID}/editar?secao=personal`,
    );
    expect(screen.getByRole('link', { name: /^Editar$/ }).getAttribute('href')).toBe(
      `/app/residentes/${RID}/editar?secao=personal`,
    );
  });

  it('cuidador vê o bloco sem "Completar cadastro" e sem "Editar" nas seções', async () => {
    phone(true);
    profile({ permissions: { canEdit: false, canArchive: false, canViewHistory: false } });
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    const fill = await screen.findByRole('region', { name: 'Preenchimento do cadastro' });
    expect(within(fill).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('link', { name: /Editar/ })).toBeNull();
  });

  it('seções abrem e fecham; cada uma tem o seu "Editar" com ?secao=', async () => {
    phone(true);
    profile();
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    const personal = await screen.findByRole('button', { name: /Dados pessoais e endereço/ });
    expect(personal.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Nome completo')).toBeTruthy();
    fireEvent.click(personal);
    expect(personal.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Nome completo')).toBeNull();
    const health = screen.getByRole('button', { name: /Saúde e dependência/ });
    fireEvent.click(health);
    expect(health.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Editar Saúde e dependência' }).getAttribute('href')).toBe(
      `/app/residentes/${RID}/editar?secao=health`,
    );
  });

  it('menu ⋯: Esc fecha e devolve o foco; arquivar pede confirmação e desistir não grava', async () => {
    phone(true);
    const { posts } = profile();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    const more = await screen.findByRole('button', { name: 'Mais ações' });
    expect(more.getAttribute('aria-haspopup')).toBe('menu');
    fireEvent.click(more);
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Histórico de alterações',
      'Arquivar residente',
    ]);
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(more);
    fireEvent.click(more);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Arquivar residente' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Arquivar Maria Aparecida Souza?'));
    expect(posts).toEqual([]);
  });

  it('"Histórico de alterações" do menu abre o histórico', async () => {
    phone(true);
    profile();
    const calls: string[] = [];
    const base = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push(String(input));
        if (String(input).includes('/history')) return json({ events: [], next: null });
        return base(input, init);
      }),
    );
    render(<ResidentProfilePage residentId={RID} go={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mais ações' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Histórico de alterações' }));
    expect(await screen.findByText('Nenhuma alteração registrada.')).toBeTruthy();
    expect((screen.getByText('Histórico de alterações').closest('details') as HTMLDetailsElement).open).toBe(true);
    expect(calls.filter((url) => url.includes('/history'))).toHaveLength(1);
  });
});
