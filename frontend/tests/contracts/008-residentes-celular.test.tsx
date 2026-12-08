import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ResidentWizardPage } from '../../src/features/residents/ResidentWizardPage';
import { ResidentsListPage } from '../../src/features/residents/ResidentsListPage';

// Contratos travados de 008-residentes-celular (tela). Não editar: a implementação deve satisfazê-los.
// Só o DOM, a rede e a largura da tela são observados (contracts/residents-api-008.md,
// logic/wizard.md). Celular = qualquer consulta de largura máxima responde verdadeiro.

const ID = '6f1c2d3e-0000-4000-8000-00000000c008';

type Write = { method: string; url: string; requestId: string; version?: number; data: Record<string, unknown> };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function view(version: number, data: Record<string, unknown>) {
  return {
    id: ID,
    version,
    archived: false,
    name: 'Maria Aparecida Souza',
    photo: null,
    data,
    hidden: [],
    files: {},
    qrUrl: `https://app.test/app/residentes/${ID}`,
    createdAt: '2026-12-08T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-08T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
    completion: {
      percent: 4,
      incomplete: true,
      missing: ['photo', 'birthDate', 'cpf', 'address', 'room', 'admissionDate', 'dependency', 'allergies', 'contact'],
      missingHidden: 0,
      sections: {
        personal: { filled: 1, total: 7, hiddenFilled: 0 },
        health: { filled: 0, total: 7, hiddenFilled: 0 },
        contacts: { filled: 0, total: 3, hiddenFilled: 0 },
        admission: { filled: 0, total: 8, hiddenFilled: 0 },
        files: { filled: 0, total: 0, hiddenFilled: 0 },
      },
    },
  };
}

/** Servidor falso do passo a passo; `failNext` derruba a rede na próxima gravação. */
function wizardNetwork() {
  const writes: Write[] = [];
  const state = { failNext: false, data: {} as Record<string, unknown>, version: 0 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') return json({ residents: [], permissions: { canCreate: true }, hidden: [] });
      if (!url.startsWith('/api/residents') || url.includes('cep-lookup')) return json({}, 404);
      const body = JSON.parse(String(init?.body));
      writes.push({ method, url, ...body });
      if (state.failNext) {
        state.failNext = false;
        throw new TypeError('Failed to fetch');
      }
      state.data = { ...state.data, ...body.data };
      state.version += 1;
      return json({ resident: view(state.version, state.data) }, method === 'POST' ? 201 : 200);
    }),
  );
  return { writes, state };
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

/** Nome → foto (pula) → nome de preferência (pula) → data de nascimento. */
async function reachBirthDate() {
  const name = await screen.findByLabelText('Qual é o nome completo do residente?');
  expect(button('Continuar').disabled).toBe(true); // FR-007: só o nome é obrigatório
  fireEvent.change(name, { target: { value: 'Maria Aparecida Souza' } });
  fireEvent.click(button('Continuar'));
  fireEvent.click(await screen.findByRole('button', { name: 'Pular esta pergunta' }));
  await screen.findByLabelText(/prefere ser chamad/i);
  fireEvent.click(button('Pular esta pergunta'));
  return (await screen.findByLabelText(/data de nascimento/i)) as HTMLInputElement;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('US1/AC1 AC2 AC3 AC4 FR-006 FR-007 FR-008: cria pelo nome e salva cada resposta, só ela, com a versão atual', async () => {
  const { writes } = wizardNetwork();
  render(<ResidentWizardPage go={() => undefined} />);
  const birth = await reachBirthDate();
  fireEvent.change(birth, { target: { value: '1941-03-14' } });
  fireEvent.click(button('Continuar'));
  fireEvent.click(await screen.findByRole('radio', { name: 'Feminino' })); // escolha avança sozinha
  expect(await screen.findByLabelText(/CPF/)).toBeTruthy();

  // Pular não grava nada; cada resposta é gravada sozinha, sobre a versão devolvida.
  expect(writes.map(({ method, url, version, data }) => ({ method, url, version, data }))).toEqual([
    { method: 'POST', url: '/api/residents', version: undefined, data: { name: 'Maria Aparecida Souza' } },
    { method: 'PATCH', url: `/api/residents/${ID}`, version: 1, data: { birthDate: '1941-03-14' } },
    { method: 'PATCH', url: `/api/residents/${ID}`, version: 2, data: { sex: 'Feminino' } },
  ]);
  expect(new Set(writes.map((w) => w.requestId)).size).toBe(3);
});

it('US1/AC8 SC-002 FR-008 Constitution V: falha ao salvar não avança nem perde a resposta; repetir usa o mesmo requestId', async () => {
  const { writes, state } = wizardNetwork();
  render(<ResidentWizardPage go={() => undefined} />);
  const birth = await reachBirthDate();
  fireEvent.change(birth, { target: { value: '1941-03-14' } });
  state.failNext = true;
  fireEvent.click(button('Continuar'));

  expect(await screen.findByRole('alert')).toBeTruthy();
  const still = screen.getByLabelText(/data de nascimento/i) as HTMLInputElement;
  expect(still.value).toBe('1941-03-14');
  expect(screen.queryByRole('radio', { name: 'Feminino' })).toBeNull();

  fireEvent.click(button('Continuar'));
  expect(await screen.findByRole('radio', { name: 'Feminino' })).toBeTruthy();
  const patches = writes.filter((w) => w.method === 'PATCH');
  expect(patches).toHaveLength(2);
  expect(patches[0].requestId).toBe(patches[1].requestId);
  expect(patches.map((w) => w.data)).toEqual([{ birthDate: '1941-03-14' }, { birthDate: '1941-03-14' }]);
  expect(writes.filter((w) => w.method === 'POST')).toHaveLength(1);
});

beforeEach(() => {
  window.localStorage.clear();
});

it('US2/AC4 AC5 FR-003 FR-005: no celular, ＋ flutuante só para quem cadastra e na aba Ativos; modo lista/cards lembrado', async () => {
  const mobile = (query: string) => ({
    matches: /max-width/.test(query),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  });
  vi.stubGlobal('matchMedia', mobile);
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: mobile });
  let canCreate = true;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      json({
        residents: String(input).includes('status=archived')
          ? [{ id: 'z', name: 'Olga Batista', archived: true, photo: null }]
          : [{ id: 'a', name: 'José Almeida', archived: false, photo: null }],
        permissions: { canCreate },
        hidden: [],
      }),
    ),
  );

  render(<ResidentsListPage go={() => undefined} />);
  expect(await screen.findByText('José Almeida')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Cadastrar residente' })).toBeTruthy();
  fireEvent.click(button('Cards'));
  expect(button('Cards').getAttribute('aria-pressed')).toBe('true');
  expect(button('Lista').getAttribute('aria-pressed')).toBe('false');

  cleanup();
  render(<ResidentsListPage go={() => undefined} />);
  expect(await screen.findByText('José Almeida')).toBeTruthy();
  expect(button('Cards').getAttribute('aria-pressed')).toBe('true'); // lembrado no aparelho
  fireEvent.click(screen.getByRole('button', { name: /^Arquivados/ }));
  expect(await screen.findByText('Olga Batista')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Cadastrar residente' })).toBeNull();

  cleanup();
  canCreate = false;
  render(<ResidentsListPage go={() => undefined} />);
  expect(await screen.findByText('José Almeida')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Cadastrar residente' })).toBeNull();
});
