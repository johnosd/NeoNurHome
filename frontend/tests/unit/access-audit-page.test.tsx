import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  AuditPage,
  formatWhen,
  who,
} from '../../src/features/access/AuditPage';
import * as navigation from '../../src/features/access/navigation';
import type { AuditEventView } from '../../src/features/access/types';
import { mockFetch, type Reply } from './access-helpers';

function event(id: number, patch: Partial<AuditEventView> = {}): AuditEventView {
  return {
    id,
    at: '2026-12-07T17:03:00Z',
    type: 'password_reset',
    actor: { username: 'dr.gestor' },
    target: { username: 'eva.lima' },
    detail: {},
    ...patch,
  };
}

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function server(handler: (url: URL) => Reply) {
  return mockFetch((raw) => handler(new URL(raw, 'http://x')));
}

it('quem → conta segue a regra da maquete', () => {
  expect(who(event(1))).toBe('dr.gestor → eva.lima');
  expect(who(event(2, { actor: { username: 'eva' }, target: { username: 'eva' } }))).toBe('eva');
  expect(who(event(3, { actor: null }))).toBe('— → eva.lima');
  expect(who(event(4, { target: null }))).toBe('dr.gestor');
  expect(who(event(5, { actor: null, target: null }))).toBe('—');
  expect(formatWhen('2026-12-07T17:03:00Z')).toMatch(/^\d{2}\/\d{2} \d{2}:\d{2}$/);
});

it('lista só leitura, com rótulos em português e sem senha nem texto digitado', async () => {
  server(() => ({
    body: {
      events: [
        event(3, { type: 'login_failed', actor: null, detail: { reason: 'bad-password' } }),
        event(2, { type: 'role_changed', detail: { from: 'enfermeiro', to: 'gestor' } }),
        event(1, { type: 'session_expired', actor: { username: 'eva' }, target: { username: 'eva' } }),
      ],
      next: null,
    },
  }));
  render(<AuditPage />);
  expect(await screen.findByText('Entrada recusada')).toBeTruthy();
  expect(screen.getByText('senha incorreta')).toBeTruthy();
  expect(screen.getByText('Perfil alterado')).toBeTruthy();
  expect(screen.getByText('Enfermeiro(a) → Gestor(a)')).toBeTruthy();
  expect(screen.getByText('Sessão expirada')).toBeTruthy();
  expect(screen.getByText('— → eva.lima')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /excluir|apagar|editar/i })).toBeNull();
  expect(screen.queryByText('Carregar mais')).toBeNull();
  expect(document.body.textContent).not.toMatch(/scrypt|senha digitada/i);
});

it('estado vazio: "Nenhum evento para esse filtro."', async () => {
  server(() => ({ body: { events: [], next: null } }));
  render(<AuditPage />);
  expect(await screen.findByText('Nenhum evento para esse filtro.')).toBeTruthy();
});

it('filtra por usuário e período e recomeça a lista', async () => {
  const urls: URL[] = [];
  server((url) => {
    urls.push(url);
    return { body: { events: [event(9)], next: null } };
  });
  render(<AuditPage />);
  await screen.findByText('Senha redefinida');
  expect(urls[0].search).toBe('?limit=10');
  fireEvent.change(screen.getByLabelText('Usuário'), { target: { value: ' Eva.Lima ' } });
  fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-01' } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-12-07' } });
  fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
  await waitFor(() => expect(urls).toHaveLength(2));
  const params = urls[1].searchParams;
  expect(params.get('username')).toBe('Eva.Lima');
  expect(new Date(params.get('since') as string).getTime()).toBe(
    new Date('2026-12-01T00:00:00').getTime(),
  );
  expect(new Date(params.get('until') as string).getTime()).toBe(
    new Date('2026-12-07T23:59:59.999').getTime(),
  );
  expect(params.get('before')).toBeNull();
});

it('pagina por cursor: Próxima abre a página seguinte, Anterior volta à anterior sem recontar', async () => {
  const urls: URL[] = [];
  server((url) => {
    urls.push(url);
    const before = url.searchParams.get('before');
    if (before === '10') return { body: { events: [event(9, { type: 'logout' })], next: null } };
    return { body: { events: [event(12), event(11, { type: 'login_success' }), event(10)], next: 10 } };
  });
  render(<AuditPage />);
  await screen.findByText('Entrada');
  expect(screen.getByText('Página 1 · 3 eventos')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
  expect(await screen.findByText('Saída')).toBeTruthy();
  expect(urls[1].searchParams.get('before')).toBe('10');
  expect(screen.getByText('Página 2 · 1 evento')).toBeTruthy();
  expect(screen.queryByText('Entrada')).toBeNull(); // só a página atual aparece
  expect((screen.getByRole('button', { name: 'Próxima' }) as HTMLButtonElement).disabled).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
  expect(await screen.findByText('Entrada')).toBeTruthy();
  expect(urls[2].searchParams.get('before')).toBeNull(); // a primeira página não tem cursor
  expect(screen.getByText('Página 1 · 3 eventos')).toBeTruthy();
});

it('fim exato do registro: a página seguinte vazia não avança e desliga a Próxima', async () => {
  server((url) =>
    url.searchParams.get('before') === '1'
      ? { body: { events: [], next: null } }
      : { body: { events: [event(2), event(1)], next: 1 } },
  );
  render(<AuditPage />);
  await screen.findAllByText('Senha redefinida');
  fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
  await waitFor(() =>
    expect((screen.getByRole('button', { name: 'Próxima' }) as HTMLButtonElement).disabled).toBe(true),
  );
  expect(screen.getByText('Página 1 · 2 eventos')).toBeTruthy();
});

it('tamanho da página 10, 30 ou 50: troca recomeça na primeira página com o novo limite', async () => {
  const urls: URL[] = [];
  server((url) => {
    urls.push(url);
    return { body: { events: [event(9)], next: null } };
  });
  render(<AuditPage />);
  await screen.findByText('Senha redefinida');
  const select = screen.getByLabelText('Por página') as HTMLSelectElement;
  expect([...select.options].map((option) => option.value)).toEqual(['10', '30', '50']);
  expect(select.value).toBe('10');
  fireEvent.change(select, { target: { value: '30' } });
  await waitFor(() => expect(urls).toHaveLength(2));
  expect(urls[1].searchParams.get('limit')).toBe('30');
  expect(urls[1].searchParams.get('before')).toBeNull();
  fireEvent.change(select, { target: { value: '50' } });
  await waitFor(() => expect(urls).toHaveLength(3));
  expect(urls[2].searchParams.get('limit')).toBe('50');
});

it('erro mostra alerta com tentar de novo', async () => {
  let fail = true;
  server(() =>
    fail ? { status: 503, body: { error: 'access-unavailable' } } : { body: { events: [event(1)], next: null } },
  );
  render(<AuditPage />);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/indisponível/);
  fail = false;
  fireEvent.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText('Senha redefinida')).toBeTruthy();
});

it('sessão vencida leva à entrada', async () => {
  server(() => ({ status: 401, body: { error: 'unauthenticated' } }));
  render(<AuditPage />);
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalled());
});
