import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    const search = screen.getByLabelText('Buscar pelo nome');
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
    expect(screen.queryByRole('button', { name: 'Cards' })).toBeNull();
    expect(screen.getByLabelText('Buscar por nome')).toBeTruthy();
  });
});
