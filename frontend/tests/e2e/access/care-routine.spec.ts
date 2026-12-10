import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, isMobile, noHorizontalScroll, reseed, signIn } from './support';

// 012: Rotina nas três larguras (390, 768 e 1440). Contas e dados FICTÍCIOS. O relógio é o real:
// os fluxos de registro usam a atividade pontual "Agora" (não depende da hora); o fluxo com
// associação usa um horário 3 min à frente e é pulado com motivo nos últimos minutos do dia.
// Capturas em .sdd/specs/012-rotina-cuidados/screenshots/e2e/ para conferir com o protótipo.

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '012-rotina-cuidados', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage: true });
}

async function api(page: Page, path: string, data: unknown) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post(path, { headers: { Origin: origin }, data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

async function resident(page: Page, name: string): Promise<string> {
  return (await api(page, '/api/residents', { requestId: randomUUID(), data: { name } })).resident
    .id as string;
}

/** Hora local da casa daqui a `minutes` minutos, ou null se passar da meia-noite. */
function houseTimeAhead(minutes: number): string | null {
  const now = new Date(Date.now() + minutes * 60_000);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  if (now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) !== today) return null;
  return now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

async function enterAs(browser: Browser, who: keyof typeof ACCOUNTS, info: TestInfo) {
  const context = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const page = await context.newPage();
  await signIn(page, ACCOUNTS[who].user, ACCOUNTS[who].password);
  await page.waitForURL(/\/app/);
  return page;
}

/** Inclui uma atividade "Agora" pela tela e devolve o popup já aberto e reservado. */
async function addNow(page: Page, who: string, what: string, title?: string) {
  await page.getByRole('button', { name: 'Incluir atividade' }).click();
  const dialog = page.getByRole('dialog', { name: 'Incluir atividade' });
  await dialog.getByLabel('Residente').selectOption({ label: who });
  await dialog.getByLabel('O que vai ser feito').selectOption({ label: what });
  if (title) await dialog.getByLabel('Título da atividade').fill(title);
  await dialog.getByRole('button', { name: 'Incluir e registrar' }).click();
  return page.getByRole('dialog').filter({ hasText: 'Reservado para você' });
}

const VITALS = ['38,2', '72', '16', '97', '120', '80'];

test('US1/D-010: o cuidador entra pelo login direto na Rotina', at(390, 1440), async ({ page }, info) => {
  await signIn(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(page).toHaveURL(/\/app\/rotina$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Rotina' })).toBeVisible();
  await expect(page.getByText('Nenhum atendimento neste filtro')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Programar cuidado' })).toHaveCount(0);
  await noHorizontalScroll(page);
  await capture(page, info, 'rotina-vazia-cuidador');
});

test('US1–US5/US7: associar, concluir com alerta, corrigir, registros e Logs', at(390), async ({
  page,
}, info) => {
  const time = houseTimeAhead(3);
  test.skip(time === null, 'nos últimos minutos do dia o horário de daqui a 3 min cai amanhã');
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await resident(page, 'Maria Fictícia Souza');
  const templates = await (await page.request.get('/api/care/templates')).json();
  const vitals = templates.templates.find((t: { name: string }) => t.name === 'Sinais vitais');
  await api(page, `/api/care/residents/${id}/assignments`, {
    requestId: randomUUID(),
    templateId: vitals.id,
    schedules: [{ kind: 'daily', times: [time] }],
  });

  await page.goto('/app/rotina');
  const row = page.getByRole('row').filter({ hasText: 'Maria Fictícia Souza' });
  await expect(row).toContainText(time as string);
  await expect(row).toContainText('Pendente');
  await capture(page, info, 'rotina-lista');

  await row.getByRole('button', { name: /^Iniciar ·/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Sinais vitais' });
  const inputs = dialog.locator('input[inputmode]');
  for (const [index, value] of VITALS.entries()) await inputs.nth(index).fill(value);
  await expect(dialog.getByText(/Acima da faixa/)).toBeVisible();
  await capture(page, info, 'popup-registro-alerta');
  await dialog.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.getByText('Atendimento concluído.')).toBeVisible();
  await expect(row).toContainText('Concluído');
  await expect(row).toContainText('Com alerta');

  await row.getByRole('button', { name: /^Ver registro ·/ }).click();
  const view = page.getByRole('dialog', { name: 'Sinais vitais' });
  await expect(view.getByText(/1 parâmetro fora da faixa/)).toBeVisible();
  await view.getByRole('button', { name: 'Corrigir' }).click();
  await page.locator('.rt-dialog input[inputmode]').first().fill('36,2');
  await page.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByText('Correção salva.')).toBeVisible();
  await expect(row).not.toContainText('Com alerta');

  // previsão: amanhã vem dos agendamentos, sem ação
  const select = page.getByLabel('Data');
  const options = await select.locator('option').allTextContents();
  const tomorrow = options.findIndex((text) => text.endsWith('(hoje)')) + 1;
  await select.selectOption({ index: tomorrow });
  await expect(page.getByText('Previsão.', { exact: false })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Maria Fictícia Souza' })).toContainText(
    'Previsto',
  );

  await page.goto(`/app/residentes/${id}?aba=cuidados`);
  await expect(page.getByRole('heading', { name: 'Registros' })).toBeVisible();
  await expect(page.locator('.rt-recs li')).toHaveCount(1);
  await capture(page, info, 'registros-residente');

  await page.goto('/app/logs');
  await expect(page.getByText(/Concluiu o atendimento “Sinais vitais”/).first()).toBeVisible();
  await expect(page.getByText(/Corrigiu o registro do atendimento “Sinais vitais”/).first()).toBeVisible();
});

test('US3/US9: reserva em dois contextos, liberação pela enfermagem e Não realizado', at(390), async ({
  page,
  browser,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  await resident(page, 'João Fictício Lima');

  const caio = await enterAs(browser, 'cuidador', info);
  await expect(caio).toHaveURL(/\/app\/rotina$/);
  const reservedDialog = await addNow(caio, 'João Fictício Lima', 'Glicemia');
  await expect(reservedDialog).toBeVisible();
  await reservedDialog.getByRole('button', { name: /Fechar/ }).click(); // X mantém a reserva

  const bia = await enterAs(browser, 'cuidadora2', info);
  const row = bia.getByRole('row').filter({ hasText: 'João Fictício Lima' });
  // situação em bolinha com o texto completo (Rotina compacta, ad-hoc 2026-12-10)
  await expect(row.getByRole('img', { name: /^Em atendimento: por Caio Cuidador desde/ })).toBeVisible();
  await row.getByRole('button', { name: /^Ver reserva ·/ }).click();
  await expect(bia.getByText('Em atendimento por Caio Cuidador')).toBeVisible();
  await expect(bia.getByRole('button', { name: 'Liberar a reserva' })).toHaveCount(0);
  await capture(bia, info, 'popup-reserva-outra-pessoa');
  await bia.context().close();

  await page.goto('/app/rotina');
  const gestorRow = page.getByRole('row').filter({ hasText: 'João Fictício Lima' });
  await gestorRow.getByRole('button', { name: /^Ver reserva ·/ }).click();
  await page.getByRole('button', { name: 'Liberar a reserva' }).click();
  await expect(page.getByText('Reserva liberada.')).toBeVisible();

  await caio.reload();
  const caioRow = caio.getByRole('row').filter({ hasText: 'João Fictício Lima' });
  await caioRow.getByRole('button', { name: /^Iniciar ·/ }).click();
  await caio.getByRole('button', { name: 'Não realizado' }).click();
  await caio.getByLabel('Outro').check();
  await caio.getByRole('button', { name: 'Confirmar não realizado' }).click();
  await expect(caio.getByText('Em "Outro", descreva o motivo.')).toBeVisible();
  await caio.getByLabel('Dormindo').check();
  await caio.getByRole('button', { name: 'Confirmar não realizado' }).click();
  await expect(caioRow).toContainText('Não realizado');
  await caio.context().close();
});

test('US8/US9: pausa geral e retomada pelo gestor; pontual mais tarde e cancelada', at(1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  await resident(page, 'Lia Fictícia Rocha');
  await page.goto('/app/rotina');

  await page.getByRole('button', { name: 'Incluir atividade' }).click();
  const add = page.getByRole('dialog', { name: 'Incluir atividade' });
  await add.getByLabel('O que vai ser feito').selectOption({ label: 'Atividade livre (escrever o título)' });
  await add.getByLabel('Título da atividade').fill('Acompanhar ao médico');
  await add.getByLabel('Mais tarde').check();
  await add.getByLabel('Horário').fill('23:59');
  await capture(page, info, 'incluir-atividade');
  await add.getByRole('button', { name: 'Incluir na Rotina' }).click();
  const row = page.getByRole('row').filter({ hasText: 'Acompanhar ao médico' });
  await expect(row).toContainText('Pontual');

  await page.getByRole('button', { name: 'Pausar a Rotina' }).click();
  const pause = page.getByRole('dialog', { name: 'Pausar a Rotina de todos?' });
  await pause.getByLabel(/Motivo/).fill('Manutenção do sistema elétrico');
  await pause.getByRole('button', { name: 'Pausar a Rotina' }).click();
  await expect(page.getByText(/Rotina pausada desde/)).toBeVisible();
  await expect(row).toContainText('Pendente'); // a pausa não toca a pontual
  await capture(page, info, 'rotina-pausada');
  await page.getByRole('button', { name: 'Retomar a Rotina' }).click();
  await expect(page.getByText('Rotina retomada.', { exact: false })).toBeVisible();

  await row.getByRole('button', { name: /^Iniciar ·/ }).click();
  await page.getByRole('button', { name: 'Cancelar atividade' }).click();
  await page.getByLabel(/Motivo/).fill('Consulta remarcada');
  await page.getByRole('button', { name: 'Cancelar atividade' }).click();
  await expect(row).toContainText('Cancelado');

  await page.goto('/app/logs');
  await expect(page.getByText('Pausou a Rotina de todos').first()).toBeVisible();
  await expect(page.getByText('Motivo: Manutenção do sistema elétrico').first()).toBeVisible();
});

test('acessibilidade: teclado, foco devolvido, alvos de 44 px e 320 px com texto a 200%', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(page).toHaveURL(/\/app\/rotina$/);
  // O cuidador não cadastra residente: o gestor cria; o cuidador inclui e registra pelo teclado.
  const admin = await page.context().browser()?.newContext();
  if (admin) {
    const gp = await admin.newPage();
    await signIn(gp, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
    await gp.waitForURL(/\/app$/);
    await resident(gp, 'Rui Fictício Alves');
    await admin.close();
  }
  await page.reload();
  const dialog = await addNow(page, 'Rui Fictício Alves', 'Atividade livre (escrever o título)', 'Banho de sol');
  // O registro só abre depois da resposta da inclusão; o foco entra no primeiro campo.
  await expect(dialog.getByLabel(/Observação/)).toBeFocused();
  await page.keyboard.press('Escape'); // fecha mantendo a reserva
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // O foco volta a quem começou o fluxo (no quadro seguinte); só depois seguir pelo teclado.
  await expect(page.getByRole('button', { name: 'Incluir atividade' })).toBeFocused();
  const button = page.getByRole('button', { name: /^Continuar ·/ });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();

  for (const target of await page.locator('.rt button, .rt select').all()) {
    if (!(await target.isVisible())) continue;
    const box = await target.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  if (isMobile(page)) {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await expect(page.getByRole('heading', { level: 1, name: 'Rotina' })).toBeVisible();
    await noHorizontalScroll(page);
    await capture(page, info, 'rotina-320-texto-200');
  }
});
