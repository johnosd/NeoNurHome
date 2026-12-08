import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, api, NetworkError } from '../../src/features/access/api';
import * as navigation from '../../src/features/access/navigation';
import { handleUnauthenticated } from '../../src/features/access/useSession';
import { mockFetch } from './access-helpers';

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

it('usa cookies da mesma origem, sem cache, e envia JSON nos POST', async () => {
  const { calls } = mockFetch(() => ({ body: { username: 'ana.souza' } }));
  await api.login('ana.souza', 'senha-certa');
  const [{ url, init }] = calls;
  expect(url).toBe('/api/access/login');
  expect(init?.method).toBe('POST');
  expect(init?.credentials).toBe('same-origin');
  expect(init?.cache).toBe('no-store');
  expect(init?.body).toBe(
    JSON.stringify({ username: 'ana.souza', password: 'senha-certa' }),
  );
  expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
});

it('GET não envia corpo e 204 resolve sem conteúdo', async () => {
  const { calls } = mockFetch((url) =>
    url.endsWith('/logout') ? { status: 204 } : { body: { accounts: [] } },
  );
  await api.accounts();
  expect(calls[0].init?.body).toBeUndefined();
  await expect(api.logout()).resolves.toBeUndefined();
});

it('erro do servidor vira ApiError com status e código', async () => {
  mockFetch(() => ({ status: 401, body: { error: 'unauthenticated' } }));
  const failure = await api.me().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ApiError);
  expect(failure).toMatchObject({ status: 401, code: 'unauthenticated' });
});

it('resposta de erro sem JSON usa o código genérico', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('<html>erro</html>', { status: 502 })),
  );
  await expect(api.me()).rejects.toMatchObject({
    status: 502,
    code: 'request-failed',
  });
});

it('falha de rede vira NetworkError', async () => {
  mockFetch(() => new TypeError('Failed to fetch'));
  await expect(api.me()).rejects.toBeInstanceOf(NetworkError);
});

it('monta a consulta do registro só com os filtros informados', async () => {
  const { calls } = mockFetch(() => ({ body: { events: [], next: null } }));
  await api.logs({ kind: 'all' });
  await api.logs({ kind: 'access', account: 'c1', before: 'YWJj', limit: 50 });
  expect(calls[0].url).toBe('/api/logs');
  expect(calls[1].url).toBe('/api/logs?kind=access&account=c1&before=YWJj&limit=50');
});

it('401 de chamada interna leva à entrada com o retorno da tela atual', () => {
  window.history.replaceState(null, '', '/app/equipe?x=1');
  expect(handleUnauthenticated(new ApiError(401, 'unauthenticated'))).toBe(true);
  expect(navigation.replaceTo).toHaveBeenCalledWith(
    '/entrar?retorno=%2Fapp%2Fequipe%3Fx%3D1',
  );
});

it('outros erros não redirecionam', () => {
  expect(handleUnauthenticated(new ApiError(403, 'forbidden'))).toBe(false);
  expect(handleUnauthenticated(new NetworkError())).toBe(false);
  expect(navigation.replaceTo).not.toHaveBeenCalled();
});

it('fora de /app o 401 vai à entrada sem retorno', () => {
  window.history.replaceState(null, '', '/outra');
  handleUnauthenticated(new ApiError(401, 'unauthenticated'));
  expect(navigation.replaceTo).toHaveBeenCalledWith('/entrar');
});
