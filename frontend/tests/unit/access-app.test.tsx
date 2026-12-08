import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import { keepTemporaryPassword } from '../../src/features/access/handoff';
import * as navigation from '../../src/features/access/navigation';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import { ENFERMEIRA, GESTOR, mockFetch } from './access-helpers';

const TEMPORARIA = { ...ENFERMEIRA, mustChangePassword: true };

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function openApp(path: string) {
  window.history.replaceState(null, '', path);
  return render(<AccessApp site={approvedSiteFixture()} />);
}

it('mostra nome, perfil e Sair em toda tela interna, sem dado assistencial', async () => {
  mockFetch(() => ({ body: ENFERMEIRA }));
  openApp('/app');
  expect(await screen.findByRole('heading', { name: 'Visão geral' })).toBeTruthy();
  // 009: o início leva à lista de residentes, sem dado de residente (FR-013).
  expect(await screen.findByRole('link', { name: 'Localizar residente' })).toBeTruthy();
  // 009: nome e perfil no chip do topo; "Sair" sempre visível na barra lateral.
  const header = screen.getByRole('banner');
  expect(within(header).getByText('Ana Souza')).toBeTruthy();
  const side = screen.getByRole('complementary');
  expect(within(side).getByRole('button', { name: 'Sair' })).toBeTruthy();
  // Configurações é só do gestor.
  expect(within(side).queryByText('Configurações')).toBeNull();

  fireEvent.click(within(header).getByRole('button', { name: 'Conta de Ana Souza, Enfermeiro(a)' }));
  expect(within(header).getByRole('menuitem', { name: 'Sair' })).toBeTruthy();
  fireEvent.click(within(header).getByRole('menuitem', { name: 'Alterar senha' }));
  expect(await screen.findByRole('heading', { name: 'Alterar senha' })).toBeTruthy();
  expect(
    within(screen.getByRole('complementary')).getByRole('button', { name: 'Sair' }),
  ).toBeTruthy();
  expect(window.location.pathname).toBe('/app/senha');
});

it('senha temporária: só a troca e Sair; qualquer outra rota volta para ela', async () => {
  mockFetch(() => ({ body: TEMPORARIA }));
  openApp('/app');
  expect(await screen.findByRole('heading', { name: 'Defina sua senha' })).toBeTruthy();
  expect(window.location.pathname).toBe('/app/senha');
  const header = screen.getByRole('banner');
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(screen.queryAllByRole('link', { name: /Casa|página institucional/ })).toHaveLength(0);
  expect(within(header).getByRole('button', { name: 'Sair' })).toBeTruthy();
  expect(within(header).queryByRole('button', { name: /^Conta de/ })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Alterar senha' })).toBeNull();
});

it('Sair chama o servidor e recarrega a entrada, mesmo se a rede falhar', async () => {
  const { calls } = mockFetch((url) =>
    url.endsWith('/logout') ? new TypeError('offline') : { body: GESTOR },
  );
  openApp('/app');
  await screen.findByRole('heading', { name: 'Visão geral' });
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledWith('/entrar'));
  expect(calls.some((call) => call.url === '/api/access/logout')).toBe(true);
});

it('sessão vencida (401 em me) envia à entrada com o retorno', async () => {
  mockFetch(() => ({ status: 401, body: { error: 'unauthenticated' } }));
  openApp('/app/senha');
  await waitFor(() =>
    expect(navigation.replaceTo).toHaveBeenCalledWith('/entrar?retorno=%2Fapp%2Fsenha'),
  );
});

it('volta do cache do navegador (pageshow persistido) reconsulta a sessão e esconde o conteúdo', async () => {
  let valid = true;
  mockFetch(() =>
    valid ? { body: ENFERMEIRA } : { status: 401, body: { error: 'unauthenticated' } },
  );
  openApp('/app');
  await screen.findByRole('heading', { name: 'Visão geral' });
  valid = false;
  act(() => {
    const event = new Event('pageshow') as PageTransitionEvent;
    Object.defineProperty(event, 'persisted', { value: true });
    window.dispatchEvent(event);
  });
  expect(screen.queryByRole('heading', { name: 'Visão geral' })).toBeNull();
  await waitFor(() =>
    expect(navigation.replaceTo).toHaveBeenCalledWith('/entrar?retorno=%2Fapp'),
  );
});

it('sem banco: aviso de indisponibilidade e volta ao site', async () => {
  mockFetch(() => ({ status: 503, body: { error: 'access-unavailable' } }));
  openApp('/app');
  expect(await screen.findByText(/ainda não está disponível/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Voltar ao site' })).toBeTruthy();
});

it('falha de rede: oferece tentar de novo sem perder a página', async () => {
  let offline = true;
  mockFetch(() => (offline ? new TypeError('offline') : { body: ENFERMEIRA }));
  openApp('/app');
  expect(await screen.findByText('Não foi possível falar com o servidor.')).toBeTruthy();
  offline = false;
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByRole('heading', { name: 'Visão geral' })).toBeTruthy();
});

it('rota desconhecida dentro da área interna mostra página não encontrada com volta ao início', async () => {
  mockFetch(() => ({ body: ENFERMEIRA }));
  openApp('/app/nao-existe');
  expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Ir para o início' })).toBeTruthy();
});

it('não grava dado interno em localStorage nem sessionStorage', async () => {
  const local = vi.spyOn(Storage.prototype, 'setItem');
  mockFetch(() => ({ body: GESTOR }));
  openApp('/app');
  await screen.findByRole('heading', { name: 'Visão geral' });
  expect(local).not.toHaveBeenCalled();
});

it('gestor chega a Contas por Configurações; os outros perfis não', async () => {
  mockFetch((url) =>
    url === '/api/access/me' ? { body: GESTOR } : { body: { accounts: [] } },
  );
  openApp('/app');
  await screen.findByRole('heading', { name: 'Visão geral' });
  const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
  fireEvent.click(within(nav).getByRole('link', { name: 'Configurações' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Contas' })).toBeTruthy();
  expect(window.location.pathname).toBe('/app/equipe');
  expect(document.title).toMatch(/^Contas — /);
  const tabs = screen.getByRole('navigation', { name: 'Configurações' });
  expect(within(tabs).getByRole('link', { name: 'Contas' }).getAttribute('aria-current')).toBe('page');
  cleanup();
  vi.unstubAllGlobals();

  mockFetch(() => ({ body: ENFERMEIRA }));
  openApp('/app/equipe');
  expect(
    await screen.findByRole('heading', { name: 'Página não encontrada' }),
  ).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Configurações' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Contas' })).toBeNull();
});

it('o endereço antigo do registro de acessos leva a Logs filtrado por acessos (FR-004g)', async () => {
  mockFetch((url) =>
    url === '/api/access/me' ? { body: GESTOR } : { body: { accounts: [], events: [], next: null } },
  );
  openApp('/app/acessos');
  await waitFor(() => expect(window.location.pathname).toBe('/app/logs'));
  expect(window.location.search).toBe('?tipo=acessos');
});

it('com residentes desligados, Residentes e Perfis de acesso somem do menu e das abas', async () => {
  mockFetch((url) => {
    if (url === '/api/access/me') return { body: GESTOR };
    if (url.startsWith('/api/residents')) {
      return { status: 503, body: { error: 'residents-unavailable' } };
    }
    return { body: { accounts: [] } };
  });
  openApp('/app/equipe');
  const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
  await waitFor(() => expect(within(nav).queryByRole('link', { name: 'Residentes' })).toBeNull());
  expect(within(nav).queryByRole('link', { name: 'Perfis de acesso' })).toBeNull();
  const tabs = screen.getByRole('navigation', { name: 'Configurações' });
  expect(within(tabs).getByRole('link', { name: 'Logs' })).toBeTruthy();
  expect(within(tabs).queryByRole('link', { name: 'Perfis de acesso' })).toBeNull();
});

it('sem residentes, o endereço de Perfis de acesso leva a Contas (FR-005)', async () => {
  mockFetch((url) => {
    if (url === '/api/access/me') return { body: GESTOR };
    if (url.startsWith('/api/residents')) {
      return { status: 503, body: { error: 'residents-unavailable' } };
    }
    return { body: { accounts: [] } };
  });
  openApp('/app/equipe/visibilidade');
  expect(await screen.findByRole('heading', { level: 1, name: 'Contas' })).toBeTruthy();
  expect(window.location.pathname).toBe('/app/equipe');
  expect(screen.queryByRole('link', { name: 'Perfis de acesso' })).toBeNull();
});

it('troca obrigatória logo após a entrada já vem com a senha atual preenchida', async () => {
  keepTemporaryPassword('Temp-E2E-1');
  mockFetch(() => ({ body: TEMPORARIA }));
  openApp('/app/senha');
  const current = (await screen.findByLabelText('Senha atual')) as HTMLInputElement;
  expect(current.value).toBe('Temp-E2E-1');
});

it('sem senha entregue (ex.: página recarregada) a senha atual vem vazia', async () => {
  mockFetch(() => ({ body: TEMPORARIA }));
  openApp('/app/senha');
  const current = (await screen.findByLabelText('Senha atual')) as HTMLInputElement;
  expect(current.value).toBe('');
});

it('alterar a senha por vontade própria nunca vem preenchido', async () => {
  keepTemporaryPassword('Temp-E2E-1');
  mockFetch(() => ({ body: ENFERMEIRA }));
  openApp('/app/senha');
  const current = (await screen.findByLabelText('Senha atual')) as HTMLInputElement;
  expect(current.value).toBe('');
});
