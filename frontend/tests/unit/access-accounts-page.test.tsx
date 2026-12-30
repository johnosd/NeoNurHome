import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountsPage } from '../../src/features/access/AccountsPage';
import * as navigation from '../../src/features/access/navigation';
import type { AccountView } from '../../src/features/access/types';
import { GESTOR, mockFetch, type Reply } from './access-helpers';

const base = {
  mustChangePassword: false,
  lockedUntil: null,
  createdAt: '2026-12-07T12:00:00Z',
  lastLoginAt: null,
  locked: false,
  active: true,
};
const LIST: AccountView[] = [
  { ...base, id: 'id-gestor', username: 'dr.gestor', name: 'Dr Gestor', role: 'gestor' },
  { ...base, id: 'id-eva', username: 'eva.lima', name: 'Eva Lima', role: 'enfermeiro' },
  {
    ...base,
    id: 'id-bia',
    username: 'bia.s',
    name: 'Bia Souza',
    role: 'cuidador',
    locked: true,
    lockedUntil: '2026-12-07T17:32:00Z',
  },
  {
    ...base,
    id: 'id-caio',
    username: 'caio.d',
    name: 'Caio Dias',
    role: 'cuidador',
    active: false,
  },
];

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function server(overrides?: (url: string, init?: RequestInit) => Reply | undefined) {
  let accounts = LIST;
  const api = mockFetch((url, init) => {
    const custom = overrides?.(url, init);
    if (custom) return custom;
    if (url === '/api/access/accounts' && init?.method === 'GET') {
      return { body: { accounts } };
    }
    return { status: 204 };
  });
  return {
    ...api,
    setAccounts(next: AccountView[]) {
      accounts = next;
    },
    posts: () => api.calls.filter((call) => call.init?.method === 'POST'),
  };
}

async function openPage() {
  render(<AccountsPage session={GESTOR as never} />);
  await screen.findByText('Eva Lima');
}

function openMenu(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Ações de ${name}` }));
  return screen.getByRole('button', { name: `Ações de ${name}` }).closest('.account-menu') as HTMLElement;
}

it('carrega, mostra o estado de cada conta e o horário do bloqueio', async () => {
  server();
  render(<AccountsPage session={GESTOR as never} />);
  expect(screen.getByRole('status').textContent).toBe('Carregando contas…');
  await screen.findByText('Eva Lima');
  expect(screen.getAllByText('Ativa')).toHaveLength(2);
  expect(screen.getByText('Desativada')).toBeTruthy();
  expect(screen.getByText(/^Bloqueada até \d{2}:\d{2}$/)).toBeTruthy();
  expect(screen.getByText('eva.lima · Enfermeiro(a)')).toBeTruthy();
});

it('ações por estado da conta: bloqueada desbloqueia, desativada reativa, ativa desativa', async () => {
  server();
  await openPage();
  const names = (menu: HTMLElement) =>
    within(menu)
      .getAllByRole('button')
      .map((button) => button.textContent);

  expect(names(openMenu('Eva Lima'))).toEqual([
    'Ações ▾',
    'Redefinir senha',
    'Alterar perfil',
    'Desativar',
  ]);
  expect(names(openMenu('Bia Souza'))).toContain('Desbloquear');
  const caio = names(openMenu('Caio Dias'));
  expect(caio).toContain('Reativar');
  expect(caio).not.toContain('Desativar');
  expect(caio).not.toContain('Desbloquear');
});

it('o próprio gestor não altera o perfil e o último gestor ativo não pode ser desativado', async () => {
  server();
  await openPage();
  const own = openMenu('Dr Gestor');
  const labels = within(own).getAllByRole('button').map((button) => button.textContent);
  expect(labels).toContain('Redefinir senha');
  expect(labels).not.toContain('Alterar perfil');
  expect(labels).not.toContain('Desativar');
});

it('nova conta: valida a senha mínima, envia os campos e avisa o resultado', async () => {
  const api = server();
  await openPage();
  fireEvent.click(screen.getByRole('button', { name: '+ Nova conta' }));
  const panel = screen.getByRole('heading', { name: 'Nova conta' });
  await waitFor(() => expect(document.activeElement).toBe(panel));
  expect(screen.getByText(/Entregue a senha temporária à pessoa por conta própria/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Duda Reis' } });
  fireEvent.change(screen.getByLabelText('Usuário'), { target: { value: 'duda.reis' } });
  fireEvent.change(screen.getByLabelText('Perfil'), { target: { value: 'enfermeiro' } });
  fireEvent.change(screen.getByLabelText(/Senha temporária/), { target: { value: '1234567' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
  expect((await screen.findByRole('alert')).textContent).toBe(
    'A senha temporária precisa ter ao menos 8 caracteres.',
  );
  expect(api.posts()).toHaveLength(0);

  fireEvent.change(screen.getByLabelText(/Senha temporária/), { target: { value: 'temp-123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
  await waitFor(() => expect(api.posts()).toHaveLength(1));
  expect(api.posts()[0].url).toBe('/api/access/accounts');
  expect(JSON.parse(String(api.posts()[0].init?.body))).toEqual({
    username: 'duda.reis',
    name: 'Duda Reis',
    role: 'enfermeiro',
    temporaryPassword: 'temp-123',
  });
  expect(await screen.findByText(/Conta criada para Duda Reis/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Nova conta' })).toBeNull();
});

it.each([
  ['username-taken', 409, 'Já existe uma conta com esse usuário.'],
  ['invalid-username', 400, /Usuário inválido/],
  ['invalid-name', 400, 'Informe o nome completo (2 a 120 caracteres).'],
  ['password-username', 400, 'A senha temporária não pode ser igual ao usuário.'],
  ['password-sequence', 400, 'Evite sequências e repetições, como 12345678.'],
  ['password-common', 400, 'Essa senha é muito comum. Tente uma frase curta.'],
])('erro do servidor %s aparece no painel e o painel continua aberto', async (code, status, message) => {
  server((url, init) =>
    url === '/api/access/accounts' && init?.method === 'POST'
      ? { status, body: { error: code } }
      : undefined,
  );
  await openPage();
  fireEvent.click(screen.getByRole('button', { name: '+ Nova conta' }));
  fireEvent.change(screen.getByLabelText(/Senha temporária/), { target: { value: 'temp-123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
  const alert = await screen.findByRole('alert');
  if (typeof message === 'string') expect(alert.textContent).toBe(message);
  else expect(alert.textContent).toMatch(message);
  expect((screen.getByLabelText(/Senha temporária/) as HTMLInputElement).value).toBe('temp-123');
  await waitFor(() => expect(document.activeElement).toBe(alert));
  expect(screen.getByRole('heading', { name: 'Nova conta' })).toBeTruthy();
});

it('desativar pede confirmação e só então chama o servidor', async () => {
  const api = server();
  await openPage();
  fireEvent.click(within(openMenu('Eva Lima')).getByRole('button', { name: 'Desativar' }));
  expect(screen.getByText('Eva não poderá mais entrar. Confirmar?')).toBeTruthy();
  expect(api.posts()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByText('Eva não poderá mais entrar. Confirmar?')).toBeNull();
  expect(api.posts()).toHaveLength(0);

  fireEvent.click(within(openMenu('Eva Lima')).getByRole('button', { name: 'Desativar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(api.posts()).toHaveLength(1));
  expect(api.posts()[0].url).toBe('/api/access/accounts/id-eva/deactivate');
  expect(await screen.findByText('Eva Lima foi desativada.')).toBeTruthy();
});

it('reativar, desbloquear, redefinir senha e alterar perfil chamam as rotas certas', async () => {
  const api = server();
  await openPage();

  fireEvent.click(within(openMenu('Caio Dias')).getByRole('button', { name: 'Reativar' }));
  expect(screen.getByText(/Caio poderá entrar de novo e terá de trocar a senha/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(api.posts().at(-1)?.url).toBe('/api/access/accounts/id-caio/activate'));
  await screen.findByText(/Caio Dias foi reativada/);

  fireEvent.click(within(openMenu('Bia Souza')).getByRole('button', { name: 'Desbloquear' }));
  await waitFor(() => expect(api.posts().at(-1)?.url).toBe('/api/access/accounts/id-bia/unlock'));
  await screen.findByText('Bia Souza foi desbloqueada.');

  fireEvent.click(within(openMenu('Eva Lima')).getByRole('button', { name: 'Redefinir senha' }));
  fireEvent.change(screen.getByLabelText(/Senha temporária/), { target: { value: 'nova-temp-1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(api.posts().at(-1)?.url).toBe('/api/access/accounts/id-eva/password'));
  expect(JSON.parse(String(api.posts().at(-1)?.init?.body))).toEqual({ temporaryPassword: 'nova-temp-1' });

  fireEvent.click(within(openMenu('Eva Lima')).getByRole('button', { name: 'Alterar perfil' }));
  fireEvent.change(screen.getByLabelText('Perfil'), { target: { value: 'gestor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(api.posts().at(-1)?.url).toBe('/api/access/accounts/id-eva/role'));
  expect(JSON.parse(String(api.posts().at(-1)?.init?.body))).toEqual({ role: 'gestor' });
});

it('o servidor recusa o último gestor e a tela mostra o motivo sem fechar o painel', async () => {
  server((url) =>
    url.endsWith('/deactivate') ? { status: 409, body: { error: 'last-manager' } } : undefined,
  );
  await openPage();
  fireEvent.click(within(openMenu('Eva Lima')).getByRole('button', { name: 'Desativar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Esta é a única conta de gestor ativa. Crie ou promova outro gestor antes.',
  );
});

it('404 de conta que sumiu atualiza a lista e explica', async () => {
  const api = server((url) =>
    url.endsWith('/unlock') ? { status: 404, body: { error: 'not-found' } } : undefined,
  );
  await openPage();
  const before = api.calls.length;
  fireEvent.click(within(openMenu('Bia Souza')).getByRole('button', { name: 'Desbloquear' }));
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Conta não encontrada. A lista foi atualizada.',
  );
  expect(api.calls.length).toBeGreaterThan(before + 1);
});

it('estado de erro da lista oferece tentar de novo', async () => {
  let fail = true;
  server((url, init) =>
    url === '/api/access/accounts' && init?.method === 'GET' && fail
      ? { status: 503, body: { error: 'access-unavailable' } }
      : undefined,
  );
  render(<AccountsPage session={GESTOR as never} />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/indisponível/);
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Eva Lima')).toBeTruthy();
});

it('lista vazia mostra mensagem', async () => {
  const api = server();
  api.setAccounts([]);
  render(<AccountsPage session={GESTOR as never} />);
  expect(await screen.findByText('Nenhuma conta cadastrada.')).toBeTruthy();
});

it('sessão vencida durante a gestão leva à entrada', async () => {
  server(() => ({ status: 401, body: { error: 'unauthenticated' } }));
  render(<AccountsPage session={GESTOR as never} />);
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalled());
});

function many(count: number): AccountView[] {
  return Array.from({ length: count }, (_, index) => ({
    ...base,
    id: `id-${index}`,
    username: `pessoa.${String(index).padStart(2, '0')}`,
    name: `Pessoa ${String(index).padStart(2, '0')}`,
    role: index === 0 ? 'gestor' : 'cuidador',
    active: index % 5 !== 4,
    locked: index % 7 === 3,
    lockedUntil: index % 7 === 3 ? '2026-12-07T17:32:00Z' : null,
    mustChangePassword: index % 3 === 0,
  }));
}

it('pagina de 10 em 10 (10, 30 ou 50) com resumo e botões Anterior e Próxima', async () => {
  const api = server();
  api.setAccounts(many(25));
  render(<AccountsPage session={GESTOR as never} />);
  await screen.findByText('Pessoa 00');
  expect(screen.getAllByRole('listitem')).toHaveLength(10);
  expect(screen.getByText('Página 1 de 3 · 1 a 10 de 25')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
  expect(await screen.findByText('Pessoa 10')).toBeTruthy();
  expect(screen.queryByText('Pessoa 00')).toBeNull();
  expect(screen.getByText('Página 2 de 3 · 11 a 20 de 25')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
  await screen.findByText('Pessoa 24');
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  expect(screen.getByText('Página 3 de 3 · 21 a 25 de 25')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Próxima' }) as HTMLButtonElement).disabled).toBe(true);

  const size = screen.getByLabelText('Por página') as HTMLSelectElement;
  expect([...size.options].map((option) => option.value)).toEqual(['10', '30', '50']);
  fireEvent.change(size, { target: { value: '30' } });
  await screen.findByText('Página 1 de 1 · 1 a 25 de 25');
  expect(screen.getAllByRole('listitem')).toHaveLength(25);
});

it('filtra por estado e volta à primeira página; sem resultado avisa', async () => {
  const api = server();
  const list = many(25);
  api.setAccounts(list);
  render(<AccountsPage session={GESTOR as never} />);
  await screen.findByText('Pessoa 00');
  const state = screen.getByLabelText('Estado') as HTMLSelectElement;
  expect([...state.options].map((option) => option.textContent)).toEqual([
    'Todos os estados',
    'Ativas',
    'Bloqueadas',
    'Desativadas',
    'Troca de senha pendente',
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
  await screen.findByText('Pessoa 10');

  fireEvent.change(state, { target: { value: 'inactive' } });
  const inactive = list.filter((account) => !account.active).length;
  await screen.findByText(new RegExp(`Página 1 de 1 · 1 a ${inactive} de ${inactive}`));
  expect(screen.getAllByText('Desativada')).toHaveLength(inactive);

  fireEvent.change(state, { target: { value: 'locked' } });
  const locked = list.filter((account) => account.active && account.locked);
  await screen.findByText(new RegExp(`de ${locked.length}$`));
  expect(screen.getAllByText(/^Bloqueada até/)).toHaveLength(locked.length);

  fireEvent.change(state, { target: { value: 'pending' } });
  const pending = list.filter((account) => account.active && account.mustChangePassword);
  await screen.findByText(new RegExp(`de ${pending.length}$`));

  api.setAccounts(list.map((account) => ({ ...account, mustChangePassword: false })));
  fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: /^Ações de/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Redefinir senha' }));
  fireEvent.change(screen.getByLabelText(/Senha temporária/), { target: { value: 'nova-temp-1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  expect(await screen.findByText('Nenhuma conta com esse estado.')).toBeTruthy();
  expect(screen.queryByRole('navigation', { name: 'Paginação da equipe' })).toBeNull();
});
