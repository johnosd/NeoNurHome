import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, home, isMobile, noHorizontalScroll, openMore, reseed, signIn, signInCaregiver } from './support';
import { careRow } from './care-support';

// 010: o catálogo de cuidados de ponta a ponta, nas três larguras (390, 768 e 1440). Contas e
// dados FICTÍCIOS. As capturas ficam em .sdd/specs/010-catalogo-cuidados/screenshots/e2e/.

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string, fullPage = true) {
  const dir = resolve('..', '.sdd', 'specs', '010-catalogo-cuidados', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage });
}

async function openCare(page: Page) {
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Cuidados' }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Cuidados' })
      .click();
  }
  await expect(page).toHaveURL(/\/app\/cuidados\/catalogo$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cuidados' })).toBeVisible();
}

test('US1: o catálogo nasce com os 10 modelos, sem selo, e cabe na largura', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
  await openCare(page);

  // Os 10 modelos do wireframe estão disponíveis na primeira abertura (FR-034).
  await expect(page.getByRole('tab', { name: 'Disponíveis (10)' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Indisponíveis (0)' })).toBeVisible();
  // Linhas expansíveis, 10 por página (10, 30 ou 50): fechada, a linha mostra só o título.
  await expect(page.locator('.care-acc')).toHaveCount(10);
  await expect(page.locator('.care-acc-title', { hasText: 'Sinais vitais' })).toBeVisible();
  await expect(page.locator('.care-acc-title', { hasText: 'Controle diário' })).toBeVisible();
  await expect(page.locator('.care-acc[open]')).toHaveCount(0);
  await expect(page.getByText('Mostrando 1–10 de 10 cuidados')).toBeVisible();
  await expect(page.getByLabel('Por página').locator('option')).toHaveText(['10', '30', '50']);
  await expect(page.getByRole('navigation', { name: 'Paginação dos cuidados' })).toContainText(
    'Página 1 de 1',
  );
  // O selo "Modelo pronto" não foi aprovado (R-012).
  await expect(page.locator('.care-pill', { hasText: /modelo pronto/i })).toHaveCount(0);
  await expect(page.locator('.care-pill:not(.is-off)')).toHaveCount(0);
  // 011 (FR-004): o menu abre direto o catálogo, sem a barra de abas Rotina | Residente.
  await expect(page.getByRole('navigation', { name: 'Abas de cuidados' })).toHaveCount(0);
  await expect(page.getByText('Nenhum residente usa').first()).toBeAttached();
  await noHorizontalScroll(page);
  await capture(page, info, '01-catalogo');

  // Abrir a linha de Sinais vitais: a faixa de exemplo aparece.
  const vitals = await careRow(page, 'Sinais vitais');
  await expect(vitals.getByText('Temperatura (°C)')).toBeVisible();
  await expect(vitals.getByText('Número decimal · faixa 35 a 36,9 · obrigatório')).toBeVisible();
  await expect(vitals.getByText('Pressão arterial')).toBeVisible();
  await capture(page, info, '02-ver-campos');

  // Prévia: o valor fora da faixa é indicado e o registro não é bloqueado.
  await vitals.getByRole('button', { name: 'Prévia de Sinais vitais' }).click();
  const dialog = page.getByRole('dialog', { name: 'Prévia — Sinais vitais' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox', { name: /Temperatura/ }).fill('37,8');
  await expect(dialog.getByText(/Acima da faixa de referência \(35 – 36,9\)/)).toBeVisible();
  await capture(page, info, '03-previa', false);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(vitals.getByRole('button', { name: 'Prévia de Sinais vitais' })).toBeFocused();

  // Menu ⋯: Histórico, Desativar e Excluir (Duplicar só aqui, no celular).
  await vitals.getByRole('button', { name: 'Mais ações de Sinais vitais' }).click();
  await expect(vitals.getByRole('link', { name: 'Histórico' })).toBeVisible();
  await expect(vitals.getByRole('button', { name: 'Desativar' })).toBeVisible();
  await capture(page, info, '04-menu-acoes', false);
});

test('US1: desativar tira da lista de Disponíveis e leva a Indisponíveis; reativar devolve', at(1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCare(page);
  const card = await careRow(page, 'Glicemia');
  await card.getByRole('button', { name: 'Mais ações de Glicemia' }).click();
  await card.getByRole('button', { name: 'Desativar' }).click();
  await expect(page.getByRole('tab', { name: 'Disponíveis (9)' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Indisponíveis (1)' })).toBeVisible();
  await page.getByRole('tab', { name: 'Indisponíveis (1)' }).click();
  const again = await careRow(page, 'Glicemia');
  await expect(again).toContainText('Indisponível');
  await capture(page, info, '05-indisponiveis');

  await again.getByRole('button', { name: 'Mais ações de Glicemia' }).click();
  await again.getByRole('button', { name: 'Reativar' }).click();
  await expect(page.getByRole('tab', { name: 'Disponíveis (10)' })).toBeVisible();
});

test('US1/FR-004: o cuidador consulta, mas não vê criar, editar, duplicar nem desativar', at(1440), async ({
  page,
}, info) => {
  await signInCaregiver(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(home(page)).toBeVisible();
  await openCare(page);
  await expect(page.locator('.care-acc')).toHaveCount(10);
  const card = await careRow(page, 'Sinais vitais');
  await expect(page.getByRole('link', { name: /Criar cuidado|Editar|Duplicar/ })).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Prévia de Sinais vitais' })).toBeVisible();
  await card.getByRole('button', { name: 'Mais ações de Sinais vitais' }).click();
  await expect(card.getByRole('link', { name: 'Histórico' })).toBeVisible();
  await expect(card.getByRole('button', { name: /Desativar|Excluir/ })).toHaveCount(0);
  await capture(page, info, '06-cuidador', false);

  // O servidor também recusa (FR-004): a tela não é a barreira.
  const origin = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;
  const response = await page.request.post('/api/care/templates', {
    headers: { Origin: origin },
    data: { requestId: crypto.randomUUID(), definition: { name: 'X', fields: [] } },
  });
  expect(response.status()).toBe(403);
});

test('SC-007: do menu ao campo de um cuidado em no máximo 3 interações', at(1440), async ({ page }) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
  // 1) Cuidados no menu (no celular, o menu "Mais" e o item contam como uma só ação de abrir).
  await openCare(page);
  // 2) buscar pelo nome.
  await page.getByLabel('Buscar cuidado').fill('sinais');
  // 3) abrir a linha: os campos ficam à vista.
  await page.locator('.care-acc summary', { hasText: 'Sinais vitais' }).click();
  await expect(page.getByText('Temperatura (°C)')).toBeVisible();
  await expect(page.getByText('Número decimal · faixa 35 a 36,9 · obrigatório')).toBeVisible();
});
