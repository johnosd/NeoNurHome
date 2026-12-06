import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, type TestInfo } from '@playwright/test';

// Contas FICTÍCIAS criadas por scripts/dev/seed-access-e2e.py.
export const ACCOUNTS = {
  gestor: { user: 'gestor.e2e', password: 'Gestor-E2E-1', name: 'Gestor de Teste' },
  enfermeira: {
    user: 'enfermeira.e2e',
    password: 'Temp-E2E-1', // temporária: exige troca no primeiro acesso
    name: 'Ana Enfermeira',
  },
  cuidador: { user: 'cuidador.e2e', password: 'Cuidador-E2E-1', name: 'Caio Cuidador' },
  inativa: { user: 'inativa.e2e', password: 'Inativa-E2E-1', name: 'Conta Inativa' },
} as const;

export const UNAVAILABLE_BASE = 'http://127.0.0.1:8768';
export const GENERIC_ERROR =
  'Não foi possível entrar. Confira usuário e senha ou procure o gestor.';

const python = resolve(
  '..',
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
const seed = resolve('..', 'scripts', 'dev', 'seed-access-e2e.py');

/** Banco limpo com as contas de sempre: cada teste começa do mesmo estado. */
export function reseed(): void {
  execFileSync(python, [seed], {
    stdio: 'pipe',
    env: process.env,
  });
}

export async function signIn(page: Page, user: string, password: string) {
  await page.goto('/entrar');
  await page.getByLabel('Usuário').fill(user);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function signOut(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
}

export async function noHorizontalScroll(page: Page) {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
}

/** Captura para conferir contra .sdd/specs/004-acesso-equipe/mockups.md. */
export async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '004-acesso-equipe', 'screenshots');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({
    path: resolve(dir, `${name}-${info.project.name}.png`),
    fullPage: true,
  });
}
