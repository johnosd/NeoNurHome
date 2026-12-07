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
