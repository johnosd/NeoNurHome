import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import {
  ACCOUNTS,
  chip,
  home,
  isMobile,
  noHorizontalScroll,
  openMore,
  openSettings,
  reseed,
  signIn,
} from './support';

// 009: moldura por largura (barra lateral × barra inferior), Visão geral e Logs de ponta a ponta.

const ORIGIN = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;
const MODULES = ['Cuidados', 'Medicação', 'Materiais', 'Histórico'];

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string, fullPage = true) {
  const dir = resolve('..', '.sdd', 'specs', '009-tela-inicial-menu', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage });
}

async function asGestor(page: Page) {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
}

async function createResident(page: Page, name: string): Promise<{ id: string; version: number }> {
  const response = await page.request.post('/api/residents', {
    headers: { Origin: ORIGIN },
    data: { requestId: randomUUID(), data: { name } },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).resident;
}

/** Nenhuma violação da política de conteúdo (o símbolo é pintado por máscara). */
function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) problems.push(message.text());
  });
  return problems;
}

test('US1/US2/US3: moldura da largura, Visão geral sem nomes e contagem da aba Ativos', async ({
  page,
}, info) => {
  const csp = watchConsole(page);
  await asGestor(page);
  await createResident(page, 'Maria Fictícia da Silva');
  await createResident(page, 'José Fictício Almeida');
  await page.reload();

  await expect(page.getByRole('main')).toContainText(/2\s*Residentes ativos/);
  await expect(page.locator('body')).not.toContainText('Fictíci'); // SC-005: só a contagem
  if (isMobile(page)) {
    await expect(page.getByRole('complementary')).toHaveCount(0);
    const bar = page.getByRole('navigation', { name: 'Navegação no celular' });
    await expect(bar.getByRole('link', { name: 'Painel' })).toHaveAttribute('aria-current', 'page');
    for (const item of [bar.getByRole('link', { name: 'Residentes' }), bar.getByRole('button')]) {
      const box = await item.boundingBox();
      expect(box && box.height >= 44 && box.width >= 44).toBe(true);
    }
  } else {
    await expect(page.getByRole('navigation', { name: 'Navegação no celular' })).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    for (const label of MODULES) {
      await expect(nav.locator('[aria-disabled="true"]', { hasText: label })).toBeVisible();
      await expect(nav.getByRole('link', { name: label })).toHaveCount(0);
    }
    await expect(page.getByRole('complementary').getByRole('button', { name: 'Sair' })).toBeInViewport();
  }
  await noHorizontalScroll(page);
  await capture(page, info, 'visao-geral', false);

  // SC-004: a mesma contagem da lista de ativos. SC-001: 1 clique (2 toques no celular).
  await page.getByRole('main').getByRole('link', { name: 'Localizar residente' }).click();
  await expect(page).toHaveURL(/\/app\/residentes$/);
  if (isMobile(page)) {
    await expect(page.getByRole('button', { name: 'Ativos (2)' })).toBeVisible();
    // FR-010: o ＋ fica acima da barra, sem cobrir nenhum item.
    const fab = await page.locator('.rs-fab').boundingBox();
    const bar = await page.locator('.app-bottom').boundingBox();
    expect(fab && bar && fab.y + fab.height <= bar.y).toBe(true);
    await capture(page, info, 'residentes', false);
  } else {
    await expect(page.getByText('2 residentes')).toBeVisible();
  }
  expect(csp).toEqual([]);
});

test('US1/US3: só pelo teclado — módulos fora do Tab, chip e folha "Mais"', async ({ page }, info) => {
  await asGestor(page);
  const account = chip(page, 'Gestor de Teste');
  await account.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Alterar senha' })).toBeFocused();
  await capture(page, info, 'menu-perfil', false);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(account).toBeFocused();

  if (isMobile(page)) {
    const more = page.getByRole('button', { name: 'Mais', exact: true });
    await more.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Mais opções' });
    await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeFocused();
    await capture(page, info, 'mais', false);
    // Tab circula dentro da folha: depois de uma volta inteira o foco continua nela.
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(more).toBeFocused();
    // SC-001: cada destino a 2 toques.
    await (await openMore(page)).getByRole('link', { name: 'Alterar senha' }).click();
    await expect(page).toHaveURL(/\/app\/senha$/);
    await expect(page.getByRole('navigation', { name: 'Navegação no celular' })).toHaveCount(0);
  } else {
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    await nav.getByRole('link', { name: 'Residentes' }).focus();
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', { name: 'Configurações' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Contas' })).toBeFocused();
    await capture(page, info, 'contas', false);
  }
});

test('US4: alterar um residente aparece em Logs, com filtro e link para ele', async ({ page }, info) => {
  await asGestor(page);
  const resident = await createResident(page, 'Maria Fictícia da Silva');
  await createResident(page, 'José Fictício Almeida');
  const patched = await page.request.patch(`/api/residents/${resident.id}`, {
    headers: { Origin: ORIGIN },
    data: { requestId: randomUUID(), version: resident.version, data: { room: 'Quarto 3' } },
  });
  expect(patched.status()).toBe(200);

  await openSettings(page, 'Logs');
  const rows = page.locator('.logs-table tbody tr, .logs-cards li');
  await expect(rows.first()).toContainText('Alterou Acomodação');
  await expect(rows.first()).toContainText('(vazio) → “Quarto 3”');
  await expect(rows.first()).toContainText('Gestor de Teste');
  await expect(rows.filter({ hasText: 'Cadastrou residente' })).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Entrada' })).toHaveCount(1);
  await noHorizontalScroll(page);
  await capture(page, info, 'logs');

  // Filtrar por um residente mostra os mesmos eventos do histórico dele (SC-007).
  if (isMobile(page)) await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.getByLabel('Residente', { exact: true }).selectOption({ label: 'Maria Fictícia da Silva' });
  await page.getByRole('button', { name: 'Filtrar' }).click();
  const history = await (await page.request.get(`/api/residents/${resident.id}/history`)).json();
  await expect(rows).toHaveCount(history.events.length);
  await rows.first().getByRole('link', { name: /Maria Fictícia da Silva/ }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${resident.id}$`));
});

test('SC-002: sem rolagem lateral em 320 e 1024 px e com o texto a 200%', async ({ page }, info) => {
  await asGestor(page);
  const { id } = await createResident(page, 'Maria Fictícia da Silva');
  const screens = [
    '/app',
    '/app/residentes',
    `/app/residentes/${id}`,
    `/app/residentes/${id}/editar`,
    `/app/residentes/${id}/qr`,
    '/app/equipe',
    '/app/equipe/visibilidade',
    '/app/logs',
    '/app/senha',
  ];
  const widths = [page.viewportSize()?.width ?? 1440, 320, 1024];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    for (const zoom of ['100%', '200%']) {
      for (const path of screens) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        // Só o que está à mostra: o histórico fechado do perfil guarda o seu "Carregando".
        await expect(page.getByText('Carregando').filter({ visible: true })).toHaveCount(0);
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size;
        }, zoom);
        const extra = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect.soft(extra, `${path} em ${width}px a ${zoom}`).toBeLessThanOrEqual(0);
      }
    }
    if (width === 1024 && info.project.name === 'width-1440') {
      await page.goto('/app');
      await expect(page.getByRole('main')).toContainText('Residentes ativos');
      await capture(page, info, 'visao-geral-1024', false);
    }
  }
});
