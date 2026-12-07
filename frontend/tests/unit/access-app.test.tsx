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
  const home = await screen.findByRole('heading', { name: 'Olá, Ana' });
  expect(home).toBeTruthy();
  expect(screen.getByText('Perfil: Enfermeiro(a)')).toBeTruthy();
  // 006: o início leva aos residentes (no lugar do aviso "ainda não disponíveis").
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'Residentes' })).toBeTruthy();
  const header = screen.getByRole('banner');
  expect(within(header).getByText('Ana Souza')).toBeTruthy();
  expect(within(header).getByRole('button', { name: 'Sair' })).toBeTruthy();
  // Nenhum atalho de gestor para enfermeiro.
  expect(screen.queryByText('Só gestor')).toBeNull();

  fireEvent.click(screen.getByRole('link', { name: 'Alterar senha' }));
  expect(await screen.findByRole('heading', { name: 'Alterar senha' })).toBeTruthy();
  expect(
    within(screen.getByRole('banner')).getByRole('button', { name: 'Sair' }),
  ).toBeTruthy();
  expect(window.location.pathname).toBe('/app/senha');
});

it('senha temporária: só a troca e Sair; qualquer outra rota volta para ela', async () => {
  mockFetch(() => ({ body: TEMPORARIA }));
  openApp('/app');
  expect(await screen.findByRole('heading', { name: 'Defina sua senha' })).toBeTruthy();
  expect(window.location.pathname).toBe('/app/senha');
  const header = screen.getByRole('banner');
  expect(within(header).queryByRole('navigation')).toBeNull();
  expect(within(header).getByRole('button', { name: 'Sair' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Alterar senha' })).toBeNull();
});

it('Sair chama o servidor e recarrega a entrada, mesmo se a rede falhar', async () => {
  const { calls } = mockFetch((url) =>
    url.endsWith('/logout') ? new TypeError('offline') : { body: GESTOR },
  );
  openApp('/app');
  await screen.findByRole('heading', { name: 'Olá, Dr' });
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
  await screen.findByRole('heading', { name: 'Olá, Ana' });
  valid = false;
  act(() => {
    const event = new Event('pageshow') as PageTransitionEvent;
    Object.defineProperty(event, 'persisted', { value: true });
    window.dispatchEvent(event);
  });
  expect(screen.queryByRole('heading', { name: 'Olá, Ana' })).toBeNull();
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
  expect(await screen.findByRole('heading', { name: 'Olá, Ana' })).toBeTruthy();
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
  await screen.findByRole('heading', { name: 'Olá, Dr' });
  expect(local).not.toHaveBeenCalled();
});

it('perfil gestor vê o menu e os atalhos de gestão; os outros perfis não', async () => {
  mockFetch((url) =>
    url === '/api/access/me' ? { body: GESTOR } : { body: { accounts: [] } },
  );
  openApp('/app');
  await screen.findByRole('heading', { name: 'Olá, Dr' });
  const nav = within(screen.getByRole('banner')).getByRole('navigation', {
    name: 'Área da equipe',
  });
  expect(within(nav).getByRole('link', { name: 'Equipe' })).toBeTruthy();
  expect(screen.getByText('Só gestor')).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: 'Gestão da equipe' }));
  expect(await screen.findByRole('heading', { name: 'Gestão da equipe' })).toBeTruthy();
  expect(window.location.pathname).toBe('/app/equipe');
  expect(
    within(screen.getByRole('banner')).getByRole('button', { name: 'Sair' }),
  ).toBeTruthy();
  cleanup();
  vi.unstubAllGlobals();

  mockFetch(() => ({ body: ENFERMEIRA }));
  openApp('/app/equipe');
  expect(
    await screen.findByRole('heading', { name: 'Página não encontrada' }),
  ).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Equipe' })).toBeNull();
  expect(screen.queryByText('Só gestor')).toBeNull();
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
