import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import { dayHeading, monthLabel, previousDay, recentMonths } from '../../src/features/supplies/format';
import { byDay, ResidentSuppliesTab } from '../../src/features/supplies/ResidentSuppliesTab';
import type { Choice, TabView, UseView } from '../../src/features/supplies/types';
import { UseDialog } from '../../src/features/supplies/UseDialog';
import { mockFetch, type Reply } from './access-helpers';

// 018, US2: ação rápida "Registrar material" (print 03) e aba "Materiais" do perfil (prints 01 e 02).
// Relógio fixo: sábado 12/12/2026, 09:00 em São Paulo.

const RID = 'r1';
const choice = (id: string, name: string, price: number, extra: Partial<Choice> = {}): Choice => ({
  id,
  name,
  category: 'Fraldas',
  unit: 'unidade',
  priceCents: price,
  ...extra,
});
const CHOICES = [
  choice('i1', 'Fralda geriátrica M', 240),
  choice('i2', 'Fralda geriátrica G', 260),
  choice('i4', 'Luva de procedimento', 60, { category: 'Higiene', unit: 'par' }),
];
const noPrice = (list: Choice[]) => list.map(({ priceCents: _drop, ...rest }) => rest);

const use = (id: string, usedAt: string, extra: Partial<UseView> = {}): UseView => ({
  id,
  residentId: RID,
  itemId: 'i2',
  item: { name: 'Fralda geriátrica G', category: 'Fraldas', unit: 'unidade' },
  quantity: 1,
  usedAt,
  recordedAt: usedAt,
  day: usedAt.slice(0, 10),
  period: 'morning',
  by: { name: 'Ana Souza' },
  corrected: false,
  voided: false,
  canCorrect: true,
  ...extra,
});

function view(senior: boolean, extra: Partial<TabView> = {}): TabView {
  const money = <T extends object>(value: T, cents: Record<string, number>) =>
    senior ? { ...value, ...cents } : value;
  return {
    resident: { id: RID, name: 'Maria Aparecida Souza', archived: false },
    month: '2026-12',
    choices: senior ? CHOICES : noPrice(CHOICES),
    suggested: 'i2',
    totals: [
      money({ itemId: 'i2', name: 'Fralda geriátrica G', unit: 'unidade', quantity: 3 }, { valueCents: 780 }),
      money({ itemId: 'i4', name: 'Luva de procedimento', unit: 'par', quantity: 2 }, { valueCents: 120 }),
    ],
    uses: [
      money(use('u3', '2026-12-12T07:10'), { unitPriceCents: 260, valueCents: 260 }),
      money(
        use('u2', '2026-12-11T15:30', {
          itemId: 'i4',
          item: { name: 'Luva de procedimento', category: 'Higiene', unit: 'par' },
          quantity: 2,
          period: 'afternoon',
          by: { name: 'Carla Dias' },
          corrected: true,
        }),
        { unitPriceCents: 60, valueCents: 120 },
      ),
      money(use('u1', '2026-12-11T02:15', { period: 'night', by: { name: 'Marcos Lima' } }), {
        unitPriceCents: 260,
        valueCents: 520,
      }),
    ],
    permissions: { canRecord: true, canSeeValues: senior, canBackdate: senior },
    ...extra,
  };
}

type Write = (body: Record<string, unknown>) => Reply;

function serve(tab: TabView, write?: Write) {
  const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
  const { calls } = mockFetch((url, init) => {
    if ((init?.method ?? 'GET') === 'POST') {
      const body = JSON.parse(String(init?.body));
      sent.push({ url, body });
      return (
        write?.(body) ?? {
          status: 201,
          body: { use: use('n1', String(body.usedAt), { quantity: Number(body.quantity) }) },
        }
      );
    }
    if (url.startsWith(`/api/supplies/residents/${RID}`)) return { body: tab };
    return { status: 404, body: { error: 'not-found' } };
  });
  return { sent, calls };
}

const dialog = () => screen.getByRole('dialog');
const save = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('datas e meses da aba', () => {
  it('rótulos em português', () => {
    expect(monthLabel('2026-12')).toBe('Dezembro de 2026');
    expect(recentMonths('2026-02', 3)).toEqual(['2026-02', '2026-01', '2025-12']);
    expect(previousDay('2026-12-01')).toBe('2026-11-30');
    expect(dayHeading('2026-12-12', '2026-12-12')).toBe('Hoje, 12/12');
    expect(dayHeading('2026-12-11', '2026-12-12')).toBe('Ontem, 11/12');
    expect(dayHeading('2026-12-05', '2026-12-12')).toBe('05/12');
    expect(byDay(view(true).uses).map(([day, list]) => [day, list.length])).toEqual([
      ['2026-12-12', 1],
      ['2026-12-11', 2],
    ]);
  });
});

describe('Registrar material (ação rápida)', () => {
  it('cuidador: último material já escolhido, quantidade 1, hora agora, sem preço; Hoje ou Ontem', async () => {
    const { sent } = serve(view(false));
    const onClose = vi.fn();
    render(<UseDialog residentId={RID} residentName="Maria Aparecida Souza" onClose={onClose} />);
    const chosen = await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G' });
    expect(chosen).toHaveProperty('checked', true);
    expect(within(dialog()).getByText('Já escolhido: o material da última troca de Maria.')).toBeTruthy();
    expect(within(dialog()).queryByText(/R\$/)).toBeNull();
    expect(within(dialog()).getByRole('group', { name: 'Quantidade' }).querySelector('output')?.textContent).toBe('1');
    expect(within(dialog()).getByLabelText('Quando')).toHaveProperty('value', '09:00');
    const day = within(dialog()).getByLabelText('Dia') as HTMLSelectElement;
    expect([...day.options].map((option) => [option.value, option.text])).toEqual([
      ['2026-12-12', 'Hoje'],
      ['2026-12-11', 'Ontem'],
    ]);
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledWith('Uso registrado: Fralda geriátrica G · 1.'));
    expect(sent[0].url).toBe(`/api/supplies/residents/${RID}/uses`);
    expect(sent[0].body).toEqual({
      requestId: expect.any(String),
      itemId: 'i2',
      quantity: 1,
      usedAt: '2026-12-12T09:00',
    });
  });

  it('gestor e enfermeiro: preço nas escolhas e qualquer dia passado', async () => {
    serve(view(true));
    render(<UseDialog residentId={RID} residentName="Maria Aparecida Souza" onClose={vi.fn()} />);
    expect(await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G · R$ 2,60' })).toBeTruthy();
    const day = within(dialog()).getByLabelText('Dia');
    expect(day.getAttribute('type')).toBe('date');
    expect(day.getAttribute('max')).toBe('2026-12-12');
  });

  it('reenvio repete o id; mudar a quantidade é outro pedido', async () => {
    let attempt = 0;
    const { sent } = serve(view(false), (body) => {
      attempt += 1;
      if (attempt === 1) return new Error('rede');
      return { status: 201, body: { use: use('n1', String(body.usedAt), { quantity: Number(body.quantity) }) } };
    });
    const onClose = vi.fn();
    render(<UseDialog residentId={RID} residentName="Maria Aparecida Souza" onClose={onClose} />);
    await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G' });
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Luva de procedimento' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Mais um' }));
    save();
    expect(await within(dialog()).findByRole('alert')).toBeTruthy();
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledWith('Uso registrado: Fralda geriátrica G · 2.'));
    expect(sent).toHaveLength(2);
    expect(sent[1].body.requestId).toBe(sent[0].body.requestId);
    expect(sent[1].body).toMatchObject({ itemId: 'i4', quantity: 2 });
  });

  it('hora antiga demais aparece no campo "Quando"', async () => {
    serve(view(false), () => ({ status: 400, body: { error: 'invalid-field', field: 'usedAt', reason: 'too-old' } }));
    render(<UseDialog residentId={RID} residentName="Maria Aparecida Souza" onClose={vi.fn()} />);
    await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G' });
    save();
    expect(await within(dialog()).findByText('Informe um horário a partir de ontem.')).toBeTruthy();
    expect(within(dialog()).getByLabelText('Quando').getAttribute('aria-invalid')).toBe('true');
  });

  it('sem material sugerido nem escolhido, pede a escolha antes de enviar', async () => {
    const { sent } = serve(view(false, { suggested: null }));
    render(<UseDialog residentId={RID} residentName="Maria Aparecida Souza" onClose={vi.fn()} />);
    await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G' });
    expect(within(dialog()).queryByText(/Já escolhido/)).toBeNull();
    save();
    expect(within(dialog()).getByText('Escolha o material.')).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it('sem materiais cadastrados: explica e não deixa salvar', async () => {
    serve(view(false, { choices: [], suggested: null }));
    render(<UseDialog residentId={RID} residentName="Maria Aparecida Souza" onClose={vi.fn()} />);
    expect(await within(dialog()).findByText(/Nenhum material disponível/)).toBeTruthy();
    expect(within(dialog()).getByRole('button', { name: 'Salvar' })).toHaveProperty('disabled', true);
  });
});

describe('aba Materiais', () => {
  it('gestor e enfermeiro: totais e usos com valor, por dia', async () => {
    serve(view(true));
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    const totals = await screen.findAllByText(/unidades|pares/);
    expect(totals.map((node) => node.textContent)).toEqual(['3 unidades · R$ 7,80', '2 pares · R$ 1,20']);
    expect(screen.getByRole('heading', { name: 'Hoje, 12/12' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Ontem, 11/12' })).toBeTruthy();
    expect(screen.getByText('Tarde · por Carla Dias · corrigido')).toBeTruthy();
    expect(screen.getByText(/Valores pelo preço do dia/)).toBeTruthy();
    expect(screen.getAllByText('R$ 2,60')).toHaveLength(1);
  });

  it('cuidador: só quantidades', async () => {
    serve(view(false));
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    expect(await screen.findByText('3 unidades')).toBeTruthy();
    expect(screen.queryByText(/R\$/)).toBeNull();
    expect(screen.getByText('Você pode corrigir os seus registros até o fim do dia seguinte.')).toBeTruthy();
  });

  it('trocar o mês pede o mês escolhido', async () => {
    const { calls } = serve(view(true));
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    await screen.findByText('3 unidades · R$ 7,80');
    expect(calls.at(-1)?.url).toBe(`/api/supplies/residents/${RID}?month=2026-12`);
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '2026-11' } });
    await waitFor(() => expect(calls.at(-1)?.url).toBe(`/api/supplies/residents/${RID}?month=2026-11`));
  });
});

describe('perfil com os materiais ligados', () => {
  const RESIDENT = {
    id: RID,
    version: 1,
    archived: false,
    name: 'Maria Aparecida Souza',
    photo: null,
    data: { name: 'Maria Aparecida Souza' },
    hidden: [],
    files: {},
    qrUrl: '',
    createdAt: '2026-12-01T12:00:00Z',
    createdBy: { name: 'X' },
    updatedAt: '2026-12-01T12:00:00Z',
    updatedBy: { name: 'X' },
    permissions: { canEdit: false, canArchive: false, canViewHistory: false },
  };
  function serveProfile(archived = false, care: { canEdit: boolean; items: unknown[] } = { canEdit: false, items: [] }) {
    const sent: Array<Record<string, unknown>> = [];
    const { calls } = mockFetch((url, init) => {
      if ((init?.method ?? 'GET') === 'POST') {
        const body = JSON.parse(String(init?.body));
        sent.push(body);
        return { status: 201, body: { use: use('n1', String(body.usedAt)) } };
      }
      if (url === `/api/residents/${RID}`) return { body: { resident: { ...RESIDENT, archived } } };
      if (url === `/api/care/residents/${RID}/assignments`) {
        return { body: { assignments: care.items, permissions: { canEdit: care.canEdit } } };
      }
      if (url.startsWith(`/api/supplies/residents/${RID}`)) return { body: view(false) };
      return { status: 404, body: { error: 'not-found' } };
    });
    return { sent, calls };
  }

  it('sem os materiais nada muda: sem botão e sem a aba', async () => {
    serveProfile();
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn />);
    await screen.findByRole('heading', { level: 1, name: 'Maria Aparecida Souza' });
    expect(screen.queryByRole('button', { name: 'Registrar material' })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Materiais/ })).toBeNull();
  });

  it('só os materiais (sem Cuidados): abas Cadastro e Materiais; ?aba=materiais abre a aba', async () => {
    serveProfile();
    window.history.replaceState(null, '', `/app/residentes/${RID}?aba=materiais`);
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} suppliesOn />);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Cadastro', 'Materiais']);
    expect(screen.getByRole('tab', { name: 'Materiais' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('heading', { level: 2, name: 'Materiais' })).toBeTruthy();
  });

  it('a ação rápida grava, avisa e relê a aba aberta', async () => {
    const { sent, calls } = serveProfile();
    window.history.replaceState(null, '', `/app/residentes/${RID}?aba=materiais`);
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn suppliesOn />);
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent?.trim())).toEqual([
      'Cadastro',
      expect.stringMatching(/^Cuidados/),
      'Materiais',
    ]);
    await screen.findByText('3 unidades');
    const reads = () => calls.filter((call) => call.url.startsWith(`/api/supplies/residents/${RID}?`)).length;
    const before = reads();
    // 2026-12-22: no PC o botão fica no cabeçalho da aba (como "Cadastrar medicamento"), não no cartão.
    fireEvent.click(within(screen.getByRole('tabpanel')).getByRole('button', { name: 'Registrar material' }));
    await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G' });
    save();
    expect(await screen.findByText('Uso registrado: Fralda geriátrica G · 1.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent).toHaveLength(1);
    await waitFor(() => expect(reads()).toBe(before + 1));
  });

  describe('celular: uma bolinha "+" por tela (2026-12-22)', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: /max-width/.test(query),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });
    const CARE_ITEM = {
      id: 'a-1',
      residentId: RID,
      template: { id: 't-1', name: 'Sinais vitais', version: 1, latestVersion: 1, active: true },
      startsOn: '2026-12-01',
      endsOn: null,
      notes: '',
      pausedOn: null,
      resumeOn: null,
      ended: false,
      status: 'active',
      schedules: [{ kind: 'daily', times: ['07:00'], weekdays: [], monthDays: [], onDate: null }],
      summary: 'Todos os dias às 07:00',
      next: [],
      version: 1,
      updatedAt: '2026-12-01T12:00:00Z',
      updatedBy: 'X',
    };

    it('Cadastro: "Registrar material" sai do cartão e vira a bolinha', async () => {
      const { sent } = serveProfile();
      render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn suppliesOn />);
      await screen.findByRole('heading', { level: 1, name: 'Maria Aparecida Souza' });
      const fab = screen.getByRole('button', { name: 'Registrar material' });
      expect(fab.className).toBe('sp-fab');
      expect(screen.getAllByRole('button', { name: 'Registrar material' })).toHaveLength(1);
      fireEvent.click(fab);
      await within(dialog()).findByRole('radio', { name: 'Fralda geriátrica G' });
      save();
      expect(await screen.findByText('Uso registrado: Fralda geriátrica G · 1.')).toBeTruthy();
      expect(sent).toHaveLength(1);
    });

    it('Cuidados de quem associa: a bolinha é "Associar cuidado", sem a de material', async () => {
      serveProfile(false, { canEdit: true, items: [CARE_ITEM] });
      window.history.replaceState(null, '', `/app/residentes/${RID}?aba=cuidados`);
      render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn suppliesOn />);
      const add = await screen.findByRole('link', { name: 'Associar cuidado a Maria Aparecida Souza' });
      expect(add.className).toBe('care-fab');
      expect(screen.queryByRole('button', { name: 'Registrar material' })).toBeNull();
    });

    it('Cuidados de quem só lê: a bolinha é a de material', async () => {
      serveProfile(false, { canEdit: false, items: [CARE_ITEM] });
      window.history.replaceState(null, '', `/app/residentes/${RID}?aba=cuidados`);
      render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn suppliesOn />);
      expect(await screen.findByRole('button', { name: 'Registrar material' })).toBeTruthy();
      expect(screen.queryByRole('link', { name: /Associar cuidado/ })).toBeNull();
    });
  });

  it('residente arquivado não oferece a ação rápida (FR-012)', async () => {
    serveProfile(true);
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} suppliesOn />);
    await screen.findByRole('heading', { level: 1, name: 'Maria Aparecida Souza' });
    expect(screen.queryByRole('button', { name: 'Registrar material' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Materiais' })).toBeTruthy();
  });
});

describe('corrigir e anular um uso (print 05)', () => {
  function serveFix(write?: (url: string, body: Record<string, unknown>) => Reply) {
    const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
    let reads = 0;
    mockFetch((url, init) => {
      if ((init?.method ?? 'GET') === 'POST') {
        const body = JSON.parse(String(init?.body));
        sent.push({ url, body });
        return write?.(url, body) ?? { body: { use: use('n1', '2026-12-12T07:10') } };
      }
      reads += 1;
      return { body: view(true) };
    });
    return { sent, reads: () => reads };
  }

  it('o lápis só aparece com canCorrect', async () => {
    mockFetch(() => ({
      body: view(false, { uses: [use('u3', '2026-12-12T07:10'), use('u4', '2026-12-12T08:00', { canCorrect: false })] }),
    }));
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    await screen.findByText('Hoje, 12/12');
    expect(screen.getAllByRole('button', { name: /^Corrigir ou anular/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Corrigir ou anular o uso das 07:10 (Fralda geriátrica G)' })).toBeTruthy();
  });

  it('corrigir: vem preenchida, envia só o que mudou, avisa e relê a aba', async () => {
    const { sent, reads } = serveFix();
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    fireEvent.click(await screen.findByRole('button', { name: /uso das 15:30/ }));
    expect(within(dialog()).getByRole('heading', { name: 'Corrigir uso das 15:30' })).toBeTruthy();
    expect(within(dialog()).getByText(/Registrado por Carla Dias em 11\/12\/2026 15:30/)).toBeTruthy();
    expect(within(dialog()).getByRole('radio', { name: /Luva de procedimento/ })).toHaveProperty('checked', true);
    expect(within(dialog()).getByRole('group', { name: 'Quantidade' }).querySelector('output')?.textContent).toBe('2');
    expect(within(dialog()).queryByText(/Já escolhido/)).toBeNull();
    const before = reads();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Menos um' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar correção' }));
    expect(await screen.findByText('Correção salva. O registro anterior fica no histórico.')).toBeTruthy();
    expect(sent).toEqual([
      { url: '/api/supplies/uses/u2/correct', body: { requestId: expect.any(String), quantity: 1 } },
    ]);
    await waitFor(() => expect(reads()).toBe(before + 1));
  });

  it('sem mudança não envia', async () => {
    const { sent } = serveFix();
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    fireEvent.click(await screen.findByRole('button', { name: /uso das 07:10/ }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Salvar correção' }));
    expect(await screen.findByText('Nada mudou.')).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it('anular com motivo; prazo vencido avisa e relê', async () => {
    let attempt = 0;
    const { sent, reads } = serveFix(() => {
      attempt += 1;
      return attempt === 1
        ? { status: 409, body: { error: 'window-closed' } }
        : { body: { use: use('n2', '2026-12-12T07:10', { voided: true }) } };
    });
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    fireEvent.click(await screen.findByRole('button', { name: /uso das 07:10/ }));
    fireEvent.click(within(dialog()).getByText('Anular este uso'));
    fireEvent.change(within(dialog()).getByLabelText(/Motivo/), { target: { value: ' lançado em duplicidade ' } });
    const before = reads();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Anular uso' }));
    expect(await within(dialog()).findByText(/O prazo para corrigir este uso terminou/)).toBeTruthy();
    await waitFor(() => expect(reads()).toBe(before + 1));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Anular uso' }));
    expect(await screen.findByText('Uso anulado.')).toBeTruthy();
    expect(sent[0]).toEqual({
      url: '/api/supplies/uses/u3/void',
      body: { requestId: expect.any(String), reason: 'lançado em duplicidade' },
    });
    expect(sent[1].body.requestId).toBe(sent[0].body.requestId);
  });

  it('material do uso que ficou indisponível continua escolhido na correção', async () => {
    mockFetch(() => ({
      body: view(true, {
        uses: [
          use('u9', '2026-12-12T07:10', {
            itemId: 'i5',
            item: { name: 'Fralda geriátrica P', category: 'Fraldas', unit: 'unidade' },
          }),
        ],
      }),
    }));
    render(<ResidentSuppliesTab residentId={RID} residentName="Maria Aparecida Souza" />);
    fireEvent.click(await screen.findByRole('button', { name: /uso das 07:10/ }));
    expect(within(dialog()).getByRole('radio', { name: 'Fralda geriátrica P' })).toHaveProperty('checked', true);
  });
});
