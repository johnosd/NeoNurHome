import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResidentFormPage } from '../../src/features/residents/ResidentFormPage';
import { mergeCep } from '../../src/features/residents/cep';
import { mockFetch } from './access-helpers';

// 007: complementam os contratos travados (tests/contracts/007-busca-cep.test.tsx).

const LOOKUP = '/api/residents/cep-lookup';
const SEARCHING = 'Buscando o endereço…';
const NOT_FOUND = 'CEP não encontrado. Preencha o endereço à mão.';
const UNAVAILABLE = 'Não foi possível buscar o CEP agora. Preencha o endereço à mão.';
const FOUND = {
  body: { address: { street: 'Rua Fictícia', neighborhood: 'Centro', city: 'Contagem', state: 'MG' } },
};

type Reply = { status?: number; body?: unknown } | Error;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function openForm(answer: (init?: RequestInit) => Reply | Promise<Reply>) {
  const calls = mockFetch((url, init) =>
    url === LOOKUP ? answer(init) : { body: { residents: [], permissions: { canCreate: true }, hidden: [] } },
  );
  const view = render(<ResidentFormPage go={() => undefined} />);
  return { ...calls, view };
}

/** Resposta que o teste libera quando quiser. */
function held() {
  let release: (reply: Reply) => void = () => undefined;
  const promise = new Promise<Reply>((resolve) => {
    release = resolve;
  });
  return { promise, release: (reply: Reply) => release(reply) };
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

describe('mergeCep', () => {
  const atStart = { postalCode: '32040-000', number: '10', complement: 'Casa 2', country: 'Portugal' };

  it('não apaga o que o CEP não traz e mantém o país informado', () => {
    const next = mergeCep({
      current: { ...atStart, street: 'Rua Antiga' },
      atStart: { ...atStart, street: 'Rua Antiga' },
      result: { city: 'Contagem', state: 'MG' },
      appliedCep: '30000000',
      cep: '32040000',
    });
    expect(next).toEqual({ ...atStart, street: 'Rua Antiga', city: 'Contagem', state: 'MG' });
  });

  it('primeiro CEP do endereço mantém número e complemento já digitados', () => {
    const next = mergeCep({
      current: atStart,
      atStart,
      result: { street: 'Rua Nova' },
      appliedCep: null,
      cep: '32040000',
    });
    expect(next).toMatchObject({ street: 'Rua Nova', number: '10', complement: 'Casa 2' });
  });

  it('CEP trocado não limpa o número digitado depois de a busca começar', () => {
    const next = mergeCep({
      current: { ...atStart, number: '55' },
      atStart,
      result: { street: 'Rua Nova' },
      appliedCep: '30000000',
      cep: '32040000',
    });
    expect(next).toMatchObject({ number: '55', complement: '' });
  });
});

describe('avisos junto do CEP', () => {
  it('região de aviso existe vazia desde o início e o texto antigo saiu', async () => {
    openForm(() => FOUND);
    await screen.findByLabelText('CEP');
    expect(document.querySelector('.rs-cep-live')?.getAttribute('role')).toBe('status');
    expect(document.querySelector('.rs-cep-live')?.textContent).toBe('');
    expect(screen.queryByText(/Preenchimento manual/)).toBeNull();
  });

  it('buscando some quando o endereço chega, sem bloquear o formulário', async () => {
    const reply = held();
    openForm(() => reply.promise);
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    expect(screen.getByText(SEARCHING)).toBeTruthy();
    expect(input('Logradouro').disabled).toBe(false);
    await act(async () => reply.release(FOUND));
    await flush();
    expect(screen.queryByText(SEARCHING)).toBeNull();
    expect(input('Logradouro').value).toBe('Rua Fictícia');
  });

  it.each([
    ['CEP inexistente', { status: 404, body: { error: 'cep-not-found' } }, NOT_FOUND],
    ['serviço fora', { status: 503, body: { error: 'cep-unavailable' } }, UNAVAILABLE],
    ['sem rede', new Error('offline'), UNAVAILABLE],
    ['resposta sem endereço', { body: { residents: [] } }, UNAVAILABLE],
  ] as [string, Reply, string][])('%s: avisa e não altera nada', async (_name, reply, message) => {
    openForm(() => reply);
    await screen.findByLabelText('CEP');
    type('Logradouro', 'Digitada à mão');
    type('CEP', '32040000');
    expect(await screen.findByText(message)).toBeTruthy();
    expect(input('Logradouro').value).toBe('Digitada à mão');
    expect(input('País').value).toBe('');
    // Apagar um dígito tira o aviso; completar de novo tenta outra vez.
    type('CEP', '3204000');
    expect(screen.queryByText(message)).toBeNull();
    type('CEP', '32040000');
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('passados 8 segundos sem resposta, avisa que está indisponível', async () => {
    openForm(
      (init) =>
        new Promise<Reply>((resolve) => {
          init?.signal?.addEventListener('abort', () => resolve(new Error('aborted')));
        }),
    );
    await screen.findByLabelText('CEP');
    vi.useFakeTimers();
    type('CEP', '32040000');
    await act(() => vi.advanceTimersByTimeAsync(7_900));
    expect(screen.getByText(SEARCHING)).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(screen.getByText(UNAVAILABLE)).toBeTruthy();
  });
});

describe('busca em andamento', () => {
  it('trocar de aba não perde a resposta', async () => {
    const reply = held();
    openForm(() => reply.promise);
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    fireEvent.click(screen.getByRole('tab', { name: /Saúde/ }));
    await act(async () => reply.release(FOUND));
    await flush();
    fireEvent.click(screen.getByRole('tab', { name: /Dados pessoais/ }));
    expect(input('Logradouro').value).toBe('Rua Fictícia');
  });

  it('cursor já em outro campo não é movido', async () => {
    const reply = held();
    openForm(() => reply.promise);
    await screen.findByLabelText('CEP');
    input('CEP').focus();
    type('CEP', '32040000');
    input('Complemento').focus();
    await act(async () => reply.release(FOUND));
    await flush();
    expect(input('Logradouro').value).toBe('Rua Fictícia');
    expect(document.activeElement).toBe(input('Complemento'));
  });

  it('CEP de cidade, sem rua: o cursor vai para o logradouro vazio', async () => {
    openForm(() => ({ body: { address: { city: 'Divinópolis', state: 'MG' } } }));
    await screen.findByLabelText('CEP');
    input('CEP').focus();
    type('CEP', '35500000');
    await vi.waitFor(() => expect(document.activeElement).toBe(input('Logradouro')));
  });

  it('repetir o mesmo CEP enquanto busca não pede duas vezes', async () => {
    const reply = held();
    const { calls } = openForm(() => reply.promise);
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    type('CEP', '3204000');
    type('CEP', '32040000');
    expect(screen.getByText(SEARCHING)).toBeTruthy();
    expect(calls.filter((c) => c.url === LOOKUP)).toHaveLength(1);
  });

  it('resposta depois de sair da tela é ignorada', async () => {
    const reply = held();
    const { view } = openForm(() => reply.promise);
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    view.unmount();
    const errors = vi.spyOn(console, 'error');
    await act(async () => reply.release(FOUND));
    await flush();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe('endereço dos responsáveis', () => {
  const field = (index: number, name: string) =>
    document.getElementById(`contacts.${index}.address-${name}`) as HTMLInputElement;
  const typeIn = (index: number, name: string, value: string) =>
    fireEvent.change(field(index, name), { target: { value } });

  async function openContacts(count: number, answer: Parameters<typeof openForm>[0]) {
    const opened = openForm(answer);
    await screen.findByLabelText('CEP');
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    for (let i = 0; i < count; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Adicionar responsável/ }));
    }
    return opened;
  }

  const cepOf = (init?: RequestInit) => (JSON.parse(String(init?.body)) as { cep: string }).cep;
  const streetFor = (init?: RequestInit) => ({
    body: { address: { street: `Rua ${cepOf(init)}`, city: 'Contagem', state: 'MG' } },
  });

  it('cada bloco recebe o seu endereço e a consulta diz que é de responsável', async () => {
    const { calls } = await openContacts(2, streetFor);
    typeIn(0, 'postalCode', '11111000');
    typeIn(1, 'postalCode', '22222000');
    await vi.waitFor(() => expect(field(1, 'street').value).toBe('Rua 22222000'));
    expect(field(0, 'street').value).toBe('Rua 11111000');
    expect(
      calls.filter((c) => c.url === LOOKUP).map((c) => JSON.parse(String(c.init?.body))),
    ).toEqual([
      { cep: '11111000', target: 'contact' },
      { cep: '22222000', target: 'contact' },
    ]);
    fireEvent.click(screen.getByRole('tab', { name: /Dados pessoais/ }));
    expect(input('Logradouro').value).toBe('');
  });

  it('remover um bloco com a busca pendente não muda os outros', async () => {
    const reply = held();
    await openContacts(2, () => reply.promise);
    typeIn(0, 'postalCode', '11111000');
    fireEvent.click(screen.getByRole('button', { name: 'Remover responsável 1' }));
    await act(async () => reply.release(FOUND));
    await flush();
    expect(field(0, 'street').value).toBe('');
    expect(field(0, 'postalCode').value).toBe('');
    expect(screen.queryByText(SEARCHING)).toBeNull();
  });

  it('bloco que muda de posição é preenchido e o cursor segue o bloco certo', async () => {
    const reply = held();
    await openContacts(3, () => reply.promise);
    field(1, 'postalCode').focus();
    typeIn(1, 'postalCode', '22222000');
    fireEvent.click(screen.getByRole('button', { name: 'Remover responsável 1' }));
    field(1, 'postalCode').focus(); // agora é o CEP do antigo terceiro bloco
    await act(async () => reply.release(FOUND));
    await flush();
    expect(field(0, 'street').value).toBe('Rua Fictícia');
    expect(field(1, 'street').value).toBe('');
    expect(document.activeElement).toBe(field(1, 'postalCode'));
  });

  it('copiar o endereço do residente não busca e descarta a busca pendente', async () => {
    const reply = held();
    const { calls } = openForm((init) =>
      cepOf(init) === '11111000' ? reply.promise : streetFor(init),
    );
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    await vi.waitFor(() => expect(input('Logradouro').value).toBe('Rua 32040000'));
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar responsável/ }));
    typeIn(0, 'postalCode', '11111000');
    fireEvent.click(screen.getByRole('button', { name: 'Copiar endereço do residente' }));
    await act(async () => reply.release(FOUND));
    await flush();
    expect(field(0, 'street').value).toBe('Rua 32040000');
    expect(screen.queryByText(SEARCHING)).toBeNull();
    typeIn(0, 'postalCode', '32040000'); // o CEP copiado já é o dono do endereço
    expect(calls.filter((c) => c.url === LOOKUP)).toHaveLength(2);
  });

  it('bloco vazio continua descartado e o identificador da tela não é enviado', async () => {
    const { calls } = await openContacts(2, streetFor);
    typeIn(0, 'postalCode', '11111000');
    await vi.waitFor(() => expect(field(0, 'street').value).toBe('Rua 11111000'));
    fireEvent.change(screen.getAllByLabelText('Nome do responsável')[0], {
      target: { value: 'Carla Prado' },
    });
    fireEvent.click(screen.getByRole('tab', { name: /Dados pessoais/ }));
    type('Nome completo *', 'Maria da Silva');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    const save = () => calls.find((c) => c.url === '/api/residents' && c.init?.method === 'POST');
    await vi.waitFor(() => expect(save()).toBeTruthy());
    const { contacts } = JSON.parse(String(save()?.init?.body)).data;
    expect(contacts).toEqual([
      {
        name: 'Carla Prado',
        address: {
          postalCode: '11111000',
          street: 'Rua 11111000',
          city: 'Contagem',
          state: 'MG',
          country: 'Brasil',
        },
      },
    ]);
  });

  it('endereço de responsável oculto para o perfil não tem campo nem busca', async () => {
    mockFetch(() => ({
      body: { residents: [], permissions: { canCreate: true }, hidden: ['contactAddress'] },
    }));
    render(<ResidentFormPage go={() => undefined} />);
    await screen.findByLabelText('CEP');
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar responsável/ }));
    expect(field(0, 'postalCode')).toBeNull();
  });

  it('abrir um cadastro salvo não busca; redigitar o mesmo CEP também não', async () => {
    const id = '6f1c2d3e-0000-4000-8000-00000000c0a7';
    const resident = {
      id,
      version: 1,
      archived: false,
      name: 'Maria da Silva',
      photo: null,
      data: {
        name: 'Maria da Silva',
        contacts: [
          {
            id: 'c1',
            name: 'Carla Prado',
            address: {
              postalCode: '30000000',
              street: 'Rua Salva',
              number: '10',
              city: 'Betim',
              state: 'MG',
            },
          },
        ],
      },
      hidden: [],
      files: {},
      permissions: { canEdit: true, canArchive: true, canViewHistory: true },
    };
    const { calls } = mockFetch((url, init) => (url === LOOKUP ? streetFor(init) : { body: { resident } }));
    render(<ResidentFormPage residentId={id} go={() => undefined} />);
    await screen.findByLabelText('CEP');
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    typeIn(0, 'postalCode', '3000000');
    typeIn(0, 'postalCode', '30000000');
    expect(calls.filter((c) => c.url === LOOKUP)).toHaveLength(0);
    typeIn(0, 'postalCode', '32040000');
    await vi.waitFor(() => expect(field(0, 'street').value).toBe('Rua 32040000'));
    expect(field(0, 'number').value).toBe(''); // CEP trocado com rua
  });
});

// Relato do usuário (2026-12-07): "escrevo o CEP, dou Tab e não preenche".
describe('não preencher sem aviso', () => {
  it.each(['01.001-000', ' 32040-000', '32040 000'])('CEP colado como "%s" vale', async (pasted) => {
    openForm(() => FOUND);
    await screen.findByLabelText('CEP');
    // O navegador corta o texto colado em `maxLength` antes de a máscara agir.
    const cep = input('CEP');
    type('CEP', pasted.slice(0, cep.maxLength));
    await vi.waitFor(() => expect(input('Logradouro').value).toBe('Rua Fictícia'));
  });

  it('redigitar o mesmo CEP com o endereço apagado busca de novo', async () => {
    const { calls } = openForm(() => FOUND);
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    await vi.waitFor(() => expect(input('Logradouro').value).toBe('Rua Fictícia'));
    fireEvent.click(screen.getByRole('button', { name: 'Corrigir endereço' }));
    type('Logradouro', '');
    type('Cidade', '');
    type('Número', '55');
    type('Bairro', 'Corrigido à mão');
    type('CEP', '3204000');
    type('CEP', '32040000');
    await vi.waitFor(() => expect(input('Logradouro').value).toBe('Rua Fictícia'));
    expect(input('Cidade').value).toBe('Contagem');
    expect(input('Número').value).toBe('55');
    expect(input('Bairro').value).toBe('Corrigido à mão'); // só completa o que falta
    expect(calls.filter((c) => c.url === LOOKUP)).toHaveLength(2);
  });
});

// FR-019 (pedido do usuário, 2026-12-07): o que veio do CEP fica bloqueado.
describe('campos preenchidos pelo CEP ficam bloqueados', () => {
  const FIX = 'Corrigir endereço';
  const NOTE = 'Preenchido pelo CEP.';
  const byId = (name: string, prefix = 'address') =>
    document.getElementById(`${prefix}-${name}`) as HTMLInputElement & HTMLSelectElement;
  /** Bloqueado = somente leitura (a lista de UF, que não tem leitura, fica desabilitada). */
  const isLocked = (name: string, prefix = 'address') => {
    const el = byId(name, prefix);
    return el.tagName === 'SELECT' ? el.disabled : el.readOnly;
  };
  const lockedOf = (prefix = 'address') =>
    ['postalCode', 'street', 'number', 'complement', 'neighborhood', 'city', 'state', 'country'].filter(
      (name) => isLocked(name, prefix),
    );
  const ALL = ['street', 'neighborhood', 'city', 'state', 'country'];
  const cepOf = (init?: RequestInit) => (JSON.parse(String(init?.body)) as { cep: string }).cep;

  async function filled(answer: Parameters<typeof openForm>[0] = () => FOUND) {
    const opened = openForm(answer);
    await screen.findByLabelText('CEP');
    type('CEP', '32040000');
    await vi.waitFor(() => expect(input('Cidade').value).toBe('Contagem'));
    return opened;
  }

  it('bloqueia só o que veio do CEP; número, complemento e CEP ficam livres', async () => {
    openForm(() => FOUND);
    await screen.findByLabelText('CEP');
    expect(lockedOf()).toEqual([]);
    expect(screen.queryByRole('button', { name: FIX })).toBeNull();
    type('CEP', '32040000');
    await vi.waitFor(() => expect(input('Cidade').value).toBe('Contagem'));
    expect(lockedOf()).toEqual(ALL);
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  it('CEP de cidade: rua e bairro, que não vieram, continuam livres mesmo depois de digitados', async () => {
    await filled(() => ({ body: { address: { city: 'Contagem', state: 'MG' } } }));
    expect(lockedOf()).toEqual(['city', 'state', 'country']);
    type('Logradouro', 'R');
    type('Logradouro', 'Rua digitada');
    expect(lockedOf()).toEqual(['city', 'state', 'country']);
  });

  it('"Corrigir endereço" libera tudo, leva ao logradouro, não salva e a correção vai no envio', async () => {
    const { calls } = await filled();
    const save = () => calls.find((c) => c.url === '/api/residents' && c.init?.method === 'POST');
    fireEvent.click(screen.getByRole('button', { name: FIX }));
    expect(lockedOf()).toEqual([]);
    expect(screen.queryByText(NOTE)).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(input('Logradouro')));
    expect(save()).toBeUndefined();
    type('Cidade', 'Cidade corrigida');
    type('Nome completo *', 'Maria da Silva');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    await vi.waitFor(() => expect(save()).toBeTruthy());
    expect(JSON.parse(String(save()?.init?.body)).data.address.city).toBe('Cidade corrigida');
  });

  it('trocar o CEP libera; se a busca falha dá para digitar; voltar ao CEP não trava o digitado', async () => {
    await filled((init) =>
      cepOf(init) === '32040000' ? FOUND : { status: 503, body: { error: 'cep-unavailable' } },
    );
    type('CEP', '3204000');
    expect(lockedOf()).toEqual([]);
    type('CEP', '32040000');
    expect(lockedOf()).toEqual(ALL);
    type('CEP', '88888888');
    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
    expect(lockedOf()).toEqual([]);
    type('Logradouro', 'Rua digitada à mão');
    type('CEP', '32040000');
    expect(lockedOf()).toEqual(['neighborhood', 'city', 'state', 'country']);
  });

  const saved = (address: Record<string, string>, contact?: Record<string, string>) => ({
    id: '6f1c2d3e-0000-4000-8000-00000000c0b8',
    version: 1,
    archived: false,
    name: 'Maria da Silva',
    photo: null,
    data: {
      name: 'Maria da Silva',
      address,
      contacts: contact ? [{ id: 'c1', name: 'Carla Prado', address: contact }] : [],
    },
    hidden: [],
    files: {},
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
  });

  async function openSaved(resident: ReturnType<typeof saved>) {
    const calls = mockFetch((url) => (url === LOOKUP ? FOUND : { body: { resident } }));
    render(<ResidentFormPage residentId={resident.id} go={() => undefined} />);
    await screen.findByLabelText('CEP');
    return calls;
  }

  it('cadastro salvo com CEP abre bloqueado no que está preenchido, sem buscar', async () => {
    const { calls } = await openSaved(
      saved(
        { postalCode: '30000000', street: 'Rua Salva', city: 'Betim', state: 'MG' },
        { postalCode: '30000000', city: 'Betim' },
      ),
    );
    expect(lockedOf()).toEqual(['street', 'city', 'state']);
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    expect(lockedOf('contacts.0.address')).toEqual(['city']);
    expect(calls.filter((c) => c.url === LOOKUP)).toHaveLength(0);
  });

  it('cadastro salvo sem CEP completo abre livre', async () => {
    await openSaved(saved({ street: 'Rua Salva', city: 'Betim', state: 'MG' }));
    expect(lockedOf()).toEqual([]);
    expect(screen.queryByRole('button', { name: FIX })).toBeNull();
  });

  it('cada responsável tem o seu bloqueio; copiar leva a situação do residente', async () => {
    await filled();
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    const add = screen.getByRole('button', { name: /Adicionar responsável/ });
    fireEvent.click(add);
    fireEvent.click(add);
    const copy = () => screen.getAllByRole('button', { name: 'Copiar endereço do residente' });
    fireEvent.click(copy()[0]);
    fireEvent.click(copy()[1]);
    expect(lockedOf('contacts.0.address')).toEqual(ALL);
    expect(lockedOf('contacts.1.address')).toEqual(ALL);
    fireEvent.click(screen.getAllByRole('button', { name: FIX })[0]);
    expect(lockedOf('contacts.0.address')).toEqual([]);
    expect(lockedOf('contacts.1.address')).toEqual(ALL);
    // Residente liberado: a cópia também chega livre.
    fireEvent.click(screen.getByRole('tab', { name: /Dados pessoais/ }));
    expect(lockedOf()).toEqual(ALL);
    fireEvent.click(screen.getByRole('button', { name: FIX }));
    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    fireEvent.click(copy()[1]);
    expect(lockedOf('contacts.1.address')).toEqual([]);
  });
});
