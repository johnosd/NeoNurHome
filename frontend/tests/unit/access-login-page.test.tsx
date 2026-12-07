import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { takeTemporaryPassword } from '../../src/features/access/handoff';
import * as navigation from '../../src/features/access/navigation';
import { LoginPage } from '../../src/features/access/LoginPage';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import {
  ENFERMEIRA,
  type Handler,
  mockFetch,
  type PartialHandler,
} from './access-helpers';

const GENERIC =
  'Não foi possível entrar. Confira usuário e senha ou procure o gestor.';

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
  vi.spyOn(Storage.prototype, 'setItem');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function anonymous(extra?: PartialHandler): Handler {
  return async (url, init) => {
    const reply = await extra?.(url, init);
    if (reply) return reply;
    if (url.endsWith('/me')) return { status: 401, body: { error: 'unauthenticated' } };
    return { status: 500 };
  };
}

async function openForm() {
  render(<LoginPage site={approvedSiteFixture()} />);
  const user = await screen.findByLabelText('Usuário');
  return { user, pass: screen.getByLabelText('Senha') as HTMLInputElement };
}

function fill(user: HTMLElement, pass: HTMLElement) {
  fireEvent.change(user, { target: { value: 'ana.souza' } });
  fireEvent.change(pass, { target: { value: 'senha-certa' } });
}

it('mostra usuário e senha com autocomplete correto, sem escolha de perfil', async () => {
  const { user, pass } = await openForm();
  expect(user.getAttribute('autocomplete')).toBe('username');
  expect(pass.getAttribute('autocomplete')).toBe('current-password');
  expect(pass.type).toBe('password');
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Acesso da equipe' })).toBeTruthy();
  expect(screen.queryByText(/Esqueceu a senha/)).toBeNull();
  expect(
    screen
      .getByRole('link', { name: /Voltar à página institucional/ })
      .getAttribute('href'),
  ).toBe('/');
  expect(screen.queryByRole('link', { name: 'Voltar ao site' })).toBeNull();
});

it('a ajuda abre e fecha ao clicar de novo, sem diálogo', async () => {
  await openForm();
  const help = screen.getByRole('button', { name: 'Preciso de ajuda com o acesso' });
  expect(help.getAttribute('aria-expanded')).toBe('false');
  expect(help.getAttribute('aria-controls')).toBeNull();
  fireEvent.click(help);
  expect(help.getAttribute('aria-expanded')).toBe('true');
  const note = screen.getByText(/procure o gestor da casa/i);
  expect(note.id).toBe('login-help');
  expect(help.getAttribute('aria-controls')).toBe('login-help');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(help);
  expect(help.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText(/procure o gestor da casa/i)).toBeNull();
});

it('o título recebe o foco ao abrir o formulário e o painel de marca é só decorativo', async () => {
  await openForm();
  const title = screen.getByRole('heading', { level: 1, name: 'Acesso da equipe' });
  await waitFor(() => expect(document.activeElement).toBe(title));
  const story = screen.getByRole('complementary');
  expect(story.querySelector('img')?.getAttribute('alt')).toBe('');
  expect(
    within(story).getByRole('heading', { level: 2, name: 'Por perto, em cada cuidado.' }),
  ).toBeTruthy();
});

it('alterna mostrar e ocultar a senha de forma acessível', async () => {
  const { pass } = await openForm();
  const toggle = screen.getByRole('button', { name: 'Mostrar senha' });
  expect(toggle.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(toggle);
  expect(pass.type).toBe('text');
  expect(
    screen.getByRole('button', { name: 'Ocultar senha' }).getAttribute('aria-pressed'),
  ).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar senha' }));
  expect(pass.type).toBe('password');
});

it('enviando: botão desabilitado e texto "Entrando…"', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  mockFetch(
    anonymous(async (url) => {
      if (url.endsWith('/login')) {
        await gate;
        return { status: 401, body: { error: 'invalid-credentials' } };
      }
    }),
  );
  const { user, pass } = await openForm();
  fill(user, pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  const sending = await screen.findByRole('button', { name: 'Entrando…' });
  expect((sending as HTMLButtonElement).disabled).toBe(true);
  release();
  await screen.findByRole('alert');
});

it('qualquer falha mostra a mesma frase, limpa a senha e põe o foco no alerta', async () => {
  for (const body of [
    { error: 'invalid-credentials' },
    { error: 'algo-diferente' },
  ]) {
    mockFetch(
      anonymous((url) =>
        url.endsWith('/login') ? { status: 401, body } : undefined,
      ),
    );
    const { user, pass } = await openForm();
    fill(user, pass);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(GENERIC);
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(pass.value).toBe('');
    cleanup();
  }
});

it('sucesso vai ao destino seguro e nunca grava nada no navegador', async () => {
  window.history.replaceState(null, '', '/entrar?retorno=%2Fapp%2Fequipe');
  mockFetch((url, init) => {
    if (url.endsWith('/login')) return { body: ENFERMEIRA };
    if (url.endsWith('/me')) {
      return init?.method === 'GET' && loggedIn
        ? { body: ENFERMEIRA }
        : { status: 401, body: { error: 'unauthenticated' } };
    }
    return { status: 500 };
  });
  let loggedIn = false;
  const { user, pass } = await openForm();
  loggedIn = true;
  fill(user, pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() =>
    expect(navigation.replaceTo).toHaveBeenCalledWith('/app/equipe'),
  );
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
});

it('retorno hostil é ignorado e senha temporária leva à troca', async () => {
  window.history.replaceState(null, '', '/entrar?retorno=https%3A%2F%2Fevil.test');
  let loggedIn = false;
  mockFetch((url) => {
    if (url.endsWith('/login')) return { body: ENFERMEIRA };
    if (url.endsWith('/me'))
      return loggedIn ? { body: ENFERMEIRA } : { status: 401, body: {} };
    return { status: 500 };
  });
  const { user, pass } = await openForm();
  loggedIn = true;
  fill(user, pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledWith('/app'));
  cleanup();
  vi.mocked(navigation.replaceTo).mockClear();

  mockFetch((url) => {
    if (url.endsWith('/login'))
      return { body: { ...ENFERMEIRA, mustChangePassword: true } };
    if (url.endsWith('/me'))
      return loggedIn
        ? { body: { ...ENFERMEIRA, mustChangePassword: true } }
        : { status: 401, body: {} };
    return { status: 500 };
  });
  loggedIn = false;
  const second = await openForm();
  loggedIn = true;
  fill(second.user, second.pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() =>
    expect(navigation.replaceTo).toHaveBeenCalledWith('/app/senha'),
  );
});

it('sem banco: estado indisponível no lugar do formulário, com volta ao site', async () => {
  mockFetch(() => ({ status: 503, body: { error: 'access-unavailable' } }));
  render(<LoginPage site={approvedSiteFixture()} />);
  expect(
    await screen.findByText(
      'O acesso da equipe ainda não está disponível. Tente mais tarde.',
    ),
  ).toBeTruthy();
  expect(screen.queryByLabelText('Senha')).toBeNull();
  expect(
    screen.getByRole('link', { name: 'Voltar ao site' }).getAttribute('href'),
  ).toBe('/');
});

it('login que volta 503 também troca o formulário pelo estado indisponível', async () => {
  mockFetch(
    anonymous((url) =>
      url.endsWith('/login')
        ? { status: 503, body: { error: 'access-unavailable' } }
        : undefined,
    ),
  );
  const { user, pass } = await openForm();
  fill(user, pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByText(/ainda não está disponível/)).toBeTruthy();
});

it('cookies bloqueados: login 200, mas a sessão não vale; mensagem própria e nenhum redirecionamento', async () => {
  mockFetch(
    anonymous((url) =>
      url.endsWith('/login') ? { body: ENFERMEIRA } : undefined,
    ),
  );
  const { user, pass } = await openForm();
  fill(user, pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/cookies/);
  expect(navigation.replaceTo).not.toHaveBeenCalled();
});

it('falha de rede: mensagem própria, formulário e senha preservados', async () => {
  mockFetch(
    anonymous((url) =>
      url.endsWith('/login') ? new TypeError('Failed to fetch') : undefined,
    ),
  );
  const { user, pass } = await openForm();
  fill(user, pass);
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/Não foi possível falar com o servidor/);
  expect(pass.value).toBe('senha-certa');
  expect(navigation.replaceTo).not.toHaveBeenCalled();
});

it('quem já tem sessão vai direto ao destino', async () => {
  mockFetch(() => ({ body: ENFERMEIRA }));
  render(<LoginPage site={approvedSiteFixture()} />);
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledWith('/app'));
});

it('senha temporária: segue para a troca sem recarregar e entrega a senha digitada só em memória', async () => {
  const onMustChange = vi.fn();
  let loggedIn = false;
  mockFetch((url) => {
    const temporary = { ...ENFERMEIRA, mustChangePassword: true };
    if (url.endsWith('/login')) return { body: temporary };
    if (url.endsWith('/me'))
      return loggedIn ? { body: temporary } : { status: 401, body: {} };
    return { status: 500 };
  });
  render(<LoginPage site={approvedSiteFixture()} onMustChangePassword={onMustChange} />);
  const user = await screen.findByLabelText('Usuário');
  loggedIn = true;
  fill(user, screen.getByLabelText('Senha'));
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() => expect(onMustChange).toHaveBeenCalledTimes(1));
  expect(navigation.replaceTo).not.toHaveBeenCalled();
  expect(takeTemporaryPassword()).toBe('senha-certa');
  expect(takeTemporaryPassword()).toBeNull();
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
});

it('sem senha temporária a senha digitada não é guardada para ninguém', async () => {
  const onMustChange = vi.fn();
  let loggedIn = false;
  mockFetch((url) => {
    if (url.endsWith('/login')) return { body: ENFERMEIRA };
    if (url.endsWith('/me'))
      return loggedIn ? { body: ENFERMEIRA } : { status: 401, body: {} };
    return { status: 500 };
  });
  render(<LoginPage site={approvedSiteFixture()} onMustChangePassword={onMustChange} />);
  const user = await screen.findByLabelText('Usuário');
  loggedIn = true;
  fill(user, screen.getByLabelText('Senha'));
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledWith('/app'));
  expect(onMustChange).not.toHaveBeenCalled();
  expect(takeTemporaryPassword()).toBeNull();
});
