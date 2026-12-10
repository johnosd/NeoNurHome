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
  cuidadora2: { user: 'cuidadora2.e2e', password: 'Cuidadora2-E2E-1', name: 'Bia Cuidadora' },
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

/** 012 (D-010): o cuidador que entra pelo login cai na Rotina; daqui ele abre a Visão geral. */
export async function signInCaregiver(page: Page, user: string, password: string) {
  await signIn(page, user, password);
  await expect(page).toHaveURL(/\/app\/rotina$/);
  await page.goto('/app');
}

/**
 * Larguras em que o teste roda (`test('…', at(390, 1440), async …)`). Sem `at`, roda nas três.
 * Cada projeto do playwright.access.config.ts filtra pelas tags `@w<largura>`, então o teste fora
 * da largura nem entra na fila (não paga o `reseed`). Critério (skills sdd-plan/sdd-execute):
 * moldura/navegação nas três; fluxo com desenho próprio no celular em 390 e 1440; regra que não
 * muda com a largura em uma só; teste que define as próprias larguras em uma só.
 */
export type Width = 390 | 768 | 1440;
export const at = (...widths: Width[]) => ({ tag: widths.map((width) => `@w${width}`) });

/** Abaixo de 768 px vale a moldura do celular (009). */
export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

/** Abre a folha "Mais" do celular e a devolve. */
export async function openMore(page: Page) {
  await page.getByRole('button', { name: 'Mais', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Mais opções' });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** "Sair" pela moldura: barra lateral no PC e no tablet, folha "Mais" no celular. */
export async function signOut(page: Page) {
  const scope = isMobile(page) ? await openMore(page) : page.getByRole('complementary');
  await scope.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
}

/** Uma tela de Configurações pela navegação, como o gestor faria em cada largura. */
export async function openSettings(page: Page, name: 'Contas' | 'Perfis de acesso' | 'Logs') {
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Configurações' })
      .click();
    if (name !== 'Contas') {
      await page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name }).click();
    }
  }
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

/** O chip do topo identifica quem está conectado. */
export const chip = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Conta de ${name},`) });

export const home = (page: Page) => page.getByRole('heading', { level: 1, name: 'Visão geral' });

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
