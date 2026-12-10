import { expect, type Page, test } from '@playwright/test';
import { ACCOUNTS, at, capture, home, isMobile, noHorizontalScroll, openSettings, reseed, signIn, signInCaregiver, signOut } from './support';

// Registro de acessos (004 US3), que desde a 009 é consultado em Configurações › Logs.

const ORIGIN = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;

test.beforeEach(() => reseed());

/** No celular os campos ficam atrás de "Filtros"; no PC estão sempre à mostra. */
async function filter(page: Page, fill: () => Promise<unknown>) {
  if (isMobile(page)) await page.getByRole('button', { name: /^Filtros/ }).click();
  await fill();
  await page.getByRole('button', { name: 'Filtrar' }).click();
}

const rows = (page: Page) => page.locator('.logs-table tbody tr, .logs-cards li');

test('US3: gestor consulta o registro e filtra; nada de senha nem texto digitado', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const viewport = info.project.use.viewport ?? { width: 1440, height: 960 };
  // Gera eventos: falhas (inclusive com texto que NÃO pode ser gravado), entradas e saída.
  const other = await browser.newContext({ baseURL: ORIGIN, viewport });
  const secretUser = 'SEGREDO-DIGITADO-NO-USUARIO';
  for (let i = 0; i < 3; i++) {
    await other.request.post('/api/access/login', {
      data: { username: ACCOUNTS.cuidador.user, password: 'SENHA-ERRADA-XYZ' },
      headers: { Origin: ORIGIN },
    });
  }
  await other.request.post('/api/access/login', {
    data: { username: secretUser, password: 'SENHA-ERRADA-XYZ' },
    headers: { Origin: ORIGIN },
  });
  await other.close();
  const cuidador = await browser.newContext({ baseURL: ORIGIN, viewport });
  const cuidadorPage = await cuidador.newPage();
  await signInCaregiver(cuidadorPage, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(home(cuidadorPage)).toBeVisible();
  await signOut(cuidadorPage);
  // Perfil sem gestão não vê a tela dos registros e o servidor recusa as duas APIs.
  await signInCaregiver(cuidadorPage, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(cuidadorPage).toHaveURL(/\/app$/);
  for (const path of ['/app/acessos', '/app/logs']) {
    await cuidadorPage.goto(path);
    await expect(cuidadorPage.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  }
  expect((await cuidadorPage.request.get('/api/access/audit')).status()).toBe(403);
  expect((await cuidadorPage.request.get('/api/logs')).status()).toBe(403);
  await cuidador.close();

  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openSettings(page, 'Logs');
  await expect(rows(page).filter({ hasText: 'Entrada recusada' }).first()).toBeVisible();
  await expect(page.getByText('Entrada', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Saída', { exact: true }).first()).toBeVisible();
  await capture(page, info, 'acessos');
  await noHorizontalScroll(page);

  // Nada digitado fora da conta, nenhuma senha, hash ou token na tela.
  const body = (await page.locator('body').textContent()) + (await page.content());
  for (const secret of [secretUser, 'SENHA-ERRADA-XYZ', ACCOUNTS.cuidador.password, 'scrypt$']) {
    expect(body).not.toContain(secret);
  }
  // Só leitura: nenhum botão de editar ou apagar.
  await expect(page.getByRole('button', { name: /editar|excluir|apagar/i })).toHaveCount(0);

  // Filtro por pessoa: a conta desativada não tem evento nenhum.
  await filter(page, () => page.getByLabel('Pessoa da equipe').selectOption({ label: 'Conta Inativa' }));
  await expect(page.getByText('Nenhum evento para esse filtro.')).toBeVisible();
  await capture(page, info, 'acessos-vazio');

  // Filtro por período: dia futuro não tem eventos; desde 2020 tem.
  await filter(page, async () => {
    await page.getByLabel('Pessoa da equipe').selectOption({ label: 'Caio Cuidador' });
    await page.getByLabel('De', { exact: true }).fill('2099-01-01');
  });
  await expect(page.getByText('Nenhum evento para esse filtro.')).toBeVisible();
  await filter(page, () => page.getByLabel('De', { exact: true }).fill('2020-01-01'));
  await expect(rows(page).filter({ hasText: 'Entrada recusada' }).first()).toBeVisible();

  // O endereço antigo continua valendo e abre filtrado por acessos (009 FR-004g).
  await page.goto('/app/acessos');
  await expect(page).toHaveURL(/\/app\/logs\?tipo=acessos$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Logs' })).toBeVisible();
  await expect(rows(page).first()).toBeVisible();
});

test('US3: 50 por página com Anterior e Próxima', at(1440), async ({ page }, info) => {
  const viewport = info.project.use.viewport ?? { width: 1440, height: 960 };
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  // 60 falhas > 50 por página: cada tentativa numa conta real vira um evento `login_failed`.
  const attacker = await page.context().browser()?.newContext({ baseURL: ORIGIN, viewport });
  if (!attacker) throw new Error('browser indisponível');
  for (let i = 0; i < 60; i++) {
    await attacker.request.post('/api/access/login', {
      data: { username: ACCOUNTS.cuidador.user, password: 'errada-errada' },
      headers: { Origin: ORIGIN },
    });
  }
  await attacker.close();
  // Só acessos: desde a 010 os Logs também trazem os eventos do catálogo de cuidados.
  await page.goto('/app/logs?tipo=acessos');
  await expect.poll(() => rows(page).count()).toBe(50);
  await expect(page.getByText(/^Página 1 · 50 eventos$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await capture(page, info, 'acessos-paginado');
  await noHorizontalScroll(page);

  await page.getByRole('button', { name: 'Próxima' }).click();
  // 62 eventos no total (60 falhas, 1 entrada, 1 bloqueio): a segunda página tem o resto.
  await expect(page.getByText(/^Página 2 · 12 eventos$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.getByText(/^Página 1 · 50 eventos$/)).toBeVisible();
});
