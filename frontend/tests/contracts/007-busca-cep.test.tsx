import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ResidentFormPage } from '../../src/features/residents/ResidentFormPage';

// Contratos travados de 007-busca-cep (tela). Não editar: a implementação deve satisfazê-los.
// Só o DOM e a rede são observados (contracts/cep-api.md). Nenhum texto de aviso é fixado:
// o desenho dos avisos (D3) é aprovado pelo usuário depois do planejamento.

const ID = '6f1c2d3e-0000-4000-8000-00000000c007';
const LOOKUP = '/api/residents/cep-lookup';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Reply = { status?: number; body: unknown };
type Lookup = { cep: string; target: string };

const json = ({ status = 200, body }: Reply) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function resident(address: Record<string, string>) {
  return {
    id: ID,
    version: 1,
    archived: false,
    name: 'Maria da Silva',
    photo: null,
    data: { name: 'Maria da Silva', address },
    hidden: [],
    files: { admissionPhotos: [] },
    qrUrl: `https://app.test/app/residentes/${ID}`,
    createdAt: '2026-12-07T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-07T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
  };
}

/** Rede falsa: lista/residente fixos e a consulta de CEP respondida por `answer`. */
function network(answer: (lookup: Lookup) => Reply | Promise<Reply>, saved?: object) {
  const lookups: Lookup[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === LOOKUP) {
        expect(init?.method).toBe('POST');
        const body = JSON.parse(String(init?.body)) as Lookup;
        lookups.push(body);
        return json(await answer(body));
      }
      return json({
        body: saved ? { resident: saved } : { residents: [], permissions: { canCreate: true }, hidden: [] },
      });
    }),
  );
  return lookups;
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

it('US1/AC1 FR-001 FR-002 FR-005 FR-013: ao completar o CEP preenche o endereço e leva ao número', async () => {
  const lookups = network(() => ({
    body: { address: { street: 'Rua Fictícia', neighborhood: 'Centro', city: 'Contagem', state: 'MG' } },
  }));
  render(<ResidentFormPage go={() => undefined} />);
  await screen.findByLabelText('CEP');
  input('CEP').focus();
  type('CEP', '3204');
  await settle();
  expect(lookups).toEqual([]);

  type('CEP', '32040000');
  await waitFor(() => expect(input('Logradouro').value).toBe('Rua Fictícia'));
  expect(lookups).toEqual([{ cep: '32040000', target: 'resident' }]);
  expect(input('CEP').value).toBe('32040-000');
  expect(input('Bairro').value).toBe('Centro');
  expect(input('Cidade').value).toBe('Contagem');
  expect(input('Estado / UF').value).toBe('MG');
  expect(input('País').value).toBe('Brasil');
  await waitFor(() => expect(document.activeElement).toBe(input('Número')));
});

it('US1/AC3 FR-003 FR-004: só um CEP novo busca; troca o endereço e limpa o número só quando vem rua', async () => {
  const answers: Record<string, object> = {
    '32040000': { street: 'Rua Nova', neighborhood: 'Centro', city: 'Contagem', state: 'MG' },
    '35500000': { city: 'Divinópolis', state: 'MG' },
  };
  const lookups = network(
    ({ cep }) => ({ body: { address: answers[cep] } }),
    resident({
      postalCode: '30000000',
      street: 'Rua Antiga',
      number: '10',
      complement: 'Casa 2',
      neighborhood: 'Velho',
      city: 'Betim',
      state: 'MG',
      country: 'Brasil',
    }),
  );
  render(<ResidentFormPage residentId={ID} go={() => undefined} />);
  await screen.findByLabelText('CEP');
  type('CEP', '3000000');
  type('CEP', '30000000');
  await settle();
  expect(lookups).toEqual([]); // abrir e redigitar o mesmo CEP não busca
  expect(input('Número').value).toBe('10');

  type('CEP', '32040000');
  await waitFor(() => expect(input('Logradouro').value).toBe('Rua Nova'));
  expect(input('Bairro').value).toBe('Centro');
  expect(input('Cidade').value).toBe('Contagem');
  expect(input('Número').value).toBe('');
  expect(input('Complemento').value).toBe('');

  type('Número', '55');
  type('CEP', '35500000'); // CEP único de cidade: sem rua nem bairro
  await waitFor(() => expect(input('Cidade').value).toBe('Divinópolis'));
  expect(input('Logradouro').value).toBe('Rua Nova');
  expect(input('Bairro').value).toBe('Centro');
  expect(input('Número').value).toBe('55');
  expect(lookups.map((lookup) => lookup.cep)).toEqual(['32040000', '35500000']);
});

it('FR-008 FR-010: resposta atrasada, campo digitado durante a busca e falha não destroem nada', async () => {
  const pending = new Map<string, (reply: Reply) => void>();
  network(({ cep }) => new Promise<Reply>((resolve) => pending.set(cep, resolve)));
  render(<ResidentFormPage go={() => undefined} />);
  await screen.findByLabelText('CEP');
  type('CEP', '11111000');
  await waitFor(() => expect(pending.has('11111000')).toBe(true));
  type('CEP', '22222000');
  await waitFor(() => expect(pending.has('22222000')).toBe(true));
  type('Cidade', 'Minha Cidade');

  pending.get('22222000')?.({ body: { address: { street: 'Rua B', city: 'Cidade B', state: 'SP' } } });
  await waitFor(() => expect(input('Logradouro').value).toBe('Rua B'));
  expect(input('Cidade').value).toBe('Minha Cidade');
  expect(input('Estado / UF').value).toBe('SP');

  pending.get('11111000')?.({ body: { address: { street: 'Rua A', city: 'Cidade A', state: 'RJ' } } });
  await settle();
  expect(input('Logradouro').value).toBe('Rua B');
  expect(input('Estado / UF').value).toBe('SP');

  type('CEP', '44444000');
  await waitFor(() => expect(pending.has('44444000')).toBe(true));
  pending.get('44444000')?.({ status: 503, body: { error: 'cep-unavailable' } });
  await settle();
  expect(input('Logradouro').value).toBe('Rua B');
  expect(input('Cidade').value).toBe('Minha Cidade');
  expect((screen.getByRole('button', { name: 'Salvar cadastro' }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});
