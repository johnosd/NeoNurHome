import { expect, type Page, test } from '@playwright/test';
import { ACCOUNTS, at, capture, GENERIC_ERROR, home, isMobile, noHorizontalScroll, openMore, openSettings, reseed, signIn, signInCaregiver } from './support';

const ORIGIN = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;

test.beforeEach(() => reseed());

async function openTeam(page: Page) {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  await openSettings(page, 'Contas');
  await expect(page.getByText('Ana Enfermeira')).toBeVisible();
}

async function action(page: Page, who: string, name: string) {
  await page.getByRole('button', { name: `Ações de ${who}` }).click();
  await page.getByRole('button', { name, exact: true }).click();
}

test('US2: gestor cria, redefine, desativa, reativa e desbloqueia; o efeito é imediato', at(1440), async ({
  page,
  browser,
}, info) => {
  const viewport = info.project.use.viewport ?? { width: 1440, height: 960 };
  await openTeam(page);

  // Layout: cartões no celular e tabela no computador (maquete E).
  if (viewport.width >= 1000) {
    await expect(page.locator('.accounts-table')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Perfil' })).toBeVisible();
  } else {
    await expect(page.locator('.accounts-list')).toBeVisible();
    await expect(page.locator('.accounts-table')).toHaveCount(0);
  }
  await capture(page, info, 'equipe');
  await noHorizontalScroll(page);

  // Seu próprio perfil: sem "Alterar perfil" e sem "Desativar" (único gestor ativo).
  await page.getByRole('button', { name: 'Ações de Gestor de Teste' }).click();
  await expect(page.getByRole('button', { name: 'Alterar perfil' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Desativar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Redefinir senha' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Nova conta.
  await page.getByRole('button', { name: '+ Nova conta' }).click();
  await expect(page.getByText(/Entregue a senha temporária à pessoa por conta própria/)).toBeVisible();
  await capture(page, info, 'equipe-nova-conta');
  await page.getByLabel('Nome completo').fill('Duda Reis');
  await page.getByLabel('Usuário').fill('Duda.Reis');
  await page.getByLabel('Perfil', { exact: true }).selectOption('enfermeiro');
  await page.getByLabel(/Senha temporária/).fill('Temp-Duda-1');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText(/Conta criada para Duda Reis/)).toBeVisible();
  await expect(page.getByText('duda.reis')).toBeVisible();
  // Usuário repetido (sem diferenciar caixa) é recusado com o motivo.
  await page.getByRole('button', { name: '+ Nova conta' }).click();
  await page.getByLabel('Nome completo').fill('Outra Duda');
  await page.getByLabel('Usuário').fill('DUDA.REIS');
  await page.getByLabel(/Senha temporária/).fill('Temp-Duda-1');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('alert')).toHaveText('Já existe uma conta com esse usuário.');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Em outro aparelho, a nova conta entra e é obrigada a trocar a senha.
  const duda = await browser.newContext({ baseURL: ORIGIN, viewport });
  const dudaPage = await duda.newPage();
  await signIn(dudaPage, 'duda.reis', 'Temp-Duda-1');
  await expect(dudaPage).toHaveURL(/\/app\/senha$/);
  await dudaPage.getByLabel('Senha atual').fill('Temp-Duda-1');
  await dudaPage.getByLabel(/Nova senha/).fill('Duda-Senha-9');
  await dudaPage.getByLabel('Confirmar nova senha').fill('Duda-Senha-9');
  await dudaPage.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(home(dudaPage)).toBeVisible();
  // Perfil sem gestão não vê a tela da equipe, e o servidor recusa a API.
  await dudaPage.goto('/app/equipe');
  await expect(dudaPage.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  const denied = await dudaPage.request.get('/api/access/accounts');
  expect(denied.status()).toBe(403);

  // Desativar: pede confirmação e derruba a sessão dela na próxima ação.
  await action(page, 'Duda Reis', 'Desativar');
  await expect(page.getByText('Duda não poderá mais entrar. Confirmar?')).toBeVisible();
  await capture(page, info, 'equipe-confirmar');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Duda Reis foi desativada.')).toBeVisible();
  await expect(
    page.locator('tr, li').filter({ hasText: 'duda.reis' }).filter({ hasText: 'Desativada' }),
  ).toBeVisible();
  await dudaPage.reload();
  await expect(dudaPage).toHaveURL(/\/entrar/);
  await signIn(dudaPage, 'duda.reis', 'Duda-Senha-9');
  await expect(dudaPage.getByRole('alert')).toHaveText(GENERIC_ERROR);

  // Reativar e redefinir: volta a entrar e é obrigada a trocar de novo.
  await action(page, 'Duda Reis', 'Reativar');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText(/Duda Reis foi reativada/)).toBeVisible();
  await action(page, 'Duda Reis', 'Redefinir senha');
  await page.getByLabel(/Senha temporária/).fill('Temp-Duda-2');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText(/Senha de Duda Reis redefinida/)).toBeVisible();
  await signIn(dudaPage, 'duda.reis', 'Temp-Duda-2');
  await expect(dudaPage).toHaveURL(/\/app\/senha$/);

  // Cinco falhas bloqueiam; o gestor vê o bloqueio e desbloqueia.
  const attacker = duda;
  await attacker.clearCookies();
  for (let i = 0; i < 5; i++) {
    const failed = await attacker.request.post('/api/access/login', {
      data: { username: 'cuidador.e2e', password: 'errada-errada' },
      headers: { Origin: ORIGIN },
    });
    expect(failed.status()).toBe(401);
  }
  await page.reload();
  await expect(page.getByText(/^Bloqueada até \d{2}:\d{2}$/)).toBeVisible();
  await capture(page, info, 'equipe-bloqueada');
  await action(page, 'Caio Cuidador', 'Desbloquear');
  await expect(page.getByText('Caio Cuidador foi desbloqueada.')).toBeVisible();
  const ok = await attacker.request.post('/api/access/login', {
    data: { username: 'cuidador.e2e', password: ACCOUNTS.cuidador.password },
    headers: { Origin: ORIGIN },
  });
  expect(ok.status()).toBe(200);
  await duda.close();
});

test('perfil: alterar o perfil vale na próxima ação da pessoa, sem nova entrada', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const viewport = info.project.use.viewport ?? { width: 1440, height: 960 };
  await openTeam(page);
  const caio = await browser.newContext({ baseURL: ORIGIN, viewport });
  const caioPage = await caio.newPage();
  await signInCaregiver(caioPage, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(home(caioPage)).toBeVisible();
  expect((await caioPage.request.get('/api/access/accounts')).status()).toBe(403);

  await action(page, 'Caio Cuidador', 'Alterar perfil');
  await page.getByLabel('Perfil', { exact: true }).selectOption('gestor');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText(/Perfil de Caio Cuidador alterado para Gestor\(a\)/)).toBeVisible();
  expect((await caioPage.request.get('/api/access/accounts')).status()).toBe(200);
  await caioPage.reload();
  const settings = isMobile(caioPage)
    ? (await openMore(caioPage)).getByRole('link', { name: 'Contas' })
    : caioPage.getByRole('link', { name: 'Configurações' });
  await expect(settings).toBeVisible();
  await caio.close();
});

test('equipe: filtro de estado e paginação de 10, 30 e 50', at(390, 1440), async ({ page }, info) => {
  await openTeam(page);
  const rows = () => page.locator('tbody tr, .account-card').count();
  await expect(page.getByLabel('Por página').locator('option')).toHaveText(['10', '30', '50']);
  await expect(page.getByLabel('Estado').locator('option')).toHaveText([
    'Todos os estados',
    'Ativas',
    'Bloqueadas',
    'Desativadas',
    'Troca de senha pendente',
  ]);
  await expect(page.getByText(/^Página 1 de 1 · 1 a 5 de 5$/)).toBeVisible();

  await page.getByLabel('Estado').selectOption('inactive');
  await expect.poll(rows).toBe(1);
  await expect(page.getByText('Conta Inativa')).toBeVisible();
  await expect(page.getByText('Caio Cuidador')).toHaveCount(0);
  await page.getByLabel('Estado').selectOption('pending');
  await expect.poll(rows).toBe(1);
  await expect(page.getByText('Ana Enfermeira')).toBeVisible();
  await page.getByLabel('Estado').selectOption('locked');
  await expect(page.getByText('Nenhuma conta com esse estado.')).toBeVisible();
  await page.getByLabel('Estado').selectOption('all');

  // 12 contas novas passam de uma página de 10: a paginação aparece de verdade.
  for (let i = 0; i < 12; i++) {
    const response = await page.request.post('/api/access/accounts', {
      data: {
        username: `lote.${String(i).padStart(2, '0')}`,
        name: `Lote ${String(i).padStart(2, '0')}`,
        role: 'cuidador',
        temporaryPassword: 'Temp-Lote-1',
      },
      headers: { Origin: ORIGIN },
    });
    expect(response.status()).toBe(201);
  }
  await page.reload();
  await expect.poll(rows).toBe(10);
  await expect(page.getByText(/^Página 1 de 2 · 1 a 10 de 17$/)).toBeVisible();
  await capture(page, info, 'equipe-paginada');
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByText(/^Página 2 de 2 · 11 a 17 de 17$/)).toBeVisible();
  await expect.poll(rows).toBe(7);
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  await page.getByLabel('Por página').selectOption('30');
  await expect(page.getByText(/^Página 1 de 1 · 1 a 17 de 17$/)).toBeVisible();
  await expect.poll(rows).toBe(17);
});
