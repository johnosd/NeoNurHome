import { expect, test } from '@playwright/test';
import {
  ACCOUNTS,
  at,
  capture,
  chip,
  GENERIC_ERROR,
  home,
  noHorizontalScroll,
  reseed,
  signIn,
  signOut,
  UNAVAILABLE_BASE,
} from './support';

test.beforeEach(() => reseed());

test('FR-001/008/018: entrada, troca obrigatória da senha temporária, área inicial e Sair', at(390, 1440), async ({
  page,
}, info) => {
  await page.goto('/entrar');
  await expect(page.getByRole('heading', { name: 'Acesso da equipe' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Voltar à página institucional' }),
  ).toHaveAttribute('href', '/');
  // 005: o painel de marca só aparece a partir de 800 px (wireframe #login).
  const story = page.getByRole('heading', { name: 'Por perto, em cada cuidado.' });
  if ((page.viewportSize()?.width ?? 0) >= 800) await expect(story).toBeVisible();
  else await expect(story).toBeHidden();
  await capture(page, info, 'entrar');
  await noHorizontalScroll(page);

  await signIn(page, ACCOUNTS.enfermeira.user, ACCOUNTS.enfermeira.password);
  await expect(page).toHaveURL(/\/app\/senha$/);
  await expect(page.getByRole('heading', { name: 'Defina sua senha' })).toBeVisible();
  // Troca pendente: só Sair; sem menu nenhum (009 FR-018).
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sair' })).toBeVisible();
  await capture(page, info, 'senha-obrigatoria');

  // A senha temporária digitada na entrada já vem preenchida (só em memória) e tem olho.
  const currentPassword = page.getByLabel('Senha atual');
  await expect(currentPassword).toHaveValue(ACCOUNTS.enfermeira.password);
  await expect(currentPassword).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Mostrar senha atual' }).click();
  await expect(currentPassword).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ocultar senha atual' }).click();
  await expect(currentPassword).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Mostrar nova senha' }).click();
  await expect(page.getByLabel(/Nova senha/)).toHaveAttribute('type', 'text');
  expect(
    await page.evaluate(() => [
      Object.keys(window.localStorage).length,
      Object.keys(window.sessionStorage).length,
      window.location.href.includes('Temp-E2E'),
    ]),
  ).toEqual([0, 0, false]);
  await page.getByRole('button', { name: 'Ocultar nova senha' }).click();
  await page.getByLabel(/Nova senha/).fill('123');
  await page.getByLabel('Confirmar nova senha').fill('123');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(
    page.getByText('A nova senha precisa ter ao menos 8 caracteres.'),
  ).toBeVisible();
  // 021: senha óbvia é recusada pelo servidor, com o motivo e sem apagar o que foi digitado.
  await page.getByLabel(/Nova senha/).fill('12345678');
  await page.getByLabel('Confirmar nova senha').fill('12345678');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByText('Evite sequências e repetições, como 12345678.')).toBeVisible();
  await expect(page.getByLabel('Confirmar nova senha')).toHaveValue('12345678');
  await page.getByLabel(/Nova senha/).fill('Nova-Senha-E2E-9');
  await page.getByLabel('Confirmar nova senha').fill('Nova-Senha-E2E-9');
  await page.getByRole('button', { name: 'Salvar senha' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(home(page)).toBeVisible();
  await expect(chip(page, 'Ana Enfermeira')).toHaveAccessibleName(/Enfermeiro\(a\)$/);
  // 014: com Cuidados ligado o início mostra o painel de rotinas (e não a busca de residente);
  // Configurações é só do gestor.
  await expect(page.getByRole('heading', { level: 2, name: 'Rotinas' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Localizar residente' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
  await capture(page, info, 'inicio');
  await noHorizontalScroll(page);

  // Cookie de sessão: nome __session, HttpOnly, SameSite Lax e sem validade (de sessão).
  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === '__session');
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe('Lax');
  expect(session?.expires).toBe(-1);

  await signOut(page);
  // "Voltar" depois de Sair nunca mostra tela interna (FR-018).
  await page.goBack();
  await expect(home(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/entrar/);
  // A senha antiga deixou de valer e a nova vale.
  await signIn(page, ACCOUNTS.enfermeira.user, ACCOUNTS.enfermeira.password);
  await expect(page.getByRole('alert')).toHaveText(GENERIC_ERROR);
  await signIn(page, ACCOUNTS.enfermeira.user, 'Nova-Senha-E2E-9');
  await expect(page).toHaveURL(/\/app$/);
});

test('FR-020: troca de conta no mesmo aparelho não deixa rastro da anterior', at(1440), async ({ page }) => {
  await signIn(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(chip(page, 'Caio Cuidador')).toBeVisible();
  await signOut(page);
  await expect(page.locator('body')).not.toContainText('Caio');
  await expect(page.getByLabel('Usuário')).toHaveValue('');

  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(chip(page, 'Gestor de Teste')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Caio');
  const storage = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(storage).toEqual({ local: [], session: [] });
});

test('FR-002/019: /app sem sessão volta para a entrada e, depois de entrar, ao destino', at(1440), async ({
  page,
}) => {
  await page.goto('/app/senha');
  await expect(page).toHaveURL(/\/entrar\?retorno=(?:%2F|\/)app(?:%2F|\/)senha$/);
  await expect(home(page)).toHaveCount(0);
  await page.getByLabel('Usuário').fill(ACCOUNTS.cuidador.user);
  await page.getByLabel('Senha', { exact: true }).fill(ACCOUNTS.cuidador.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/app\/senha$/);
  await expect(page.getByRole('heading', { name: 'Alterar senha' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar' })).toBeVisible();
});

test('FR-019: retorno hostil é ignorado depois da entrada', at(1440), async ({ page }) => {
  await page.goto('/entrar?retorno=https%3A%2F%2Fevil.test%2Fapp');
  await page.getByLabel('Usuário').fill(ACCOUNTS.cuidador.user);
  await page.getByLabel('Senha', { exact: true }).fill(ACCOUNTS.cuidador.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL('/app');
});

test('FR-004: qualquer falha tem a mesma mensagem (inexistente, senha errada, desativada)', at(1440), async ({
  page,
}, info) => {
  const attempts: Array<[string, string]> = [
    ['ninguem.aqui', 'qualquer-senha'],
    [ACCOUNTS.cuidador.user, 'senha-errada-1'],
    [ACCOUNTS.inativa.user, ACCOUNTS.inativa.password],
  ];
  for (const [user, password] of attempts) {
    await signIn(page, user, password);
    const alert = page.getByRole('alert');
    await expect(alert).toHaveText(GENERIC_ERROR);
    await expect(alert).toBeFocused();
    await expect(page).toHaveURL(/\/entrar$/);
  }
  await capture(page, info, 'entrar-erro');
});

test('FR-021: teclado, mostrar senha e texto a 200% sem rolagem horizontal', at(390, 1440), async ({ page }, info) => {
  await page.goto('/entrar');
  await page.getByLabel('Usuário').focus();
  await page.keyboard.type(ACCOUNTS.cuidador.user);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Senha', { exact: true })).toBeFocused();
  await page.keyboard.type(ACCOUNTS.cuidador.password);
  await page.keyboard.press('Tab');
  const toggle = page.getByRole('button', { name: 'Mostrar senha' });
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'text');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await noHorizontalScroll(page);
  const submit = page.getByRole('button', { name: 'Entrar' });
  await submit.scrollIntoViewIfNeeded();
  await expect(submit).toBeInViewport();
  const hide = page.getByRole('button', { name: 'Ocultar senha' });
  for (const control of [page.getByLabel('Usuário'), submit, hide]) {
    const box = await control.boundingBox();
    expect(box && box.height >= 44).toBe(true);
  }
  await capture(page, info, 'entrar-zoom200');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.getByLabel('Senha', { exact: true }).press('Enter');
  // 012 (D-010): o cuidador entra pela Rotina.
  await expect(page).toHaveURL(/\/app\/rotina$/);
});

test('sem banco configurado a entrada informa a indisponibilidade e a landing segue normal', at(1440), async ({
  page,
}, info) => {
  await page.goto(`${UNAVAILABLE_BASE}/entrar`);
  await expect(
    page.getByText('O acesso da equipe ainda não está disponível. Tente mais tarde.'),
  ).toBeVisible();
  await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
  await capture(page, info, 'entrar-indisponivel');
  await page.getByRole('link', { name: 'Voltar ao site', exact: true }).click();
  await expect(page).toHaveURL(`${UNAVAILABLE_BASE}/`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const health = await page.request.get(`${UNAVAILABLE_BASE}/healthz`);
  expect(await health.json()).toEqual({ status: 'ok' });
});

test('o botão "Acesso da equipe" do rodapé leva à entrada', at(1440), async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('button', { name: 'Acesso da equipe' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByRole('heading', { name: 'Acesso da equipe' })).toBeVisible();
});
