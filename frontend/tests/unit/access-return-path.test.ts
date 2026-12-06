import { expect, it } from 'vitest';
import { safeReturnPath } from '../../src/features/access/returnPath';

// Mesmos casos de backend/tests/test_access_pages.py (R-007): as duas regras devem coincidir.
const HOSTILE = [
  '//evil.test',
  '/\\evil.test',
  'https://evil.test/app',
  'javascript:alert(1)',
  '/app/../segredo',
  '/app/%2f/x',
  '/app/%2e%2e/x',
  '/appx',
  '/application',
  'http:/app',
  '/app\n/x',
  '/app\u0000',
  'app',
  '/entrar',
  '/',
];

it.each(HOSTILE)('retorno hostil %j cai em /app', (value) => {
  expect(safeReturnPath(value)).toBe('/app');
});

it.each(['/app', '/app/equipe', '/app/acessos?limite=50', '/app#topo'])(
  'retorno seguro %j é mantido',
  (value) => {
    expect(safeReturnPath(value)).toBe(value);
  },
);

it('ausente, vazio ou enorme vira /app', () => {
  expect(safeReturnPath(null)).toBe('/app');
  expect(safeReturnPath(undefined)).toBe('/app');
  expect(safeReturnPath('')).toBe('/app');
  expect(safeReturnPath(`/app/${'a'.repeat(600)}`)).toBe('/app');
});
