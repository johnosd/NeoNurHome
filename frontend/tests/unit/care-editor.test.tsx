import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmLeave } from '../../src/features/access/leaveGuard';
import { takeFlash } from '../../src/features/care/flash';
import { TemplateEditorPage } from '../../src/features/care/TemplateEditorPage';
import type { CareField, Template } from '../../src/features/care/types';
import { mockFetch } from './access-helpers';

// 010, US2 e US3 (editor): rascunho em memória, largura, validação com foco, erros do servidor,
// `requestId` por intenção, conflito de versão, reordenar e duplicar.

const field = (label: string, type: CareField['type'], extra: Partial<CareField> = {}): CareField => ({
  key: `k-${label.normalize('NFKD').replace(/[^A-Za-z]/g, '')}`,
  label,
  type,
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
  ...extra,
});

const SOURCE: Template = {
  id: 't1',
  name: 'Sinais vitais',
  description: 'Exemplo',
  fields: [
    field('Temperatura', 'decimal', { unit: '°C', min: 35, max: 36.9, required: true }),
    field('Frequência', 'integer', { unit: 'bpm', min: 60, max: 100 }),
    field('Saturação', 'integer', { unit: '%', min: 91, max: 100 }),
  ],
  active: true,
  version: 1,
  builtIn: true,
  used: false,
  usedBy: 0,
  canDelete: true,
  updatedAt: '2026-12-09T12:00:00Z',
  updatedBy: 'Sistema',
};

/** Largura simulada, com aviso de mudança ao vivo (girar o aparelho). */
function viewport(initial: number) {
  let width = initial;
  const listeners = new Set<() => void>();
  const media = (query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    return {
      get matches() {
        return max ? width <= Number(max[1]) : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => listeners.delete(fn),
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    };
  };
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: media });
  return {
    resize(next: number) {
      width = next;
      act(() => {
        for (const fn of listeners) fn();
      });
    },
  };
}

type Calls = Array<{ url: string; init?: RequestInit }>;
const body = (calls: Calls, method: string) => {
  const call = calls.filter((item) => item.init?.method === method).at(-1);
  return call ? JSON.parse(String(call.init?.body)) : null;
};

function serve(
  write?: (url: string, init: RequestInit | undefined) => { status?: number; body?: unknown } | Error,
  source: Template = SOURCE,
) {
  return mockFetch((url, init) => {
    if ((init?.method ?? 'GET') === 'GET') return { body: { template: source } };
    return (
      write?.(url, init) ?? {
        status: 201,
        body: { template: { ...source, version: 2 }, changed: true },
      }
    );
  });
}

function open(props: Partial<Parameters<typeof TemplateEditorPage>[0]> = {}, free = true) {
  const go = vi.fn();
  render(<TemplateEditorPage mode="new" canEdit go={go} {...props} />);
  // 015 (ajuste de 2026-12-11): o cuidado novo abre na busca de variáveis. Aqui se segue pelo campo
  // livre, como a 010 começava; no celular a folha do campo abre e é concluída.
  const fresh = (props.mode ?? 'new') === 'new' && !props.fromId && props.canEdit !== false;
  if (free && fresh) {
    fireEvent.click(screen.getByRole('button', { name: 'Usar um campo livre' }));
    const sheet = screen.queryByRole('dialog', { name: 'Campo sem nome' });
    if (sheet) fireEvent.click(within(sheet).getByRole('button', { name: 'Concluir' }));
  }
  return go;
}

const input = (name: RegExp | string) => screen.getByLabelText(name) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole('button', { name: /Salvar cuidado|Salvando/ }));

async function fillBasics(name = 'Curativo', label = 'Local') {
  fireEvent.change(input(/Nome do cuidado/), { target: { value: name } });
  fireEvent.change(input(/Nome do campo/), { target: { value: label } });
}

beforeEach(() => {
  takeFlash();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, 'matchMedia');
});

describe('largura: uma só versão no DOM (D-011)', () => {
  it('PC largo (e sem matchMedia): campos à esquerda e prévia ao lado, sem alternador', () => {
    open();
    expect(screen.getByRole('complementary', { name: 'Prévia do formulário' })).toBeTruthy();
    expect(screen.queryByRole('tablist', { name: 'Editor' })).toBeNull();
    // A prévia acompanha a edição.
    fireEvent.change(input(/Nome do campo/), { target: { value: 'Local da lesão' } });
    const side = screen.getByRole('complementary');
    expect(within(side).getByRole('textbox', { name: 'Local da lesão' })).toBeTruthy();
  });

  it('estreito (768 px): alternador Campos | Prévia, uma tela por vez', () => {
    viewport(768);
    open();
    const tabs = screen.getByRole('tablist', { name: 'Editor' });
    expect(within(tabs).getByRole('tab', { name: 'Campos' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(within(tabs).getByRole('tab', { name: 'Prévia' }));
    expect(screen.getByRole('complementary', { name: 'Prévia do formulário' })).toBeTruthy();
    expect(screen.queryByLabelText(/Nome do cuidado/)).toBeNull();
    fireEvent.click(within(tabs).getByRole('tab', { name: 'Campos' }));
    expect(screen.getByLabelText(/Nome do cuidado/)).toBeTruthy();
  });

  it('celular (390 px): campo em tela própria; Concluir devolve o foco ao item', () => {
    viewport(390);
    open();
    expect(screen.queryByRole('dialog')).toBeNull();
    const summary = screen.getByRole('button', { name: /Campo sem nome/ });
    fireEvent.click(summary);
    const sheet = screen.getByRole('dialog', { name: 'Campo sem nome' });
    expect(within(sheet).getByText('Campo 1 de 1')).toBeTruthy();
    expect(document.activeElement).toBe(within(sheet).getByLabelText(/Nome do campo/));
    // Na folha, "Remover campo" fica no rodapé e não há sanfona aberta atrás.
    expect(within(sheet).getByRole('button', { name: 'Remover campo' })).toBeTruthy();
    fireEvent.change(within(sheet).getByLabelText(/Nome do campo/), { target: { value: 'Local' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Concluir' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Local/ }));
  });

  it('girar o aparelho com o campo aberto mantém o rascunho (celular → PC → celular)', () => {
    const screenSize = viewport(390);
    open();
    fireEvent.click(screen.getByRole('button', { name: /Campo sem nome/ }));
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(/Nome do campo/), {
      target: { value: 'Pressão' },
    });
    screenSize.resize(1440);
    // Sem a folha: o mesmo campo aparece aberto na sanfona, com o que foi digitado.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(input(/Nome do campo/).value).toBe('Pressão');
    expect(screen.getByRole('complementary', { name: 'Prévia do formulário' })).toBeTruthy();
    screenSize.resize(390);
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Pressão/ }));
    expect(input(/Nome do campo/).value).toBe('Pressão');
  });
});

describe('validação, foco e mensagens (FR-022)', () => {
  it('sem nome: mensagem junto ao nome, foco nele e nada enviado', () => {
    const { calls } = serve();
    open();
    save();
    expect(screen.getByText('Informe o nome do cuidado.')).toBeTruthy();
    expect(document.activeElement).toBe(input(/Nome do cuidado/));
    expect(input(/Nome do cuidado/).getAttribute('aria-invalid')).toBe('true');
    expect(calls.filter((call) => !call.url.endsWith('/variables'))).toHaveLength(0);
  });

  it('campo sem nome: abre o campo e foca o nome dele', () => {
    open();
    fireEvent.change(input(/Nome do cuidado/), { target: { value: 'Curativo' } });
    save();
    expect(screen.getByText('Informe o nome do campo.')).toBeTruthy();
    expect(document.activeElement).toBe(input(/Nome do campo/));
  });

  it('mínimo maior que o máximo aponta o mínimo; com alternativas faltando, a lista', () => {
    open();
    fireEvent.change(input(/Nome do cuidado/), { target: { value: 'X' } });
    fireEvent.change(input(/Nome do campo/), { target: { value: 'Peso' } });
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'integer' } });
    fireEvent.change(input(/Mínimo de referência/), { target: { value: '10' } });
    fireEvent.change(input(/Máximo de referência/), { target: { value: '5' } });
    save();
    expect(screen.getByText('O mínimo não pode ser maior que o máximo.')).toBeTruthy();
    expect(document.activeElement).toBe(input(/Mínimo de referência/));

    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'single' } });
    save();
    expect(screen.getByText('Informe de 2 a 30 alternativas.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Adicionar alternativa'));
  });

  it('troca de tipo avisa o que não será salvo, e voltar ao tipo restaura', () => {
    open();
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'decimal' } });
    fireEvent.change(input(/Mínimo de referência/), { target: { value: '35' } });
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'text' } });
    expect(screen.getByText(/a faixa deste campo não será salva/)).toBeTruthy();
    expect(screen.queryByLabelText(/Mínimo de referência/)).toBeNull();
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'integer' } });
    expect(input(/Mínimo de referência/).value).toBe('35');
  });

  it('o rascunho não perde a faixa de um campo ao fechar e abrir', () => {
    serve();
    open();
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'decimal' } });
    fireEvent.change(input(/Máximo de referência/), { target: { value: '36,9' } });
    const summary = screen.getByRole('button', { name: /Campo sem nome/ });
    fireEvent.click(summary); // fecha
    fireEvent.click(summary); // abre
    expect(input(/Máximo de referência/).value).toBe('36,9');
  });
});

describe('alternativas e grupo (FR-014, FR-017)', () => {
  it('adiciona com Enter, barra repetidas, reordena e remove por teclado', () => {
    open();
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'single' } });
    const add = screen.getByLabelText('Adicionar alternativa') as HTMLInputElement;
    const enter = (text: string) => {
      fireEvent.change(add, { target: { value: text } });
      fireEvent.keyDown(add, { key: 'Enter' });
    };
    enter('Limpo');
    enter('  limpo ');
    expect(screen.getByRole('alert').textContent).toBe('Esta alternativa já existe.');
    enter('Com   secreção');
    expect(screen.getByRole('button', { name: 'Remover Com secreção' })).toBeTruthy();
    expect(add.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Mover Limpo para a direita' }));
    const chips = () =>
      Array.from(document.querySelectorAll('.care-chip')).map((chip) => chip.textContent?.trim());
    expect(chips()[0]).toContain('Com secreção');
    expect(screen.getByRole('button', { name: 'Mover Com secreção para a esquerda' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Remover Limpo' }));
    expect(chips()).toHaveLength(1);
    expect(document.activeElement).toBe(add);
  });

  it('grupo: usa os já existentes, "Sem grupo" e "Novo grupo…" com texto livre', () => {
    open();
    fireEvent.change(input(/Nome do campo/), { target: { value: 'Sistólica' } });
    const group = screen.getByLabelText(/Grupo/) as HTMLSelectElement;
    expect(Array.from(group.options).map((o) => o.text)).toEqual(['Sem grupo', 'Novo grupo…']);
    fireEvent.change(group, { target: { value: '__new' } });
    const text = screen.getByLabelText('Nome do novo grupo') as HTMLInputElement;
    expect(document.activeElement).toBe(text);
    fireEvent.change(text, { target: { value: 'Pressão arterial' } });
    fireEvent.blur(text);
    expect((screen.getByLabelText(/Grupo/) as HTMLSelectElement).value).toBe('Pressão arterial');

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar campo' }));
    const second = screen.getByLabelText(/Grupo/) as HTMLSelectElement;
    expect(Array.from(second.options).map((o) => o.text)).toContain('Pressão arterial');
  });
});

describe('salvar: requestId, erros do servidor e rascunho (R-009, FR-023)', () => {
  it('cria com o conteúdo normalizado, um requestId UUID e volta para a lista', async () => {
    const { calls } = serve(() => ({
      status: 201,
      body: { template: { ...SOURCE, name: 'Curativo' } },
    }));
    const go = open();
    fireEvent.change(input(/Nome do cuidado/), { target: { value: '  Curativo  ' } });
    fireEvent.change(input(/Nome do campo/), { target: { value: 'Temperatura' } });
    fireEvent.change(input(/Tipo de resposta/), { target: { value: 'decimal' } });
    fireEvent.change(input(/Mínimo de referência/), { target: { value: '35,5' } });
    fireEvent.change(input(/Máximo de referência/), { target: { value: '36.9' } });
    save();
    await waitFor(() => expect(go).toHaveBeenCalledWith('/app/cuidados/catalogo'));
    const sent = body(calls, 'POST');
    expect(sent.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent.definition.name).toBe('Curativo');
    expect(sent.definition.fields[0]).toMatchObject({ label: 'Temperatura', type: 'decimal', min: 35.5, max: 36.9 });
    expect(sent.definition.fields[0].key).toMatch(/^f-[0-9a-f]{8}$/);
    expect(takeFlash()).toContain('cuidado criado');
  });

  it('duplo clique em Salvar envia uma vez só', async () => {
    const { calls } = serve();
    open();
    await fillBasics();
    save();
    save();
    await waitFor(() => expect(calls.filter((c) => c.init?.method === 'POST')).toHaveLength(1));
  });

  it('repetir o mesmo envio reaproveita o requestId; mudar o conteúdo gera outro', async () => {
    let attempts = 0;
    const { calls } = serve(() => {
      attempts += 1;
      return attempts < 3 ? new Error('offline') : { status: 201, body: { template: SOURCE } };
    });
    open();
    await fillBasics();
    save();
    expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão. Nada foi alterado.');
    // O que foi digitado continua na tela.
    expect(input(/Nome do cuidado/).value).toBe('Curativo');
    save();
    await waitFor(() => expect(calls.filter((c) => c.init?.method === 'POST')).toHaveLength(2));
    const [first, second] = calls.filter((c) => c.init?.method === 'POST').map((c) => JSON.parse(String(c.init?.body)));
    expect(second.requestId).toBe(first.requestId);

    fireEvent.change(input(/Nome do cuidado/), { target: { value: 'Curativo 2' } });
    save();
    await waitFor(() => expect(calls.filter((c) => c.init?.method === 'POST')).toHaveLength(3));
    const third = body(calls, 'POST');
    expect(third.requestId).not.toBe(first.requestId);
  });

  it('erro do servidor em fields.2.max: abre o campo, mostra a mensagem e foca o controle', async () => {
    serve(() => ({
      status: 400,
      body: { error: 'invalid-field', field: 'fields.2.max', reason: 'decimal-places' },
    }));
    open({ mode: 'edit', id: 't1' });
    await screen.findByDisplayValue('Sinais vitais');
    // Na sanfona só o primeiro campo está aberto.
    expect(screen.queryByDisplayValue('Saturação')).toBeNull();
    fireEvent.change(screen.getByLabelText('Descrição (opcional)'), { target: { value: 'Mudou' } });
    save();
    expect(await screen.findByText('Use no máximo 2 casas decimais.')).toBeTruthy();
    expect(screen.getByDisplayValue('Saturação')).toBeTruthy();
    const max = input(/Máximo de referência/);
    expect(max.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(max));
  });

  it('no celular o mesmo erro abre a folha do campo e foca o controle', async () => {
    viewport(390);
    serve(() => ({
      status: 400,
      body: { error: 'invalid-field', field: 'fields.1.min', reason: 'invalid' },
    }));
    open({ mode: 'edit', id: 't1' });
    await screen.findByDisplayValue('Sinais vitais');
    fireEvent.change(screen.getByLabelText('Descrição (opcional)'), { target: { value: 'Mudou' } });
    save();
    const sheet = await screen.findByRole('dialog', { name: 'Frequência' });
    expect(within(sheet).getByText('Digite um número válido.')).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(sheet).getByLabelText(/Mínimo de referência/)),
    );
  });

  it('nome repetido (409): mensagem no nome e foco nele', async () => {
    serve(() => ({ status: 409, body: { error: 'name-taken' } }));
    open();
    await fillBasics();
    save();
    expect(await screen.findByText('Já existe um cuidado com este nome. Use outro nome.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(input(/Nome do cuidado/)));
  });

  it('sessão vencida (401) ou perfil alterado (403): explica e mantém o rascunho (A2)', async () => {
    let status = 401;
    serve(() => ({ status, body: { error: status === 401 ? 'unauthenticated' : 'forbidden' } }));
    open();
    await fillBasics('Curativo', 'Local da lesão');
    save();
    expect((await screen.findByRole('alert')).textContent).toContain('Sua sessão terminou');
    expect(input(/Nome do cuidado/).value).toBe('Curativo');
    expect(input(/Nome do campo/).value).toBe('Local da lesão');

    status = 403;
    save();
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Seu perfil não pode alterar os cuidados'),
    );
    expect(input(/Nome do campo/).value).toBe('Local da lesão');
  });
});

describe('editar: versão, conflito e duplicar (US3)', () => {
  it('carrega o modelo e envia o PUT com a versão e um requestId', async () => {
    const { calls } = serve(() => ({
      status: 200,
      body: { template: { ...SOURCE, version: 2 }, changed: true },
    }));
    const go = open({ mode: 'edit', id: 't1' });
    await screen.findByDisplayValue('Sinais vitais');
    expect(screen.getByText('Versão 1 · sem alterações')).toBeTruthy();
    fireEvent.change(input(/Nome do cuidado/), { target: { value: 'Sinais vitais 2' } });
    expect(screen.getByText('Alterações não salvas')).toBeTruthy();
    save();
    await waitFor(() => expect(go).toHaveBeenCalledWith('/app/cuidados/catalogo'));
    const call = calls.find((c) => c.init?.method === 'PUT');
    expect(call?.url).toBe('/api/care/templates/t1');
    const sent = JSON.parse(String(call?.init?.body));
    expect(sent.version).toBe(1);
    expect(sent.definition.name).toBe('Sinais vitais 2');
    // As chaves dos campos existentes não mudam ao editar (FR-027).
    expect(sent.definition.fields.map((f: CareField) => f.key)).toEqual(['k-Temperatura', 'k-Frequencia', 'k-Saturacao']);
    expect(takeFlash()).toContain('versão 2 salva');
  });

  it('sem mudança real o servidor devolve changed:false e a tela avisa', async () => {
    serve(() => ({ status: 200, body: { template: SOURCE, changed: false } }));
    const go = open({ mode: 'edit', id: 't1' });
    await screen.findByDisplayValue('Sinais vitais');
    save();
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(takeFlash()).toContain('nada mudou');
  });

  it('conflito de versão: avisa, não sobrescreve e "Recarregar" traz a versão atual', async () => {
    let current = SOURCE;
    const { calls } = mockFetch((_url, init) => {
      if ((init?.method ?? 'GET') === 'GET') return { body: { template: current } };
      return { status: 409, body: { error: 'template-changed', version: 2 } };
    });
    open({ mode: 'edit', id: 't1' });
    await screen.findByDisplayValue('Sinais vitais');
    fireEvent.change(input(/Nome do cuidado/), { target: { value: 'Minha edição' } });
    save();
    expect((await screen.findByRole('alert')).textContent).toContain('recebeu uma versão mais recente');
    expect(input(/Nome do cuidado/).value).toBe('Minha edição'); // nada foi sobrescrito
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Recarregar' })),
    );

    current = { ...SOURCE, name: 'Versão do colega', version: 2 };
    fireEvent.click(screen.getByRole('button', { name: 'Recarregar' }));
    await screen.findByDisplayValue('Versão do colega');
    expect(screen.getByText('Versão 2 · sem alterações')).toBeTruthy();
    expect(calls.filter((c) => (c.init?.method ?? 'GET') === 'GET')).toHaveLength(2);
  });

  it('duplicar: nome "— cópia", chaves novas e já com alterações a salvar', async () => {
    const { calls } = serve();
    open({ mode: 'new', fromId: 't1' });
    expect(await screen.findByDisplayValue('Sinais vitais — cópia')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Duplicar cuidado' })).toBeTruthy();
    expect(screen.getByText('Alterações não salvas')).toBeTruthy();
    save();
    await waitFor(() => expect(body(calls, 'POST')).not.toBeNull());
    const sent = body(calls, 'POST').definition;
    expect(sent.fields).toHaveLength(3);
    for (const copy of sent.fields as CareField[]) {
      expect(copy.key).toMatch(/^f-[0-9a-f]{8}$/);
      expect(SOURCE.fields.map((f) => f.key)).not.toContain(copy.key);
    }
  });

  it('modelo que não existe mais: mensagem e voltar', async () => {
    mockFetch(() => ({ status: 404, body: { error: 'not-found' } }));
    open({ mode: 'edit', id: 'nada' });
    expect((await screen.findByRole('alert')).textContent).toBe('Este cuidado não existe mais.');
  });

  it('cuidador não edita: mensagem no lugar do editor', () => {
    open({ canEdit: false });
    expect(screen.getByRole('alert').textContent).toContain('não criar nem editar');
    expect(screen.queryByLabelText(/Nome do cuidado/)).toBeNull();
  });
});

describe('aviso ao sair (FR-024)', () => {
  it('sem alterações não pergunta; com alterações pergunta; depois de salvar não pergunta', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    serve();
    const go = open({}, false);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(confirmLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar campo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Usar um campo livre' }));
    await fillBasics();
    expect(confirmLeave()).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
    confirm.mockClear();
    save();
    await waitFor(() => expect(go).toHaveBeenCalled());
    // O `go` sai antes de o React rodar o efeito que desliga o aviso: esperar por ele.
    await waitFor(() => expect(confirmLeave()).toBe(true));
    confirm.mockClear();
    expect(confirmLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('reordenar (FR-018)', () => {
  const order = () =>
    Array.from(document.querySelectorAll('.care-fsum strong')).map((node) => node.textContent);

  async function editor() {
    serve();
    open({ mode: 'edit', id: 't1' });
    await screen.findByDisplayValue('Sinais vitais');
  }

  it('Subir e Descer movem, anunciam e mantêm o foco no campo movido', async () => {
    await editor();
    expect(screen.getByRole('button', { name: 'Subir Temperatura' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Descer Temperatura' }));
    expect(order()).toEqual(['Frequência', 'Temperatura', 'Saturação']);
    expect(document.querySelector('[aria-live="polite"]:not(:empty)')?.textContent).toBe(
      'Campo Temperatura movido para a posição 2.',
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Temperatura/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir Saturação' }));
    expect(order()).toEqual(['Frequência', 'Saturação', 'Temperatura']);
  });

  it('setas na alça movem o campo', async () => {
    await editor();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Arrastar Frequência para reordenar' }), {
      key: 'ArrowUp',
    });
    expect(order()).toEqual(['Frequência', 'Temperatura', 'Saturação']);
  });

  it('arrastar a alça com ponteiro leva o campo para onde foi solto', async () => {
    await editor();
    const items = Array.from(document.querySelectorAll<HTMLElement>('.care-fi'));
    items.forEach((node, i) => {
      node.getBoundingClientRect = () =>
        ({ top: i * 100, height: 100, bottom: i * 100 + 100 }) as DOMRect;
    });
    const grip = screen.getByRole('button', { name: 'Arrastar Temperatura para reordenar' });
    act(() => {
      fireEvent.pointerDown(grip, { pointerId: 1, clientY: 20 });
    });
    expect(items[0].getAttribute('data-drag')).toBe('true');
    act(() => {
      fireEvent.pointerUp(grip, { pointerId: 1, clientY: 260 });
    });
    expect(order()).toEqual(['Frequência', 'Saturação', 'Temperatura']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Temperatura/ }));
  });
});
