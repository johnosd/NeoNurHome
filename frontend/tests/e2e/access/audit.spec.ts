import { expect, test } from '@playwright/test';
import {
  ACCOUNTS,
  capture,
  noHorizontalScroll,
  reseed,
  signIn,
  signOut,
} from './support';

const ORIGIN = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;

test.beforeEach(() => reseed());

test('US3: gestor consulta o registro, filtra e carrega mais; nada de senha nem texto digitado', async ({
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
  await signIn(cuidadorPage, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(cuidadorPage.getByRole('heading', { name: 'Olá, Caio' })).toBeVisible();
  await signOut(cuidadorPage);
  // Perfil sem gestão não vê a tela do registro.
  await signIn(cuidadorPage, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(cuidadorPage).toHaveURL(/\/app$/);
  await cuidadorPage.goto('/app/acessos');
  await expect(cuidadorPage.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  expect((await cuidadorPage.request.get('/api/access/audit')).status()).toBe(403);
  await cuidador.close();

  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await page.getByRole('link', { name: 'Registro de acessos' }).click();
  await expect(page.getByRole('heading', { name: 'Registro de acessos' })).toBeVisible();
  await expect(page.getByText('Entrada recusada').first()).toBeVisible();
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

  // Filtro por usuário.
  await page.getByLabel('Usuário', { exact: true }).fill('cuidador.e2e');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('Entrada recusada').first()).toBeVisible();
  await page.getByLabel('Usuário', { exact: true }).fill('ninguem.aqui');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('Nenhum evento para esse filtro.')).toBeVisible();
  await capture(page, info, 'acessos-vazio');

  // Filtro por período: dia futuro não tem eventos; hoje tem.
  await page.getByLabel('Usuário', { exact: true }).fill('');
  await page.getByLabel('De', { exact: true }).fill('2099-01-01');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('Nenhum evento para esse filtro.')).toBeVisible();
  await page.getByLabel('De', { exact: true }).fill('2020-01-01');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.getByText('Entrada recusada').first()).toBeVisible();
});

test('US3: paginação de 10, 30 e 50 por página com Anterior e Próxima', async ({ page }, info) => {
  const viewport = info.project.use.viewport ?? { width: 1440, height: 960 };
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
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
  await page.goto('/app/acessos');
  await expect(page.getByRole('heading', { name: 'Registro de acessos' })).toBeVisible();
  const rows = () => page.locator('tbody tr, .audit-item').count();
  const size = page.getByLabel('Por página');
  await expect(size.locator('option')).toHaveText(['10', '30', '50']);
  await expect(size).toHaveValue('10');
  await expect.poll(rows).toBe(10);
  await expect(page.getByText(/^Página 1 · 10 eventos$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await capture(page, info, 'acessos-paginado');
  await noHorizontalScroll(page);

  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByText(/^Página 2 · 10 eventos$/)).toBeVisible();
  await page.getByRole('button', { name: 'Anterior' }).click();
  await expect(page.getByText(/^Página 1 · 10 eventos$/)).toBeVisible();

  await size.selectOption('30');
  await expect.poll(rows).toBe(30);
  await expect(page.getByText(/^Página 1 · 30 eventos$/)).toBeVisible();
  await size.selectOption('50');
  await expect.poll(rows).toBe(50);
  await page.getByRole('button', { name: 'Próxima' }).click();
  // 61 eventos no total (60 falhas, 1 entrada, 1 bloqueio): a segunda página tem o resto.
  await expect(page.getByText(/^Página 2 · \d+ eventos?$/)).toBeVisible();
  await expect.poll(rows).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeDisabled();
});
