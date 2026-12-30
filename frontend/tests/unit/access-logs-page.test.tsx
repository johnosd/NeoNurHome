import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LogsPage } from '../../src/features/access/LogsPage';
import { describeLog, formatWhen, who } from '../../src/features/access/logText';
import * as navigation from '../../src/features/access/navigation';
import type { LogEventView } from '../../src/features/access/types';
import { mockFetch, type Reply } from './access-helpers';

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function access(id: number, patch: Partial<LogEventView> = {}): LogEventView {
  return {
    id: `a-${id}`,
    at: '2026-12-08T12:12:00+00:00',
    kind: 'access',
    type: 'password_reset',
    actor: { name: 'Ana Souza', username: 'ana.souza' },
    target: { username: 'caio.r' },
    resident: null,
    detail: {},
    changes: {},
    ...patch,
  };
}

function change(id: number, patch: Partial<LogEventView> = {}): LogEventView {
  return {
    id: `r-${id}`,
    at: '2026-12-08T17:32:00+00:00',
    kind: 'residents',
    type: 'resident_updated',
    actor: { name: 'Bruna Lima', username: null },
    target: null,
    resident: { id: 'res-1', name: 'Maria José' },
    detail: {},
    changes: { room: { before: null, after: 'Quarto 3' } },
    ...patch,
  };
}

/** Responde às três consultas da tela; devolve os endereços pedidos aos logs. */
function server(logs: (url: URL) => Reply, residents: Reply | null = null) {
  const asked: URL[] = [];
  mockFetch((raw) => {
    const url = new URL(raw, 'http://x');
    if (url.pathname === '/api/access/accounts') {
      return { body: { accounts: [{ id: 'conta-1', name: 'Bruna Lima' }] } };
    }
    if (url.pathname === '/api/residents') {
      if (residents) return residents;
      const archived = url.searchParams.get('status') === 'archived';
      return {
        body: {
          residents: [archived ? { id: 'res-2', name: 'Ana Arquivada' } : { id: 'res-1', name: 'Maria José' }],
          permissions: { canCreate: true },
          hidden: [],
        },
      };
    }
    asked.push(url);
    return logs(url);
  });
  return asked;
}

const one = (...events: LogEventView[]) => () => ({ body: { events, next: null } });

describe('textos dos eventos', () => {
  it('quem fez e sobre qual conta, como no registro de acessos', () => {
    expect(who(access(1))).toBe('Ana Souza → caio.r');
    expect(who(access(2, { target: { username: 'ana.souza' } }))).toBe('Ana Souza');
    expect(who(access(3, { actor: { name: null, username: null } }))).toBe('— → caio.r');
    expect(who(change(1))).toBe('Bruna Lima');
    expect(formatWhen('2026-12-08T12:12:00+00:00')).toMatch(/^\d{2}\/\d{2} \d{2}:\d{2}$/);
  });

  it('acesso: rótulo e motivo; perfis com os nomes da tela', () => {
    expect(describeLog(access(1, { type: 'login_failed', detail: { reason: 'bad-password' } }))).toEqual({
      title: 'Entrada recusada',
      lines: ['senha incorreta'],
    });
    expect(
      describeLog(access(3, { type: 'login_success', detail: { reason: 'weak-password' } })).lines,
    ).toEqual(['senha fora da regra: troca exigida']);
    expect(
      describeLog(access(2, { type: 'role_changed', detail: { from: 'enfermeiro', to: 'gestor' } })).lines,
    ).toEqual(['Enfermeiro(a) → Gestor(a)']);
  });

  it('cadastro: campo com valor anterior e novo; vários campos com o nome em cada linha', () => {
    expect(describeLog(change(1))).toEqual({
      title: 'Alterou Acomodação',
      lines: ['(vazio) → “Quarto 3”'],
    });
    const both = describeLog(
      change(2, {
        changes: {
          room: { before: 'Quarto 1', after: 'Quarto 2' },
          birthDate: { before: null, after: '1940-05-02' },
        },
      }),
    );
    expect(both.title).toBe('Alterou Acomodação, Data de nascimento');
    expect(both.lines).toEqual([
      'Acomodação: “Quarto 1” → “Quarto 2”',
      'Data de nascimento: (vazio) → “02/05/1940”',
    ]);
    expect(describeLog(change(3, { changes: { cpf: 'hidden' } })).lines).toEqual(['***********']);
  });

  it('criação, arquivamento, anexos e mudança de visibilidade', () => {
    expect(describeLog(change(1, { type: 'resident_created', changes: {} })).title).toBe('Cadastrou residente');
    expect(describeLog(change(2, { type: 'resident_archived' })).title).toBe('Arquivou residente');
    expect(describeLog(change(3, { type: 'resident_reactivated' })).title).toBe('Reativou residente');
    expect(
      describeLog(change(4, { type: 'file_added', changes: { documents: { before: null, after: { name: 'rg.pdf' } } } })),
    ).toEqual({ title: 'Anexou em Documentos digitalizados', lines: ['rg.pdf'] });
    expect(
      describeLog(
        change(5, {
          type: 'visibility_changed',
          resident: null,
          changes: { 'cuidador.cpf': { before: false, after: true } },
        }),
      ).title,
    ).toBe('Perfis de acesso: Cuidador(a) passou a ver CPF');
  });
});

describe('Logs (009, US4)', () => {
  it('tabela com as duas origens; evento de residente abre o residente (FR-004d)', async () => {
    const asked = server(one(change(1), access(1)));
    const go = vi.fn();
    render(<LogsPage go={go} />);
    const table = await screen.findByRole('table');
    expect(asked[0].search).toBe('?limit=50');
    expect(within(table).getByText('Alterou Acomodação')).toBeTruthy();
    expect(within(table).getByText('Senha redefinida')).toBeTruthy();
    expect(within(table).getByText('Residente', { selector: '.logs-badge' })).toBeTruthy();
    expect(within(table).getByText('Acesso')).toBeTruthy();
    fireEvent.click(within(table).getByRole('link', { name: 'Maria José' }));
    expect(go).toHaveBeenCalledWith('/app/residentes/res-1');
    expect(screen.queryByRole('button', { name: /excluir|apagar|editar/i })).toBeNull();
  });

  it('?tipo=acessos já filtra a lista (endereço antigo)', async () => {
    window.history.replaceState(null, '', '/app/logs?tipo=acessos');
    const asked = server(one(access(1)));
    render(<LogsPage go={vi.fn()} />);
    await screen.findByText('Senha redefinida');
    expect(asked[0].searchParams.get('kind')).toBe('access');
    expect((screen.getByLabelText('Tipo') as HTMLSelectElement).value).toBe('access');
  });

  it('filtros combinados vão para a consulta; residentes incluem os arquivados', async () => {
    const asked = server(one(change(1)));
    render(<LogsPage go={vi.fn()} />);
    await screen.findByRole('option', { name: 'Ana Arquivada' });
    await screen.findByRole('option', { name: 'Bruna Lima' });
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'residents' } });
    fireEvent.change(screen.getByLabelText('Pessoa da equipe'), { target: { value: 'conta-1' } });
    fireEvent.change(screen.getByLabelText('Residente'), { target: { value: 'res-2' } });
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-12-07' } });
    expect(asked).toHaveLength(1); // só ao tocar em "Filtrar"
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(asked).toHaveLength(2));
    const params = asked[1].searchParams;
    expect(params.get('kind')).toBe('residents');
    expect(params.get('account')).toBe('conta-1');
    expect(params.get('resident')).toBe('res-2');
    expect(new Date(params.get('since') as string).getTime()).toBe(new Date('2026-12-01T00:00:00').getTime());
    expect(new Date(params.get('until') as string).getTime()).toBe(
      new Date('2026-12-07T23:59:59.999').getTime(),
    );
    expect(params.get('before')).toBeNull();
  });

  it('pagina por cursor, mantendo o filtro; Anterior volta sem recontar', async () => {
    const asked = server((url) =>
      url.searchParams.get('before') === 'c1'
        ? { body: { events: [access(1, { type: 'logout' })], next: null } }
        : { body: { events: [access(3), access(2, { type: 'login_success' })], next: 'c1' } },
    );
    render(<LogsPage go={vi.fn()} />);
    await screen.findByText('Entrada');
    expect(screen.getByText('Página 1 · 2 eventos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(await screen.findByText('Saída')).toBeTruthy();
    expect(asked[1].searchParams.get('before')).toBe('c1');
    expect(screen.getByText('Página 2 · 1 evento')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(await screen.findByText('Entrada')).toBeTruthy();
    expect(asked[2].searchParams.get('before')).toBeNull();
  });

  it('fim exato: a página seguinte vazia não avança e desliga a Próxima', async () => {
    server((url) =>
      url.searchParams.get('before') ? { body: { events: [], next: null } } : { body: { events: [access(1)], next: 'c1' } },
    );
    render(<LogsPage go={vi.fn()} />);
    await screen.findByText('Senha redefinida');
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Próxima' }) as HTMLButtonElement).disabled).toBe(true),
    );
    expect(screen.getByText('Página 1 · 1 evento')).toBeTruthy();
  });

  it('sem residentes: sem o filtro de residente, sem consultá-los e sem Perfis de acesso (FR-004f)', async () => {
    const asked = server(one(access(1)));
    render(<LogsPage go={vi.fn()} residentsOn={false} />);
    await screen.findByText('Senha redefinida');
    expect(screen.queryByLabelText('Residente')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Perfis de acesso' })).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it('vazio, 403 e 503 com mensagens; "Tentar novamente" recupera', async () => {
    server(one());
    render(<LogsPage go={vi.fn()} />);
    expect(await screen.findByText('Nenhum evento para esse filtro.')).toBeTruthy();
    cleanup();

    server(() => ({ status: 403, body: { error: 'forbidden' } }));
    render(<LogsPage go={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/não tem permissão/);
    cleanup();

    let fail = true;
    server(() => (fail ? { status: 503, body: { error: 'access-unavailable' } } : { body: { events: [access(1)], next: null } }));
    render(<LogsPage go={vi.fn()} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/indisponível/);
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Senha redefinida')).toBeTruthy();
  });

  it('sessão vencida leva à entrada', async () => {
    server(() => ({ status: 401, body: { error: 'unauthenticated' } }));
    render(<LogsPage go={vi.fn()} />);
    await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalled());
  });

  it('celular: cartões, atalhos de tipo na hora e "Filtros" que abre os campos', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const asked = server(one(change(1)));
    render(<LogsPage go={vi.fn()} />);
    expect(await screen.findByText('Alterou Acomodação')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('link', { name: 'Maria José' }).getAttribute('href')).toBe('/app/residentes/res-1');
    expect(screen.queryByLabelText('De')).toBeNull();
    const toggle = screen.getByRole('button', { name: /Filtros/ });
    expect(toggle.textContent).toContain('Período: todo');
    fireEvent.click(toggle);
    expect(screen.queryByLabelText('Tipo')).toBeNull(); // no celular o tipo é pelos atalhos
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(asked).toHaveLength(2));
    expect(screen.queryByLabelText('De')).toBeNull(); // fecha ao filtrar
    expect(toggle.textContent).toContain('Período: desde 01/12');

    fireEvent.click(screen.getByRole('button', { name: 'Acessos' }));
    await waitFor(() => expect(asked).toHaveLength(3));
    expect(asked[2].searchParams.get('kind')).toBe('access');
    expect(asked[2].searchParams.get('since')).not.toBeNull(); // o período continua valendo
    expect(screen.getByRole('button', { name: 'Acessos' }).getAttribute('aria-pressed')).toBe('true');
  });
});

// 010: o catálogo de cuidados como terceira origem dos Logs.
function care(id: number, type: string, patch: Partial<LogEventView> = {}): LogEventView {
  return {
    id: `c-${id}`,
    at: '2026-12-09T12:00:00+00:00',
    kind: 'care',
    type,
    actor: { name: 'Ana Souza', username: null },
    target: null,
    resident: null,
    detail: {},
    changes: {},
    template: { id: 'tpl-1', name: 'Curativo', version: 2 },
    ...patch,
  };
}

describe('Cuidados nos Logs (010)', () => {
  it('as cinco frases dos eventos, com o nome do cuidado na hora do evento', () => {
    expect(describeLog(care(1, 'template_created', { template: { id: 'a', name: 'Curativo', version: 1 } })).title).toBe(
      'Criou o cuidado “Curativo”',
    );
    expect(describeLog(care(2, 'template_updated')).title).toBe('Salvou a versão 2 do cuidado “Curativo”');
    expect(describeLog(care(3, 'template_deactivated')).title).toBe('Desativou o cuidado “Curativo”');
    expect(describeLog(care(4, 'template_activated')).title).toBe('Reativou o cuidado “Curativo”');
    expect(
      describeLog(care(5, 'template_deleted', { template: { id: 'a', name: 'Curativo', version: null } })).title,
    ).toBe('Excluiu o cuidado “Curativo”');
    expect(describeLog(care(6, 'template_created')).lines).toEqual([]);
  });

  it('o autor "Sistema" dos modelos prontos aparece como está', () => {
    expect(who(care(1, 'template_created', { actor: { name: 'Sistema', username: null } }))).toBe('Sistema');
  });

  it('com o módulo ligado: filtro e atalho "Cuidados", selo e a consulta com kind=care', async () => {
    const asked = server(one(care(1, 'template_created')));
    render(<LogsPage go={vi.fn()} careOn />);
    await screen.findByText('Criou o cuidado “Curativo”');
    expect(screen.getByText('Cuidado', { selector: '.logs-badge' })).toBeTruthy();
    const kinds = within(screen.getByLabelText('Tipo')).getAllByRole('option').map((o) => o.textContent);
    expect(kinds).toEqual(['Todos', 'Acessos', 'Residentes', 'Cuidados']);
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'care' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(asked.at(-1)?.searchParams.get('kind')).toBe('care'));
  });

  it('?tipo=cuidados abre filtrado só com o módulo ligado', async () => {
    window.history.replaceState(null, '', '/app/logs?tipo=cuidados');
    const on = server(one(care(1, 'template_created')));
    render(<LogsPage go={vi.fn()} careOn />);
    await screen.findByText('Criou o cuidado “Curativo”');
    expect(on[0].searchParams.get('kind')).toBe('care');
    cleanup();
    const off = server(one(access(1)));
    render(<LogsPage go={vi.fn()} />);
    await screen.findByText('Senha redefinida');
    expect(off[0].searchParams.get('kind')).toBeNull();
  });

  it('com o módulo desligado não há opção Cuidados', async () => {
    server(one(access(1)));
    render(<LogsPage go={vi.fn()} />);
    await screen.findByText('Senha redefinida');
    const kinds = within(screen.getByLabelText('Tipo')).getAllByRole('option').map((o) => o.textContent);
    expect(kinds).toEqual(['Todos', 'Acessos', 'Residentes']);
  });
});

describe('Materiais nos Logs (018)', () => {
  const supply = (id: number, type: string, patch: Partial<LogEventView> = {}): LogEventView => ({
    id: `s-${id}`,
    at: '2026-12-12T12:00:00+00:00',
    kind: 'supplies',
    type,
    actor: { name: 'Bruna Lima', username: null },
    target: null,
    resident: { id: 'r1', name: 'Maria Aparecida Souza' },
    detail: {},
    changes: {},
    template: null,
    task: null,
    supply: { itemId: 'i2', name: 'Fralda geriátrica G' },
    ...patch,
  });

  it('as oito frases, com o nome do material na hora do evento e o motivo da anulação', () => {
    const titles = [
      'supply_item_created',
      'supply_item_updated',
      'supply_item_deactivated',
      'supply_item_activated',
      'supply_item_deleted',
      'supply_used',
      'supply_use_corrected',
      'supply_use_voided',
    ].map((type, index) => describeLog(supply(index, type)).title);
    expect(titles).toEqual([
      'Cadastrou o material “Fralda geriátrica G”',
      'Alterou o material “Fralda geriátrica G”',
      'Deixou indisponível o material “Fralda geriátrica G”',
      'Deixou disponível o material “Fralda geriátrica G”',
      'Excluiu o material “Fralda geriátrica G”',
      'Registrou o uso de “Fralda geriátrica G”',
      'Corrigiu o uso de “Fralda geriátrica G”',
      'Anulou o uso de “Fralda geriátrica G”',
    ]);
    expect(describeLog(supply(9, 'supply_use_voided', { detail: { reason: 'duplicado' } })).lines).toEqual([
      'Motivo: duplicado',
    ]);
    expect(describeLog(supply(10, 'supply_used')).lines).toEqual([]);
  });

  it('com o módulo ligado: opção "Materiais", selo e a consulta com kind=supplies', async () => {
    const asked = server(one(supply(1, 'supply_used')));
    render(<LogsPage go={vi.fn()} careOn suppliesOn />);
    await screen.findByText('Registrou o uso de “Fralda geriátrica G”');
    expect(screen.getByText('Material', { selector: '.logs-badge' })).toBeTruthy();
    const kinds = within(screen.getByLabelText('Tipo')).getAllByRole('option').map((o) => o.textContent);
    expect(kinds).toEqual(['Todos', 'Acessos', 'Residentes', 'Cuidados', 'Materiais']);
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'supplies' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(asked.at(-1)?.searchParams.get('kind')).toBe('supplies'));
  });

  it('?tipo=materiais só filtra com o módulo ligado; desligado, sem a opção', async () => {
    window.history.replaceState(null, '', '/app/logs?tipo=materiais');
    const on = server(one(supply(1, 'supply_used')));
    render(<LogsPage go={vi.fn()} suppliesOn />);
    await screen.findByText('Registrou o uso de “Fralda geriátrica G”');
    expect(on[0].searchParams.get('kind')).toBe('supplies');
    cleanup();
    const off = server(one(access(1)));
    render(<LogsPage go={vi.fn()} careOn />);
    await screen.findByText('Senha redefinida');
    expect(off[0].searchParams.get('kind')).toBeNull();
    const kinds = within(screen.getByLabelText('Tipo')).getAllByRole('option').map((o) => o.textContent);
    expect(kinds).not.toContain('Materiais');
  });
});
