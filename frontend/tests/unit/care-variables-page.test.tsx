import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmLeave } from '../../src/features/access/leaveGuard';
import { describeLog } from '../../src/features/access/logText';
import { TemplateEditorPage } from '../../src/features/care/TemplateEditorPage';
import type { CareField, Template } from '../../src/features/care/types';
import type { Variable } from '../../src/features/care/variables/types';
import { VariablesPage } from '../../src/features/care/variables/VariablesPage';
import { mockFetch, type Reply } from './access-helpers';

// 015: catálogo de variáveis, editor com variáveis e vínculo do campo livre.

const variable = (code: string, name: string, extra: Partial<Variable> = {}): Variable => ({
  code,
  name,
  type: 'decimal',
  unit: null,
  min: null,
  max: null,
  options: [],
  active: true,
  version: 1,
  builtIn: true,
  used: true,
  usedBy: 2,
  updatedAt: '2026-12-11T12:00:00Z',
  updatedBy: 'Sistema',
  ...extra,
});
const TEMPERATURE = variable('temperatura', 'Temperatura', { unit: '°C', min: 35, max: 36.9 });
const PESO = variable('peso', 'Peso', { unit: 'kg', used: false, usedBy: 0 });
const PELE = variable('pele', 'Pele', {
  type: 'single',
  options: [
    { label: 'Íntegra', active: true },
    { label: 'Com lesão', active: true },
    { label: 'Seca', active: true },
  ],
});
const VELHA = variable('velha', 'Antiga', { active: false });
const ALL = [TEMPERATURE, PESO, PELE, VELHA];

const field = (key: string, label: string, extra: Partial<CareField> = {}): CareField => ({
  key,
  label,
  type: 'decimal',
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
  ...extra,
});
const TEMPLATE: Template = {
  id: 't1',
  name: 'Pesagem',
  description: null,
  fields: [
    field('f-1', 'Temperatura', { unit: '°C', min: 35, max: 36.9, variable: 'temperatura' }),
    field('f-2', 'Peso do dia', { group: 'Medidas', required: true }),
  ],
  active: true,
  version: 3,
  builtIn: false,
  used: true,
  usedBy: 1,
  canDelete: false,
  updatedAt: '2026-12-11T12:00:00Z',
  updatedBy: 'Gestora',
};

type Write = (method: string, url: string, body: Record<string, unknown>) => Reply | undefined;

function serve({ manager = true, variables = ALL, write }: { manager?: boolean; variables?: Variable[]; write?: Write } = {}) {
  const sent: Array<{ method: string; url: string; body: Record<string, unknown> }> = [];
  mockFetch((url, init) => {
    const method = init?.method ?? 'GET';
    if (method !== 'GET') {
      const body = JSON.parse(String(init?.body));
      sent.push({ method, url, body });
      return write?.(method, url, body) ?? { status: 500, body: {} };
    }
    if (url === '/api/care/variables') {
      return { body: { variables, permissions: { canEdit: manager } } };
    }
    if (url.endsWith('/versions')) {
      const base = { actorName: 'Gestora', at: '2026-12-11T12:00:00Z', active: true, variable: TEMPERATURE };
      return {
        body: {
          versions: [
            { ...base, number: 2, summary: { changed: ['range'] } },
            { ...base, number: 1, actorName: 'Sistema', summary: { created: true } },
          ],
        },
      };
    }
    return { body: { template: TEMPLATE } };
  });
  return sent;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('catálogo de variáveis', () => {
  it('gestor: abas, busca sem acento, detalhe e ações; a faixa é exemplo a validar', async () => {
    serve();
    render(<VariablesPage go={vi.fn()} />);
    expect(await screen.findByRole('tab', { name: 'Ativas (3)' })).toBeTruthy();
    expect(screen.getByText(/As faixas iniciais são exemplos/)).toBeTruthy();
    type('Buscar variável', 'TEMPERATURA');
    expect(screen.getByText('1 variável')).toBeTruthy();
    expect(screen.getByText('Número decimal · °C · faixa 35 a 36,9')).toBeTruthy();
    expect(screen.getByText(/Usada em 2 cuidados · Versão 1 · Sistema/)).toBeTruthy();
    expect(button('Editar Temperatura')).toBeTruthy();
    type('Buscar variável', '');
    fireEvent.click(screen.getByRole('tab', { name: 'Desativadas (1)' }));
    expect(screen.getByText('Antiga')).toBeTruthy();
    expect(button('Reativar Antiga')).toBeTruthy();
  });

  it('enfermeiro só consulta', async () => {
    serve({ manager: false });
    render(<VariablesPage go={vi.fn()} />);
    expect(await screen.findByText(/Só o gestor cria e altera variáveis/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Criar variável|Editar|Desativar|Histórico/ })).toBeNull();
  });

  it('criar: erro leva o foco ao nome; nome repetido vem do servidor; o reenvio repete o id', async () => {
    let attempt = 0;
    const sent = serve({
      write: () => {
        attempt += 1;
        if (attempt === 1) return new Error('rede');
        if (attempt === 2) return { status: 409, body: { error: 'name-taken' } };
        return { status: 201, body: { variable: variable('altura', 'Altura', { unit: 'cm' }) } };
      },
    });
    render(<VariablesPage go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Criar variável' }));
    const dialog = screen.getByRole('dialog', { name: 'Criar variável' });
    const name = within(dialog).getByLabelText(/Nome da variável/);
    expect(document.activeElement).toBe(name);
    click('Salvar variável');
    expect(within(dialog).getByText('Informe o nome da variável.')).toBeTruthy();
    expect(document.activeElement).toBe(name);
    fireEvent.change(name, { target: { value: 'Altura' } });
    type(/^Unidade/, 'cm');
    type(/Máximo de referência/, '190,5');
    click('Salvar variável');
    expect(await within(dialog).findByText(/Sem conexão/)).toBeTruthy();
    click('Salvar variável');
    expect(await within(dialog).findByText(/Já existe uma variável com este nome/)).toBeTruthy();
    click('Salvar variável');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Altura: variável salva.')).toBeTruthy();
    expect(new Set(sent.map((item) => item.body.requestId)).size).toBe(1);
    expect(sent[0].body.variable).toEqual({
      name: 'Altura',
      type: 'decimal',
      unit: 'cm',
      min: null,
      max: 190.5,
      options: [],
    });
  });

  it('em uso: tipo e unidade presos, alternativa só se desativa, e a ordem muda', async () => {
    const sent = serve({ write: () => ({ body: { variable: PELE, changed: true } }) });
    render(<VariablesPage go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Pele' }));
    expect((screen.getByLabelText('Tipo de resposta') as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByText(/A mudança vale já em todos eles/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Remover/ })).toBeNull();
    click('Desativar Seca');
    type('Nova alternativa', 'SECA');
    click('Acrescentar');
    expect(screen.getByText(/Se estiver desativada, reative-a/)).toBeTruthy();
    type('Nova alternativa', 'Rosada');
    click('Salvar variável'); // texto esquecido não some calado
    expect(screen.getByText(/Toque em Acrescentar/)).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText('Nova alternativa'), { key: 'Enter' });
    expect(button('Remover Rosada')).toBeTruthy(); // ainda não salva: pode sair
    click('Subir Rosada');
    click('Salvar variável');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ method: 'PUT', url: '/api/care/variables/pele' });
    expect((sent[0].body.variable as Variable).options).toEqual([
      { label: 'Íntegra', active: true },
      { label: 'Com lesão', active: true },
      { label: 'Rosada', active: true },
      { label: 'Seca', active: false },
    ]);
  });

  it('desativar avisa que os cuidados continuam; conflito explica; histórico diz o que mudou', async () => {
    let conflict = true;
    const sent = serve({
      write: () =>
        conflict
          ? { status: 409, body: { error: 'variable-changed', version: 2 } }
          : { body: { variable: { ...TEMPERATURE, active: false, version: 2 } } },
    });
    render(<VariablesPage go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar Temperatura' }));
    expect(await screen.findByText(/Outra pessoa alterou esta variável/)).toBeTruthy();
    conflict = false;
    await waitFor(() => expect((button('Desativar Temperatura') as HTMLButtonElement).disabled).toBe(false));
    click('Desativar Temperatura');
    expect(await screen.findByText(/Os cuidados que já a usam continuam funcionando/)).toBeTruthy();
    expect(sent.at(-1)).toMatchObject({ url: '/api/care/variables/temperatura/deactivate', body: { version: 1 } });
    click('Histórico de Temperatura');
    const dialog = screen.getByRole('dialog', { name: 'Histórico' });
    expect(await within(dialog).findByText('Mudou: faixa de referência')).toBeTruthy();
    expect(within(dialog).getByText('Criada')).toBeTruthy();
  });
});

describe('editor do cuidado com variáveis', () => {
  const open = async (manager = true) => {
    render(<TemplateEditorPage mode="edit" id="t1" canEdit manager={manager} go={vi.fn()} />);
    await screen.findByText('Versão 3 · sem alterações');
  };

  it('campo de variável só mostra o herdado; grupo e obrigatoriedade continuam editáveis', async () => {
    const sent = serve({ write: () => ({ body: { template: { ...TEMPLATE, version: 4 }, changed: true } }) });
    await open(false);
    expect(screen.getByText(/vêm da variável “Temperatura”/).textContent).toMatch(/Só o gestor altera/);
    expect(screen.queryByLabelText(/Nome do campo/)).toBeNull();
    expect(screen.getByText('35 a 36,9')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Resposta obrigatória/));
    click('Salvar cuidado');
    await waitFor(() => expect(sent).toHaveLength(1));
    const fields = (sent[0].body.definition as Template).fields;
    expect(fields[0]).toMatchObject({ key: 'f-1', variable: 'temperatura', required: true });
    expect('variable' in fields[1]).toBe(false);
  });

  it('cuidado novo: já abre na busca; fechar mostra "Nenhum campo ainda"; a variável vira o 1º campo', async () => {
    const sent = serve({ write: () => ({ status: 201, body: { template: TEMPLATE } }) });
    render(<TemplateEditorPage mode="new" canEdit manager go={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Adicionar campo' })).toBeTruthy();
    click('Fechar');
    expect(screen.getByText(/Nenhum campo ainda/)).toBeTruthy();
    expect(screen.getByText('0 campos')).toBeTruthy();
    type(/Nome do cuidado/, 'Febre');
    click('Adicionar campo');
    const dialog = screen.getByRole('dialog', { name: 'Adicionar campo' });
    expect(document.activeElement).toBe(within(dialog).getByLabelText(/Buscar no catálogo/));
    fireEvent.click(await within(dialog).findByRole('button', { name: /^Temperatura/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('1 campo')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/Grupo/));
    // A mesma variável não entra duas vezes, e a desativada não aparece.
    click('Adicionar campo');
    const again = await screen.findByRole('button', { name: /^Temperatura.*Já está neste cuidado/ });
    expect((again as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Antiga/ })).toBeNull();
    click('Fechar');
    click('Salvar cuidado');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect((sent[0].body.definition as Template).fields).toMatchObject([{ variable: 'temperatura' }]);
  });

  it('trocar variável: só no campo ligado por vínculo, só para o gestor, sem a atual na lista', async () => {
    const MASSA = variable('massa', 'Massa corporal', { unit: 'kg' });
    const linked: Template = {
      ...TEMPLATE,
      fields: [
        TEMPLATE.fields[0],
        { ...TEMPLATE.fields[1], label: 'Massa corporal', unit: 'kg', variable: 'massa', linkedFrom: 'Peso do dia' },
      ],
    };
    const swapped: Template = {
      ...linked,
      fields: [linked.fields[0], { ...linked.fields[1], label: 'Peso', variable: 'peso' }],
    };
    const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
    mockFetch((url, init) => {
      if ((init?.method ?? 'GET') !== 'GET') {
        sent.push({ url, body: JSON.parse(String(init?.body)) });
        return { body: { template: swapped } };
      }
      if (url === '/api/care/variables') {
        return { body: { variables: [...ALL, MASSA], permissions: { canEdit: true } } };
      }
      return { body: { template: linked } };
    });
    await open();
    click(/^Massa corporal/);
    expect(screen.getByText('ligada a partir do campo livre “Peso do dia”')).toBeTruthy();
    click('Trocar variável');
    const dialog = await screen.findByRole('dialog', { name: 'Trocar a variável' });
    expect(within(dialog).getByText(/ligado hoje a/).textContent).toMatch(/Massa corporal/);
    const peso = await within(dialog).findByRole('radio', { name: /^Peso/ });
    expect(within(dialog).queryByRole('radio', { name: /Massa corporal/ })).toBeNull();
    expect(within(dialog).queryByRole('checkbox')).toBeNull(); // a unidade já foi confirmada
    fireEvent.click(peso);
    expect(within(dialog).getByText(/deixam de contar em “Massa corporal” e passam para “Peso”/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Trocar variável' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent).toMatchObject([
      { url: '/api/care/templates/t1/fields/f-2/link', body: { variable: 'peso', unitConfirmed: true } },
    ]);
    expect(screen.getByText(/Os registros anteriores foram junto/)).toBeTruthy();
    expect(screen.getByText('Versão 3 · sem alterações')).toBeTruthy();
    cleanup();
    mockFetch(() => ({ body: { template: linked } }));
    await open(false);
    click(/^Massa corporal/);
    expect(screen.getByText('ligada a partir do campo livre “Peso do dia”')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Trocar variável' })).toBeNull();
  });

  it('gestor cria a variável ali mesmo; Voltar preserva a busca', async () => {
    const made = variable('altura', 'Altura', { unit: 'cm', used: false });
    serve({ write: () => ({ status: 201, body: { variable: made } }) });
    await open();
    click('Adicionar campo');
    type(/Buscar no catálogo/, 'Altura');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar variável “Altura”' }));
    expect((screen.getByLabelText(/Nome da variável/) as HTMLInputElement).value).toBe('Altura');
    click('Voltar');
    expect((screen.getByLabelText(/Buscar no catálogo/) as HTMLInputElement).value).toBe('Altura');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar variável “Altura”' }));
    click('Criar e usar neste cuidado');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('3 campos')).toBeTruthy();
    expect(screen.getByText(/vêm da variável “Altura”/)).toBeTruthy();
  });

  it('enfermeiro usa campo livre, sem criar; o catálogo fora do ar não impede', async () => {
    mockFetch((url) =>
      url === '/api/care/variables'
        ? { status: 503, body: { error: 'care-unavailable' } }
        : { body: { template: TEMPLATE } },
    );
    await open(false);
    click('Adicionar campo');
    expect(await screen.findByText(/catálogo de variáveis não está disponível/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Criar variável/ })).toBeNull();
    click('Usar um campo livre');
    expect(document.activeElement).toBe(screen.getByLabelText(/Nome do campo/));
    expect(screen.getByText(/peça ao gestor para ligar o campo/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ligar a uma variável' })).toBeNull();
  });

  it('editar a variável atualiza o campo sem virar alteração do cuidado', async () => {
    serve({ write: () => ({ body: { variable: { ...TEMPERATURE, max: 38, version: 2 }, changed: true } }) });
    await open();
    click('Editar a variável');
    fireEvent.change(await screen.findByLabelText(/Máximo de referência/), { target: { value: '38' } });
    click('Salvar variável');
    expect(await screen.findByText(/A mudança já vale em todos os cuidados/)).toBeTruthy();
    expect(screen.getByText('35 a 38')).toBeTruthy();
    expect(screen.getByText('Versão 3 · sem alterações')).toBeTruthy();
    expect(confirmLeave()).toBe(true);
  });

  it('ligar: só as compatíveis, confirma a unidade e preserva o que é do formulário', async () => {
    const linked: Template = {
      ...TEMPLATE,
      fields: [TEMPLATE.fields[0], { ...TEMPLATE.fields[1], label: 'Peso', unit: 'kg', variable: 'peso' }],
    };
    let refuse = true;
    const sent = serve({
      write: () =>
        refuse
          ? { status: 409, body: { error: 'link-refused', reason: 'type' } }
          : { body: { template: linked } },
    });
    await open();
    click(/^Peso do dia/);
    click('Ligar a uma variável');
    const dialog = screen.getByRole('dialog', { name: 'Ligar a uma variável' });
    const choice = await within(dialog).findByRole('radio', { name: /Peso/ });
    expect(within(dialog).getAllByRole('radio')).toHaveLength(1);
    expect(within(dialog).getByText('Por que não vejo outras variáveis? (2)')).toBeTruthy();
    const confirm = within(dialog).getByRole('button', { name: 'Ligar campo' }) as HTMLButtonElement;
    fireEvent.click(choice);
    expect(confirm.disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /estão em kg/ }));
    fireEvent.click(confirm);
    expect(await within(dialog).findByText(/versão anterior do cuidado/)).toBeTruthy();
    refuse = false;
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent.at(-1)).toMatchObject({
      url: '/api/care/templates/t1/fields/f-2/link',
      body: { variable: 'peso', unitConfirmed: true },
    });
    expect(screen.getByText(/Campo ligado a “Peso”/)).toBeTruthy();
    expect((screen.getByLabelText(/Grupo/) as HTMLSelectElement).value).toBe('Medidas');
    expect(screen.getByText('Versão 3 · sem alterações')).toBeTruthy(); // não é alteração a salvar
  });

  it('variável desativada: o campo avisa e o cuidado continua salvando (T043)', async () => {
    const off = { ...TEMPERATURE, active: false };
    const sent = serve({
      variables: [off, PESO],
      write: () => ({ body: { template: { ...TEMPLATE, version: 4 }, changed: true } }),
    });
    await open();
    expect(await screen.findByText(/foi desativada: continua valendo neste cuidado/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Resposta obrigatória/));
    click('Salvar cuidado');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect((sent[0].body.definition as Template).fields[0]).toMatchObject({ variable: 'temperatura' });
  });

  it('cuidado sem campo de variável não pede a lista de variáveis', async () => {
    const { calls } = mockFetch(() => ({ body: { template: { ...TEMPLATE, fields: [TEMPLATE.fields[1]] } } }));
    await open();
    expect(calls.map((call) => call.url)).toEqual(['/api/care/templates/t1']);
    expect(screen.queryByText(/foi desativada/)).toBeNull();
  });

  it('Esc fecha só a janela da variável e devolve o foco a quem a abriu', async () => {
    serve();
    await open();
    const add = button('Adicionar campo');
    add.focus();
    fireEvent.click(add);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(add);
  });
});

describe('Logs', () => {
  it('frases das variáveis, com o nome da época', () => {
    const event = (kind: string, template: { id: string; name: string; version: number } | null = null) =>
      describeLog({
        id: 'c-1',
        at: '2026-12-11T12:00:00Z',
        kind: 'care',
        type: kind,
        actor: { name: 'Gestora', username: null },
        target: null,
        resident: null,
        detail: { variable: 'Peso' },
        changes: {},
        template,
      } as unknown as Parameters<typeof describeLog>[0]).title;
    expect(event('variable_created')).toBe('Criou a variável “Peso”');
    expect(event('variable_deactivated')).toBe('Desativou a variável “Peso”');
    expect(event('variable_linked', { id: 't1', name: 'Pesagem', version: 1 })).toBe(
      'Ligou um campo do cuidado “Pesagem” à variável “Peso”',
    );
  });
});
