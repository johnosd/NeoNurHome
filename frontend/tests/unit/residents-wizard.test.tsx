import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEAVE_MESSAGE } from '../../src/features/access/leaveGuard';
import { ResidentWizardPage } from '../../src/features/residents/ResidentWizardPage';

// 008, US1: complementam os contratos travados (tests/contracts/008-residentes-celular.test.tsx).
// Servidor falso: guarda o cadastro, conta as gravações e deixa o teste trocar a próxima resposta.

const ID = 'r-0000-0008';
const VALID_CPF = '529.982.247-25';

type Write = { method: string; url: string; body: Record<string, unknown> | null };
type Override = (write: Write) => Response | 'network' | undefined;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function fakeServer({
  hidden = [] as string[],
  cep,
  completion = {},
}: {
  hidden?: string[];
  cep?: (body: { cep: string }) => Response;
  completion?: Record<string, unknown>;
} = {}) {
  const writes: Write[] = [];
  const queue: Override[] = [];
  const state = { data: {} as Record<string, unknown>, version: 0, photo: null as string | null };
  const view = () => ({
    id: ID,
    version: state.version,
    archived: false,
    name: String(state.data.name ?? ''),
    photo: state.photo,
    data: state.data,
    hidden,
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
      missing: ['photo'],
      missingHidden: 1,
      sections: {
        personal: { filled: 1, total: 7, hiddenFilled: 0 },
        health: { filled: 0, total: 7, hiddenFilled: 0 },
        contacts: { filled: 0, total: 3, hiddenFilled: 0 },
        admission: { filled: 0, total: 8, hiddenFilled: 0 },
        files: { filled: 0, total: 0, hiddenFilled: 0 },
      },
      ...completion,
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/residents/cep-lookup') {
        const body = JSON.parse(String(init?.body));
        return cep ? cep(body) : reply({ error: 'cep-unavailable' }, 503);
      }
      if (method === 'GET' && url === '/api/residents') {
        return reply({ residents: [], permissions: { canCreate: true }, hidden });
      }
      if (method === 'GET') return reply({ resident: view() });
      const isFile = url.includes('/files?');
      const write: Write = { method, url, body: isFile ? null : JSON.parse(String(init?.body)) };
      writes.push(write);
      const override = queue.shift()?.(write);
      if (override === 'network') throw new TypeError('Failed to fetch');
      if (override) return override;
      if (isFile) {
        state.photo = `/api/residents/${ID}/files/photo`;
        return reply({ file: { id: 'f1', category: 'photo' } }, 201);
      }
      const data = { ...(write.body?.data as Record<string, unknown>) };
      if (Array.isArray(data.contacts)) {
        data.contacts = data.contacts.map((contact: Record<string, unknown>, i: number) => ({
          id: `c-${i}`,
          ...contact,
        }));
      }
      for (const [key, value] of Object.entries(data)) {
        if (value === '') delete state.data[key];
        else state.data[key] = value;
      }
      state.version += 1;
      return reply({ resident: view() }, method === 'POST' ? 201 : 200);
    }),
  );
  const patches = () => writes.filter((w) => w.method === 'PATCH').map((w) => w.body?.data);
  return { writes, state, view, patches, next: (override: Override) => queue.push(override) };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

/** A pergunta está na tela: campo com rótulo ou grupo de opções. */
function question(name: RegExp): HTMLElement | null {
  return screen.queryByLabelText(name) ?? screen.queryByRole('group', { name });
}

async function start(name = 'Maria Aparecida Souza') {
  render(<ResidentWizardPage go={() => undefined} />);
  const field = await screen.findByLabelText('Qual é o nome completo do residente?');
  fireEvent.change(field, { target: { value: name } });
  fireEvent.click(button('Continuar'));
  await screen.findByRole('button', { name: 'Pular esta pergunta' });
}

/** Pula perguntas até a pedida aparecer. */
async function skipTo(name: RegExp): Promise<HTMLElement> {
  for (let i = 0; i < 16; i += 1) {
    const found = question(name);
    if (found) return found;
    fireEvent.click(button('Pular esta pergunta'));
    await flush();
  }
  throw new Error(`pergunta não apareceu: ${name}`);
}

async function answer(name: RegExp, value: string) {
  const field = (await skipTo(name)) as HTMLInputElement;
  fireEvent.change(field, { target: { value } });
  fireEvent.click(button(/^(Continuar|Concluir)$/));
  await flush();
}

describe('passos visíveis (FR-013)', () => {
  it('pergunta de item oculto some e não conta em "n de N"', async () => {
    fakeServer({ hidden: ['preferredName', 'cpf'] });
    render(<ResidentWizardPage go={() => undefined} />);
    expect(await screen.findByText('Pergunta 1 de 12')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Qual é o nome completo do residente?'), {
      target: { value: 'Maria Aparecida Souza' },
    });
    fireEvent.click(button('Continuar'));
    await screen.findByText('Pergunta 2 de 12');
    fireEvent.click(button('Pular esta pergunta'));
    expect(await screen.findByLabelText(/data de nascimento/i)).toBeTruthy();
    expect(screen.queryByLabelText(/prefere ser chamad/i)).toBeNull();
    await skipTo(/CEP do endereço/);
    expect(screen.queryByLabelText(/CPF/)).toBeNull();
  });

  it('sem o nome do responsável visível, somem as três perguntas dele', async () => {
    fakeServer({ hidden: ['contactName'] });
    render(<ResidentWizardPage go={() => undefined} />);
    expect(await screen.findByText('Pergunta 1 de 11')).toBeTruthy();
  });

  it('responsável pulado: vínculo e telefone não aparecem e o cadastro termina', async () => {
    fakeServer();
    await start();
    await skipTo(/Quem é o responsável/);
    expect(button('Pular esta pergunta')).toBeTruthy();
    fireEvent.click(button('Pular esta pergunta'));
    expect(await screen.findByRole('heading', { name: 'Cadastro de Maria salvo' })).toBeTruthy();
  });
});

describe('gravação de cada resposta (FR-008)', () => {
  it('voltar sem alterar não grava; alterar grava; apagar grava a remoção', async () => {
    const server = fakeServer();
    await start();
    await answer(/data de nascimento/i, '1941-03-14');
    await screen.findByRole('group', { name: 'Qual é o sexo?' });
    expect(server.patches()).toEqual([{ birthDate: '1941-03-14' }]);

    fireEvent.click(button('Voltar à pergunta anterior'));
    const birth = screen.getByLabelText(/data de nascimento/i) as HTMLInputElement;
    expect(birth.value).toBe('1941-03-14');
    fireEvent.click(button('Continuar'));
    await screen.findByRole('group', { name: 'Qual é o sexo?' });
    expect(server.patches()).toHaveLength(1);

    fireEvent.click(button('Voltar à pergunta anterior'));
    fireEvent.change(screen.getByLabelText(/data de nascimento/i), { target: { value: '1941-03-15' } });
    fireEvent.click(button('Continuar'));
    await screen.findByRole('group', { name: 'Qual é o sexo?' });

    fireEvent.click(button('Voltar à pergunta anterior'));
    fireEvent.change(screen.getByLabelText(/data de nascimento/i), { target: { value: '' } });
    expect(button('Continuar')).toBeTruthy(); // havia valor salvo: não é "Pular"
    fireEvent.click(button('Continuar'));
    await screen.findByRole('group', { name: 'Qual é o sexo?' });
    expect(server.patches()).toEqual([
      { birthDate: '1941-03-14' },
      { birthDate: '1941-03-15' },
      { birthDate: '' },
    ]);
  });

  it('resposta inválida não grava e mostra a mensagem na pergunta', async () => {
    const server = fakeServer();
    await start();
    await answer(/CPF/, '111.111.111-11');
    expect(screen.getByText('Confira o CPF: o número informado não é válido.')).toBeTruthy();
    expect(server.patches()).toEqual([]);
  });

  it('CPF de outro residente: mensagem com o nome e o link, sem avançar', async () => {
    const server = fakeServer();
    await start();
    server.next(() =>
      reply({ error: 'cpf-taken', existing: { id: 'x9', name: 'José Almeida', archived: false } }, 409),
    );
    await answer(/CPF/, VALID_CPF);
    expect(screen.getByText('Este CPF já está no cadastro de outro residente.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'José Almeida' }).getAttribute('href')).toBe(
      '/app/residentes/x9',
    );
    expect(screen.getByLabelText(/CPF/)).toBeTruthy();
  });

  it('cadastro alterado por outra pessoa: avisa, mantém a resposta e regrava sobre a versão nova', async () => {
    const server = fakeServer();
    await start();
    server.next(() => {
      server.state.version = 7; // outra pessoa salvou no meio
      return reply({ error: 'resident-changed', resident: server.view() }, 409);
    });
    await answer(/data de nascimento/i, '1941-03-14');
    expect(screen.getByRole('alert').textContent).toMatch(/alterado por outra pessoa/);
    expect((screen.getByLabelText(/data de nascimento/i) as HTMLInputElement).value).toBe('1941-03-14');
    fireEvent.click(button('Continuar'));
    await screen.findByRole('group', { name: 'Qual é o sexo?' });
    const [first, second] = server.writes.filter((w) => w.method === 'PATCH');
    expect(second.body?.version).toBe(7);
    expect(second.body?.requestId).not.toBe(first.body?.requestId);
  });
});

describe('escolhas, endereço e responsável', () => {
  it('"Alergias informadas" pede "Quais?" e só grava ao continuar', async () => {
    const server = fakeServer();
    await start();
    const group = await skipTo(/tem alguma alergia/);
    fireEvent.click(within(group).getByRole('radio', { name: 'Alergias informadas' }));
    const which = screen.getByLabelText('Quais?');
    expect(server.patches()).toEqual([]);
    fireEvent.change(which, { target: { value: 'Dipirona' } });
    fireEvent.click(button('Continuar'));
    await screen.findByLabelText(/Quem é o responsável/);
    expect(server.patches()).toEqual([{ allergyStatus: 'Alergias informadas', allergies: 'Dipirona' }]);
  });

  it('responsável: nome, vínculo "Outro" com o texto digitado e telefone só com dígitos', async () => {
    const server = fakeServer();
    await start();
    await answer(/Quem é o responsável/, 'Pedro  Souza');
    const group = await screen.findByRole('group', { name: 'Qual é o vínculo de Pedro com Maria?' });
    fireEvent.click(within(group).getByRole('radio', { name: 'Outro' }));
    fireEvent.change(screen.getByLabelText('Qual?'), { target: { value: 'Afilhado' } });
    fireEvent.click(button('Continuar'));
    await screen.findByLabelText(/telefone de Pedro/);
    await answer(/telefone de Pedro/, '31999990000');
    expect(await screen.findByRole('heading', { name: 'Cadastro de Maria salvo' })).toBeTruthy();
    expect(server.patches()).toEqual([
      { contacts: [{ name: 'Pedro Souza' }] },
      { contacts: [{ id: 'c-0', name: 'Pedro Souza', relationship: 'Afilhado' }] },
      { contacts: [{ id: 'c-0', name: 'Pedro Souza', relationship: 'Afilhado', phone: '31999990000' }] },
    ]);
  });

  it('CEP encontrado: resumo, "Corrigir endereço", número e grava o endereço inteiro', async () => {
    const server = fakeServer({
      cep: () =>
        reply({ address: { street: 'Rua Fictícia', neighborhood: 'Centro', city: 'Contagem', state: 'MG' } }),
    });
    await start();
    const cep = await skipTo(/CEP do endereço/);
    fireEvent.change(cep, { target: { value: '32040000' } });
    await screen.findByText('Rua Fictícia');
    expect(screen.getByText('Centro · Contagem/MG')).toBeTruthy();
    expect(button('Corrigir endereço')).toBeTruthy();
    expect(screen.queryByLabelText('Logradouro')).toBeNull();
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '120' } });
    fireEvent.click(button('Continuar'));
    await screen.findByLabelText(/acomodação/);
    expect(server.patches()).toEqual([
      {
        address: {
          postalCode: '32040000',
          street: 'Rua Fictícia',
          neighborhood: 'Centro',
          city: 'Contagem',
          state: 'MG',
          country: 'Brasil',
          number: '120',
        },
      },
    ]);
  });

  it.each([
    ['não encontrado', () => reply({ error: 'cep-not-found' }, 404), 'CEP não encontrado.'],
    ['serviço fora', () => reply({ error: 'cep-unavailable' }, 503), 'Não foi possível buscar o CEP'],
  ])('CEP %s: aviso e campos do endereço para preencher à mão', async (_case, cep, message) => {
    fakeServer({ cep });
    await start();
    const field = await skipTo(/CEP do endereço/);
    fireEvent.change(field, { target: { value: '32040000' } });
    expect(await screen.findByText(new RegExp(message))).toBeTruthy();
    expect(screen.getByLabelText('Logradouro')).toBeTruthy();
    expect(screen.getByLabelText('Cidade')).toBeTruthy();
  });
});

describe('foto (passo 2)', () => {
  const photo = () => new File([new Uint8Array([1, 2, 3])], 'rosto.png', { type: 'image/png' });
  const fileInput = () =>
    document.querySelector<HTMLInputElement>('.rs-wz input[type="file"]') as HTMLInputElement;

  it('enviada: avança sozinha', async () => {
    const server = fakeServer();
    await start();
    fireEvent.change(fileInput(), { target: { files: [photo()] } });
    expect(await screen.findByLabelText(/prefere ser chamad/i)).toBeTruthy();
    expect(server.writes.filter((w) => w.url.includes('category=photo'))).toHaveLength(1);
  });

  it('falha: alerta e nova tentativa com o mesmo requestId; dá para pular', async () => {
    const server = fakeServer();
    await start();
    server.next(() => reply({ error: 'storage-unavailable' }, 503));
    fireEvent.change(fileInput(), { target: { files: [photo()] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/foto/);
    expect(button('Pular esta pergunta')).toBeTruthy();
    fireEvent.click(button('Tentar enviar de novo'));
    expect(await screen.findByLabelText(/prefere ser chamad/i)).toBeTruthy();
    const ids = server.writes.map((w) => new URL(w.url, 'https://x').searchParams.get('requestId'));
    expect(ids).toHaveLength(3); // POST do nome + 2 envios
    expect(ids[1]).toBe(ids[2]);
  });
});

describe('saída e fim (FR-014, FR-018)', () => {
  it('resposta digitada e não salva liga o aviso de saída', async () => {
    fakeServer();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    await start();
    await skipTo(/data de nascimento/i);
    fireEvent.change(screen.getByLabelText(/data de nascimento/i), { target: { value: '1941-03-14' } });
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    fireEvent.click(button('Voltar à pergunta anterior'));
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE);
    expect(screen.getByLabelText(/data de nascimento/i)).toBeTruthy(); // desistiu de voltar
  });

  it('tela final: percentual, o que falta sem nomear oculto, seções e recomeçar', async () => {
    const go = vi.fn();
    fakeServer({ hidden: ['contactName'] });
    render(<ResidentWizardPage go={go} />);
    fireEvent.change(await screen.findByLabelText('Qual é o nome completo do residente?'), {
      target: { value: 'Maria Aparecida Souza' },
    });
    fireEvent.click(button('Continuar'));
    await screen.findByRole('button', { name: 'Pular esta pergunta' });
    await answer(/prefere ser chamad/i, 'Dona Cida');
    for (let i = 0; i < 12 && !screen.queryByRole('heading', { name: /salvo$/ }); i += 1) {
      fireEvent.click(button('Pular esta pergunta'));
      await flush();
    }
    expect(screen.getByRole('heading', { name: 'Cadastro de Dona Cida salvo' })).toBeTruthy();
    const summary = screen.getByRole('region', { name: 'Preenchimento do cadastro' });
    expect(summary.textContent).toContain('Cadastro incompleto');
    expect(summary.textContent).toContain('4%');
    expect(summary.textContent).toContain('Faltam: Foto e mais 1 item que seu perfil não vê.');
    const personal = screen.getByRole('link', { name: /Dados pessoais/ });
    expect(personal.textContent).toContain('1 de 7 preenchidos');
    expect(personal.getAttribute('href')).toBe(`/app/residentes/${ID}/editar?secao=personal`);
    expect(screen.getByRole('link', { name: /Pertences e anexos/ }).textContent).toContain(
      'Nada adicionado ainda',
    );
    expect(screen.getByRole('link', { name: 'Abrir perfil de Dona Cida' }).getAttribute('href')).toBe(
      `/app/residentes/${ID}`,
    );
    fireEvent.click(button('Cadastrar outro residente'));
    expect(await screen.findByLabelText('Qual é o nome completo do residente?')).toBeTruthy();
    expect((screen.getByLabelText('Qual é o nome completo do residente?') as HTMLInputElement).value).toBe(
      '',
    );
  });
});
