import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { brl, parsePrice, priceInput, quantityText } from '../../src/features/supplies/format';
import { eventText } from '../../src/features/supplies/ItemHistoryDialog';
import { MaterialsPage } from '../../src/features/supplies/MaterialsPage';
import type { ItemView } from '../../src/features/supplies/types';
import { mockFetch, type Reply } from './access-helpers';

// 018, US1: Materiais › Cadastro (prints 08 a 10). Lista com só o ícone de editar; no celular, a
// bolinha "+"; disponível, histórico e excluir dentro da janela (D-012).

const item = (id: string, name: string, extra: Partial<ItemView> = {}): ItemView => ({
  id,
  version: 1,
  name,
  code: null,
  category: 'Fraldas',
  unit: 'unidade',
  priceCents: 240,
  active: true,
  createdBy: { name: 'Bruna Lima' },
  createdAt: '2026-12-01T09:00',
  updatedBy: { name: 'Bruna Lima' },
  updatedAt: '2026-12-01T09:00',
  ...extra,
});
const M = item('i1', 'Fralda geriátrica M');
const P = item('i5', 'Fralda geriátrica P', { active: false, priceCents: 220 });
const G = item('i2', 'Fralda geriátrica G', { code: 'FRD-G-01', priceCents: 260, version: 3 });
const LUVA = item('i4', 'Luva de procedimento', { category: 'Higiene', unit: 'par', priceCents: 60 });
// O servidor ordena por nome; a tela põe os indisponíveis no fim.
const ALL = [G, M, P, LUVA];

type Write = (url: string, body: Record<string, unknown>) => Reply | undefined;

function serve({ items = ALL, write }: { items?: ItemView[]; write?: Write } = {}) {
  const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
  mockFetch((url, init) => {
    if ((init?.method ?? 'GET') !== 'GET') {
      const body = JSON.parse(String(init?.body));
      sent.push({ url, body });
      return write?.(url, body) ?? { status: 500, body: {} };
    }
    if (url === '/api/supplies/items') return { body: { items } };
    if (url.endsWith('/history')) {
      return {
        body: {
          events: [
            {
              type: 'supply_item_updated',
              at: '2026-12-02T10:15',
              by: { name: 'Bruna Lima' },
              changes: { priceCents: { before: 240, after: 260 } },
            },
            { type: 'supply_item_created', at: '2026-12-01T09:00', by: { name: 'Ana Souza' }, changes: null },
          ],
        },
      };
    }
    return { status: 404, body: { error: 'not-found' } };
  });
  return sent;
}

const asMobile = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /max-width/.test(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
const dialog = () => screen.getByRole('dialog');
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('formatação do dinheiro e do preço digitado', () => {
  it('centavos em reais e de volta', () => {
    expect(brl(260)).toBe('R$ 2,60');
    expect(brl(0)).toBe('R$ 0,00');
    expect(brl(123456)).toBe('R$ 1.234,56');
    expect(priceInput(260)).toBe('2,60');
    expect(priceInput(5)).toBe('0,05');
    for (const [raw, cents] of [
      ['2,60', 260],
      ['2.60', 260],
      ['2,6', 260],
      ['2', 200],
      ['R$ 2,60', 260],
      ['1.234,56', 123456],
      ['0', 0],
      ['9999,99', 999999],
    ] as const) {
      expect(parsePrice(raw)).toBe(cents);
    }
    for (const raw of ['', 'abc', '-1', '2,605', '10000', '1,2,3']) expect(parsePrice(raw)).toBeNull();
    expect(quantityText(1, 'unidade')).toBe('1 unidade');
    expect(quantityText(3, 'unidade')).toBe('3 unidades');
    expect(quantityText(2, 'par')).toBe('2 pares');
  });

  it('histórico em português', () => {
    expect(
      eventText({
        type: 'supply_item_updated',
        at: '2026-12-02T10:15',
        by: { name: 'Bruna' },
        changes: { priceCents: { before: 240, after: 260 }, code: { before: null, after: 'X-1' } },
      }),
    ).toBe('Alterado por Bruna: Preço: R$ 2,40 → R$ 2,60; Código: sem código → X-1');
    expect(eventText({ type: 'supply_item_deactivated', at: '', by: { name: 'Bruna' }, changes: null })).toBe(
      'Ficou indisponível · Bruna',
    );
  });
});

describe('Materiais › Cadastro', () => {
  it('lista com código, categoria, unidade e preço; indisponível no fim; só o ícone de editar', async () => {
    serve();
    render(<MaterialsPage view="items" go={vi.fn()} />);
    const list = await screen.findByRole('list', { name: 'Materiais cadastrados' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.querySelector('strong')?.textContent)).toEqual([
      'Fralda geriátrica G',
      'Fralda geriátrica M',
      'Luva de procedimento',
      'Fralda geriátrica P',
    ]);
    expect(rows[0].textContent).toContain('FRD-G-01 · Fraldas · por unidade · R$ 2,60');
    expect(rows[3].textContent).toContain('Indisponível');
    for (const row of rows) {
      const buttons = within(row).getAllByRole('button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].getAttribute('aria-label')).toMatch(/^Editar /);
    }
    // PC: o botão do cabeçalho, sem bolinha.
    expect(screen.getByRole('button', { name: 'Cadastrar material' })).toBeTruthy();
    expect(document.querySelector('.sp-fab')).toBeNull();
    // As duas abas do módulo, com a atual marcada.
    expect(screen.getByRole('link', { name: 'Cadastro' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Fechamento do mês' }).getAttribute('href')).toBe('/app/materiais');
  });

  it('celular: a bolinha "+" cadastra e o botão do cabeçalho some (um DOM por largura)', async () => {
    asMobile();
    serve();
    render(<MaterialsPage view="items" go={vi.fn()} />);
    await screen.findByRole('list', { name: 'Materiais cadastrados' });
    const fabs = document.querySelectorAll('.sp-fab');
    expect(fabs).toHaveLength(1);
    expect(fabs[0].getAttribute('aria-label')).toBe('Cadastrar material');
    fireEvent.click(fabs[0]);
    expect(within(dialog()).getByRole('heading', { name: 'Cadastrar material' })).toBeTruthy();
    expect(within(dialog()).queryByText('Disponível para uso')).toBeNull(); // só na edição
  });

  it('cadastrar: preço em reais vira centavos, código opcional; o reenvio repete o id', async () => {
    let attempt = 0;
    const sent = serve({
      write: (_url, body) => {
        attempt += 1;
        if (attempt === 1) return new Error('rede');
        return { status: 201, body: { item: item('n1', String(body.name)) } };
      },
    });
    render(<MaterialsPage view="items" go={vi.fn()} />);
    await screen.findByRole('list', { name: 'Materiais cadastrados' });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar material' }));
    expect(within(dialog()).getByLabelText(/Unidade/)).toHaveProperty('value', 'unidade');
    type(/Nome/, '  Absorvente geriátrico ');
    type(/Categoria/, 'Fraldas');
    type(/Preço por unidade/, '0,95');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog()).findByRole('alert')).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Absorvente geriátrico: material cadastrado.')).toBeTruthy();
    expect(sent).toHaveLength(2);
    expect(sent[0].url).toBe('/api/supplies/items');
    expect(sent[1].body).toEqual({
      requestId: sent[0].body.requestId,
      name: 'Absorvente geriátrico',
      code: null,
      category: 'Fraldas',
      unit: 'unidade',
      priceCents: 95,
    });
  });

  it('preço inválido não envia e aponta o campo; código repetido vem do servidor no campo', async () => {
    const sent = serve({ write: () => ({ status: 409, body: { error: 'item-code-taken' } }) });
    render(<MaterialsPage view="items" go={vi.fn()} />);
    await screen.findByRole('list', { name: 'Materiais cadastrados' });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar material' }));
    type(/Nome/, 'Fralda XG');
    type(/Código/, 'FRD-G-01');
    type(/Categoria/, 'Fraldas');
    type(/Preço por unidade/, 'dois reais');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog()).getByLabelText(/Preço por unidade/).getAttribute('aria-invalid')).toBe('true');
    expect(sent).toHaveLength(0);
    type(/Preço por unidade/, '3');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog()).findByText('Já existe um material com este código.')).toBeTruthy();
    expect(within(dialog()).getByLabelText(/Código/).getAttribute('aria-invalid')).toBe('true');
  });

  it('editar: preço anterior, reajuste e indisponível em dois pedidos com a versão nova', async () => {
    const sent = serve({
      write: (url, body) => {
        if (url === '/api/supplies/items/i2') {
          return { body: { item: { ...G, version: 4, priceCents: Number(body.priceCents) } } };
        }
        return { body: { item: { ...G, version: 5, priceCents: 280, active: false } } };
      },
    });
    render(<MaterialsPage view="items" go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Fralda geriátrica G' }));
    expect(within(dialog()).getByRole('heading', { name: 'Editar material' })).toBeTruthy();
    expect(within(dialog()).getByLabelText(/Código/)).toHaveProperty('value', 'FRD-G-01');
    expect(within(dialog()).getByLabelText(/Preço por unidade/)).toHaveProperty('value', '2,60');
    expect(await within(dialog()).findByText(/Preço anterior: R\$ 2,40 até 02\/12\/2026 \(Bruna Lima\)/)).toBeTruthy();
    type(/Preço por unidade/, '2,80');
    fireEvent.click(within(dialog()).getByLabelText(/Disponível para uso/));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Fralda geriátrica G: material salvo.')).toBeTruthy();
    expect(sent.map((call) => call.url)).toEqual(['/api/supplies/items/i2', '/api/supplies/items/i2/active']);
    expect(sent[0].body).toMatchObject({ version: 3, code: 'FRD-G-01', priceCents: 280 });
    expect(sent[1].body).toMatchObject({ version: 4, active: false });
  });

  it('editar sem mudar nada não envia', async () => {
    const sent = serve();
    render(<MaterialsPage view="items" go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Fralda geriátrica M' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Fralda geriátrica M: nada mudou.')).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it('material alterado por outra pessoa: avisa, recarrega a lista e oferece fechar', async () => {
    let lists = 0;
    mockFetch((url, init) => {
      if ((init?.method ?? 'GET') !== 'GET') return { status: 409, body: { error: 'item-changed', version: 2 } };
      if (url === '/api/supplies/items') {
        lists += 1;
        return { body: { items: ALL } };
      }
      return { body: { events: [] } };
    });
    render(<MaterialsPage view="items" go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Fralda geriátrica M' }));
    type(/Nome/, 'Fralda M');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog()).findByText(/alterado por outra pessoa/)).toBeTruthy();
    await waitFor(() => expect(lists).toBe(2));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Recarregar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('histórico e excluir ficam dentro da janela; material usado não se exclui', async () => {
    const sent = serve({ write: () => ({ status: 409, body: { error: 'item-in-use' } }) });
    render(<MaterialsPage view="items" go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Fralda geriátrica G' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Ver histórico' }));
    expect(within(dialog()).getByRole('heading', { name: 'Histórico · Fralda geriátrica G' })).toBeTruthy();
    expect(await within(dialog()).findByText('Alterado por Bruna Lima: Preço: R$ 2,40 → R$ 2,60')).toBeTruthy();
    expect(within(dialog()).getByText('Cadastrado por Ana Souza')).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Fechar' }));
    // Volta para a edição do mesmo material.
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Excluir material' }));
    expect(within(dialog()).getByRole('heading', { name: 'Excluir material?' })).toBeTruthy();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Excluir' }));
    expect(
      await within(dialog()).findByText('Este material já foi usado: não pode ser excluído, só ficar indisponível.'),
    ).toBeTruthy();
    expect(sent[0]).toMatchObject({ url: '/api/supplies/items/i2/delete', body: { version: 3 } });
  });

  it('lista vazia explica o que cadastrar', async () => {
    serve({ items: [] });
    render(<MaterialsPage view="items" go={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'Nenhum material cadastrado' })).toBeTruthy();
  });
});

describe('Materiais › Fechamento do mês', () => {
  const amount = (quantity: number, valueCents: number) => ({ quantity, valueCents });
  const row = (residentId: string, residentName: string, itemId: string, itemName: string, m: number, a: number, n: number, price: number) => ({
    residentId,
    residentName,
    itemId,
    itemName,
    category: 'Fraldas',
    unit: 'unidade',
    morning: amount(m, m * price),
    afternoon: amount(a, a * price),
    night: amount(n, n * price),
    total: amount(m + a + n, (m + a + n) * price),
  });
  const CLOSING = {
    month: '2026-12',
    days: 31,
    rows: [
      row('r1', 'Maria Aparecida Souza', 'i2', 'Fralda geriátrica G', 2, 1, 0, 260),
      row('r1', 'Maria Aparecida Souza', 'i4', 'Luva de procedimento', 0, 2, 0, 60),
      row('r2', 'João Batista Lima', 'i1', 'Fralda geriátrica M', 1, 0, 3, 240),
    ],
    totals: { morning: amount(3, 760), afternoon: amount(3, 380), night: amount(3, 720), total: amount(9, 1860) },
    byDay: [
      { date: '2026-12-12', quantity: 4, valueCents: 900 },
      { date: '2026-12-11', quantity: 5, valueCents: 960 },
    ],
    categories: ['Fraldas', 'Higiene'],
  };
  const DAY_USE = {
    id: 'u1',
    residentId: 'r1',
    residentName: 'Maria Aparecida Souza',
    itemId: 'i2',
    item: { name: 'Fralda geriátrica G', category: 'Fraldas', unit: 'unidade' },
    quantity: 1,
    usedAt: '2026-12-11T07:10',
    recordedAt: '2026-12-11T07:10',
    day: '2026-12-11',
    period: 'morning',
    by: { name: 'Ana Souza' },
    corrected: false,
    voided: false,
    canCorrect: true,
    unitPriceCents: 260,
    valueCents: 260,
  };

  function serveClosing() {
    return mockFetch((url) => {
      if (url.startsWith('/api/supplies/closing/day')) return { body: { date: '2026-12-11', uses: [DAY_USE] } };
      if (url.startsWith('/api/supplies/closing')) return { body: CLOSING };
      if (url === '/api/supplies/items') return { body: { items: ALL } };
      if (url.startsWith('/api/residents')) {
        return {
          body: {
            residents: [
              { id: 'r1', name: 'Maria Aparecida Souza', archived: false, photo: null },
              { id: 'r2', name: 'João Batista Lima', archived: false, photo: null },
            ],
            permissions: { canCreate: true },
            hidden: [],
          },
        };
      }
      return { status: 404, body: { error: 'not-found' } };
    });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('PC: números, tabela por período com o total da casa e o dia a dia', async () => {
    serveClosing();
    render(<MaterialsPage view="closing" go={vi.fn()} />);
    const table = await screen.findByRole('table');
    const kpis = document.querySelectorAll('.sp-kpis dd');
    expect([...kpis].map((node) => node.textContent)).toEqual(['9', 'R$ 18,60', '2', '3']);
    const rows = within(table).getAllByRole('row');
    expect(rows[1].textContent).toContain('Maria Aparecida Souza');
    expect(rows[1].textContent).toContain('2R$ 5,20');
    expect(rows[2].textContent).toContain('—'); // sem uso de manhã
    expect(rows.at(-1)?.textContent).toContain('Total da casa');
    expect(document.querySelector('.sp-rcards')).toBeNull(); // um DOM por largura
    expect(screen.getByRole('button', { name: /Hoje, 12\/12.*4 unidades · R\$ 9,00/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Fechamento do mês' }).getAttribute('aria-current')).toBe('page');
  });

  it('celular: cartões por residente no lugar da tabela', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    serveClosing();
    render(<MaterialsPage view="closing" go={vi.fn()} />);
    const cards = await screen.findByRole('list', { name: 'Fechamento por residente' });
    expect(screen.queryByRole('table')).toBeNull();
    expect(within(cards).getAllByRole('heading').map((h) => h.textContent)).toEqual([
      'Maria Aparecida Souza',
      'João Batista Lima',
    ]);
    expect(cards.textContent).toContain('Manhã 2Tarde 1Noite 0');
  });

  it('filtros vão na consulta e o dia abre com os mesmos filtros', async () => {
    const { calls } = serveClosing();
    render(<MaterialsPage view="closing" go={vi.fn()} />);
    await screen.findByRole('table');
    expect(calls.find((call) => call.url.startsWith('/api/supplies/closing'))?.url).toBe(
      '/api/supplies/closing?month=2026-12',
    );
    await screen.findByRole('option', { name: 'Fralda geriátrica G' });
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Higiene' } });
    fireEvent.change(screen.getByLabelText('Material'), { target: { value: 'i4' } });
    await waitFor(() =>
      expect(calls.at(-1)?.url).toBe('/api/supplies/closing?month=2026-12&category=Higiene&item=i4'),
    );
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: /^11\/12/ }));
    expect(within(dialog()).getByRole('heading', { name: 'Usos de 11/12' })).toBeTruthy();
    expect(
      await within(dialog()).findByText('Maria Aparecida Souza · Fralda geriátrica G · 1'),
    ).toBeTruthy();
    expect(within(dialog()).getByText('R$ 2,60')).toBeTruthy();
    expect(calls.at(-1)?.url).toBe('/api/supplies/closing/day?date=2026-12-11&category=Higiene&item=i4');
  });

  it('mês sem usos avisa e esconde a tabela', async () => {
    mockFetch((url) => {
      if (url.startsWith('/api/supplies/closing')) {
        return {
          body: {
            ...CLOSING,
            rows: [],
            byDay: [],
            categories: [],
            totals: { morning: amount(0, 0), afternoon: amount(0, 0), night: amount(0, 0), total: amount(0, 0) },
          },
        };
      }
      return {
        body: {
          items: [item('i9', 'Luva P')],
          residents: [],
          permissions: { canCreate: false },
          hidden: [],
        },
      };
    });
    render(<MaterialsPage view="closing" go={vi.fn()} />);
    // Sem filtro: a frase da spec (Edge Cases, "Mês sem usos").
    expect(await screen.findByText('Nenhum uso neste mês.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    // Com filtro: a frase diz que o filtro pode ser a causa.
    await screen.findByRole('option', { name: 'Luva P' });
    fireEvent.change(screen.getByLabelText('Material'), { target: { value: 'i9' } });
    expect(await screen.findByText('Nenhum uso em dezembro de 2026 com estes filtros.')).toBeTruthy();
  });
});
