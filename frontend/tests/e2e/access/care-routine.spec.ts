import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Browser, expect, type Locator, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, isMobile, noHorizontalScroll, reseed, signIn } from './support';

// 012: Rotina nas três larguras (390, 768 e 1440). Contas e dados FICTÍCIOS. O relógio é o real:
// os fluxos de registro usam a atividade pontual "Agora" (não depende da hora); o fluxo com
// associação usa um horário 3 min à frente e é pulado com motivo nos últimos minutos do dia.
// Capturas em .sdd/specs/012-rotina-cuidados/screenshots/e2e/ para conferir com o protótipo.

test.beforeEach(() => reseed());

async function capture(
  page: Page,
  info: TestInfo,
  name: string,
  feature = '012-rotina-cuidados',
  fullPage = true,
) {
  const dir = resolve('..', '.sdd', 'specs', feature, 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage });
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
/** No celular a bolinha "+" abre a folha "Registrar" (materiais ligados no E2E); no PC, o botão. */
const ADD_FAB = 'Registrar material ou incluir atividade';
async function openAdd(page: Page) {
  if (isMobile(page)) {
    await page.getByRole('button', { name: ADD_FAB, exact: true }).click();
    await page.getByRole('dialog', { name: 'Registrar' }).getByRole('button', { name: /^Incluir atividade/ }).click();
  } else {
    await page.getByRole('button', { name: 'Incluir atividade', exact: true }).click();
  }
}

async function addNow(page: Page, who: string, what: string, title?: string) {
  await openAdd(page);
  const dialog = page.getByRole('dialog', { name: 'Incluir atividade' });
  await dialog.getByLabel('Residente').selectOption({ label: who });
  await dialog.getByLabel('O que vai ser feito').selectOption({ label: what });
  if (title) await dialog.getByLabel('Título da atividade').fill(title);
  await dialog.getByRole('button', { name: 'Incluir e registrar' }).click();
  return page.getByRole('dialog').filter({ hasText: 'Reservado para você' });
}

const VITALS = ['38,2', '72', '16', '97', '120', '80'];

/** O atendimento na lista: linha da tabela no PC, cartão no celular (protótipo rotina-celular). */
const item = (page: Page, text: string) =>
  page
    .locator('tbody tr, li.rtm-it')
    // no celular a linha mostra só o primeiro e o segundo nome do residente
    .filter({ hasText: isMobile(page) ? text.split(' ').slice(0, 2).join(' ') : text });
/** No celular a linha compacta abre ao toque e só então mostra as ações (rotina-celular-v2). */
async function act(row: Locator, name: RegExp) {
  const toggle = row.locator('button.rtm-row');
  const action = row.getByRole('button', { name });
  await expect(row).toBeVisible(); // a lista pode ainda estar carregando
  if ((await toggle.count()) === 0) {
    await action.click();
    return;
  }
  // abre a linha e toca na ação; se a lista recarregar e a linha fechar, abre de novo
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    // a ação aberta no fim da tela pode ficar sob o ＋ flutuante: leva ao meio antes de tocar
    await action.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await action.click({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
}
/** No celular o alerta de faixa aparece como a etiqueta "Fora da faixa". */
const alertText = (page: Page) => (isMobile(page) ? 'Fora da faixa' : 'Com alerta');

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
  const row = item(page, 'Maria Fictícia Souza');
  await expect(row).toContainText(time as string);
  await expect(row).toContainText('Pendente');
  await capture(page, info, 'rotina-lista');

  await act(row, /^Iniciar ·/);
  const dialog = page.getByRole('dialog', { name: 'Sinais vitais' });
  const inputs = dialog.locator('input[inputmode]');
  for (const [index, value] of VITALS.entries()) await inputs.nth(index).fill(value);
  await expect(dialog.getByText(/Acima da faixa/)).toBeVisible();
  await capture(page, info, 'popup-registro-alerta');
  if (isMobile(page)) {
    await dialog.getByRole('button', { name: 'Salvar e concluir' }).click();
    await expect(page.getByText('Registro concluído')).toBeVisible();
    await capture(page, info, 'registro-concluido');
    await page.getByRole('button', { name: 'Voltar à rotina' }).click();
  } else {
    await dialog.getByRole('button', { name: 'Concluir' }).click();
  }
  await expect(page.getByText('Atendimento concluído.')).toBeVisible();
  await expect(row).toContainText('Concluído');
  await expect(row).toContainText(alertText(page));

  await act(row, /^Ver registro ·/);
  const view = page.getByRole('dialog', { name: 'Sinais vitais' });
  await expect(view.getByText(/1 parâmetro fora da faixa/)).toBeVisible();
  await view.getByRole('button', { name: 'Corrigir' }).click();
  await page.locator('.rt-dialog input[inputmode]').first().fill('36,2');
  await page.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByText('Correção salva.')).toBeVisible();
  await expect(row).not.toContainText(alertText(page));

  // previsão: amanhã vem dos agendamentos, sem ação
  const select = page.getByLabel('Data');
  const options = await select.locator('option').allTextContents();
  const tomorrow = options.findIndex((text) => text.endsWith('(hoje)')) + 1;
  await select.selectOption({ index: tomorrow });
  await expect(page.getByText('Previsão.', { exact: false })).toBeVisible();
  await expect(item(page, 'Maria Fictícia Souza')).toContainText(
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
  // A reserva só vale com o popup aberto (ajuste de 2026-12-10): Caio fica com ele aberto.

  const bia = await enterAs(browser, 'cuidadora2', info);
  const row = item(bia, 'João Fictício Lima');
  if (isMobile(bia)) {
    await expect(row).toContainText('Atendendo'); // linha compacta do celular
    await expect(row).toContainText('com Caio');
  } else {
    // situação em bolinha com o texto completo (Rotina compacta, ad-hoc 2026-12-10)
    await expect(row.getByRole('img', { name: /^Em atendimento: por Caio Cuidador desde/ })).toBeVisible();
  }
  await act(row, /^Ver reserva ·/);
  await expect(bia.getByText('Em atendimento por Caio Cuidador')).toBeVisible();
  await expect(bia.getByRole('button', { name: 'Liberar a reserva' })).toHaveCount(0);
  await capture(bia, info, 'popup-reserva-outra-pessoa');
  await bia.context().close();

  await page.goto('/app/rotina');
  const gestorRow = item(page, 'João Fictício Lima');
  await act(gestorRow, /^Ver reserva ·/);
  await page.getByRole('button', { name: 'Liberar a reserva' }).click();
  await expect(page.getByText('Reserva liberada.')).toBeVisible();

  await caio.reload();
  const caioRow = item(caio, 'João Fictício Lima');
  await act(caioRow, /^Iniciar ·/);
  const mobile = isMobile(caio);
  const confirm = mobile ? 'Salvar como não realizada' : 'Confirmar não realizado';
  await caio
    .getByRole('dialog')
    .getByRole('button', { name: mobile ? 'Não realizada' : 'Não realizado', exact: true })
    .click();
  await caio.getByLabel('Outro').check();
  await caio.getByRole('button', { name: confirm }).click();
  await expect(caio.getByText('Em "Outro", descreva o motivo.')).toBeVisible();
  await caio.getByLabel('Dormindo').check();
  await caio.getByRole('button', { name: confirm }).click();
  if (mobile) {
    await expect(caio.getByText('Registrado como não realizado', { exact: true })).toBeVisible();
    await caio.getByRole('button', { name: 'Voltar à rotina' }).click();
  }
  await expect(caioRow).toContainText(mobile ? 'Não feito' : 'Não realizado');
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
  const row = item(page, 'Acompanhar ao médico');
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

  await act(row, /^Iniciar ·/);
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
  await page.keyboard.press('Escape'); // fecha e libera o horário na hora
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Horário liberado.')).toBeVisible();
  // O foco volta a quem começou o fluxo (no quadro seguinte); só depois seguir pelo teclado.
  await expect(
    page.getByRole('button', { name: isMobile(page) ? ADD_FAB : 'Incluir atividade', exact: true }),
  ).toBeFocused();
  if (isMobile(page)) {
    // linha compacta: Enter abre as ações, só pelo teclado
    const toggle = page.locator('button.rtm-row').first();
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  const button = page.getByRole('button', { name: /^Iniciar ·/ });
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

// Correções de 2026-12-10 (.sdd/bugs/revisao-rotina-reserva-registro-leitura): o que o jsdom não vê.
test('celular: horário legível na linha atrasada aberta e aviso quando a data não carrega', at(390), async ({
  page,
}) => {
  const started = houseTimeAhead(-35);
  test.skip(started === null, 'na primeira meia hora do dia ainda não há atrasado de hoje');
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await resident(page, 'Nina Fictícia Reis');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  await api(page, '/api/care/tasks', {
    requestId: randomUUID(),
    residentId: id,
    title: 'Banho de sol',
    when: { date: today, time: started },
  });
  await page.goto('/app/rotina');
  const line = page.getByRole('button', { name: /Banho de sol · Nina Fictícia Reis · .* · Atrasado · Pontual/ });
  await line.click();
  await expect(line).toHaveAttribute('aria-expanded', 'true');
  await expect(line.locator('time')).toHaveCSS('color', 'rgb(255, 255, 255)');

  const select = page.getByLabel('Data');
  await page.route('**/api/care/routine?date=*', (route) => route.abort());
  await select.selectOption({ index: 6 }); // ontem
  await expect(page.getByRole('alert')).toContainText('Não foi possível carregar a Rotina de');
  await expect(select).toHaveValue(today);
  await noHorizontalScroll(page);
  await page.unroute('**/api/care/routine?date=*');
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(select).not.toHaveValue(today);
});

// FR-045 num dia futuro (protótipo .docs/prototipos/rotina-cancelar-pontual/).
test('US9: quem incluiu cancela a pontual de amanhã; outro cuidador só vê os detalhes', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await resident(page, 'João Fictício Lima');
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });
  const caio = await enterAs(browser, 'cuidador', info);
  await expect(caio).toHaveURL(/\/app\/rotina$/);
  await api(caio, '/api/care/tasks', {
    requestId: randomUUID(),
    residentId: id,
    title: 'Acompanhar ao médico',
    when: { date: tomorrow, time: '09:00' },
  });

  const bia = await enterAs(browser, 'cuidadora2', info);
  await bia.getByLabel('Data').selectOption(tomorrow);
  await act(item(bia, 'João Fictício Lima'), /^Ver detalhes ·/);
  await expect(bia.getByText(/Para cancelar, fale com quem incluiu/)).toBeVisible();
  await expect(bia.getByRole('button', { name: 'Cancelar atividade' })).toHaveCount(0);
  await bia.context().close();

  await caio.getByLabel('Data').selectOption(tomorrow);
  const row = item(caio, 'João Fictício Lima');
  await act(row, /^Ver detalhes ·/);
  await expect(caio.getByText('O registro só abre no dia do atendimento.')).toBeVisible();
  await capture(caio, info, 'pontual-futura-detalhes', '012-rotina-cuidados', false);
  await caio.getByRole('button', { name: 'Cancelar atividade' }).click();
  await caio.getByLabel(/Motivo/).fill('Consulta remarcada');
  await noHorizontalScroll(caio);
  await caio.getByRole('button', { name: 'Cancelar atividade' }).click();
  await expect(caio.getByText('Atividade cancelada.')).toBeVisible();
  await expect(row).toContainText('Cancelado');
  await expect(caio.getByLabel('Data')).toHaveValue(tomorrow); // continua no dia visto
  await expect(row.getByRole('button', { name: /^Ver detalhes ·/ })).toBeFocused();
  await capture(caio, info, 'pontual-futura-cancelada', '012-rotina-cuidados', false);
  await caio.context().close();
});

// 013: observação só deste horário (protótipo .docs/prototipos/rotina-compacta/, capturas 05 a 09).
test('013: o gestor troca a observação de um horário; o cuidador só lê; Logs com antes e depois', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const time = houseTimeAhead(60);
  test.skip(time === null, 'na última hora do dia o horário de daqui a 1 h cai amanhã');
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await resident(page, 'Rui Fictício Prado');
  const templates = await (await page.request.get('/api/care/templates')).json();
  const vitals = templates.templates.find((t: { name: string }) => t.name === 'Sinais vitais');
  await api(page, `/api/care/residents/${id}/assignments`, {
    requestId: randomUUID(),
    templateId: vitals.id,
    notes: 'Aferir sentado.',
    schedules: [{ kind: 'daily', times: [time] }],
  });

  await page.goto('/app/rotina');
  const row = item(page, 'Rui Fictício Prado');
  await expect(row).toContainText('Observações');
  await act(row, /^Iniciar ·/);
  const dialog = page.getByRole('dialog', { name: 'Sinais vitais' });
  await expect(dialog.getByRole('note')).toContainText('Observações do cuidado');
  await dialog.getByRole('button', { name: 'Editar a observação deste horário' }).click();
  const field = dialog.getByLabel(/Observação só deste horário/);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Aferir sentado.');
  await field.fill('Hoje aferir deitado: pressão baixa de manhã.');
  await capture(page, info, 'editando-observacao', '013-observacao-por-horario', false);
  await dialog.getByRole('button', { name: 'Salvar observação' }).click();
  const note = dialog.getByRole('note');
  await expect(note).toContainText('Observação deste horário');
  await expect(note).toContainText('Hoje aferir deitado: pressão baixa de manhã.');
  await expect(note).toContainText('substitui a observação do cuidado');
  await expect(dialog.getByRole('button', { name: 'Editar a observação deste horário' })).toBeFocused();
  await capture(page, info, 'observacao-deste-horario', '013-observacao-por-horario', false);
  if (isMobile(page)) {
    // SC-005: o editor a 320 px com texto a 200%, sem rolagem lateral
    await page.setViewportSize({ width: 320, height: 720 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    // só pelo teclado: o foco já está em "Editar" depois de salvar
    await page.keyboard.press('Enter');
    await expect(dialog.getByLabel(/Observação só deste horário/)).toBeFocused();
    await noHorizontalScroll(page);
    await capture(page, info, 'editor-320-texto-200', '013-observacao-por-horario', false);
    await page.keyboard.press('Escape'); // fecha só o editor
    await expect(dialog.getByRole('button', { name: 'Editar a observação deste horário' })).toBeFocused();
  }
  await page.keyboard.press('Escape'); // fechar libera o horário na hora
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const caio = await enterAs(browser, 'cuidador', info);
  const caioRow = item(caio, 'Rui Fictício Prado');
  await act(caioRow, /^Iniciar ·/);
  const seen = caio.getByRole('dialog', { name: 'Sinais vitais' });
  await expect(seen.getByRole('note')).toContainText('Hoje aferir deitado: pressão baixa de manhã.');
  await expect(seen.getByRole('button', { name: /Editar/ })).toHaveCount(0);
  await capture(caio, info, 'cuidador-so-le', '013-observacao-por-horario', false);
  await caio.context().close();

  await page.goto('/app/logs');
  await expect(
    page.getByText('Alterou a observação deste horário do atendimento “Sinais vitais”').first(),
  ).toBeVisible();
  await expect(page.getByText('Depois: “Hoje aferir deitado: pressão baixa de manhã.”').first()).toBeVisible();
  await expect(page.getByText(new RegExp(`^Atendimento: .* às ${time}$`)).first()).toBeVisible();
});

test('014: Visão geral com o painel de rotinas, sem "Localizar residente", números e gráfico fechando', at(390, 1440), async ({
  page,
}, info) => {
  const time = houseTimeAhead(60);
  test.skip(time === null, 'na última hora do dia o horário de daqui a 1 h cai amanhã');
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await resident(page, 'Rui Fictício Prado');
  const templates = await (await page.request.get('/api/care/templates')).json();
  const vitals = templates.templates.find((t: { name: string }) => t.name === 'Sinais vitais');
  await api(page, `/api/care/residents/${id}/assignments`, {
    requestId: randomUUID(),
    templateId: vitals.id,
    schedules: [{ kind: 'daily', times: [time] }],
  });

  await page.goto('/app');
  await expect(page.getByRole('heading', { level: 2, name: 'Rotinas' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Localizar residente' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Cadastrar residente' })).toBeVisible();
  await expect(page.getByText('Residentes ativos')).toBeVisible();

  const number = (name: string) => page.getByRole('button', { name: new RegExp(`${name}$`) });
  await expect(number('Abertas')).toContainText('1');
  for (const name of ['Feitas', 'Em atraso', 'Não realizadas']) {
    await expect(number(name)).toContainText('0');
  }
  await expect(page.getByText('Sem atrasos')).toBeVisible();

  // SC-003: os quatro números somam o mesmo total que as colunas do gráfico
  const columns = page.getByRole('group', { name: 'Rotinas por hora' }).getByRole('button');
  const sums = await columns.evaluateAll((nodes) =>
    nodes.map((node) =>
      [...(node.getAttribute('aria-label') ?? '').matchAll(/(\d+) /g)].reduce(
        (total, hit) => total + Number(hit[1]),
        0,
      ),
    ),
  );
  expect(sums.reduce((a, b) => a + b, 0)).toBe(1);

  // layout: 2×2 no celular, uma faixa com o gráfico ao lado no PC; nunca rolagem lateral
  const [feitas, abertas, atraso] = await Promise.all(
    ['Feitas', 'Abertas', 'Em atraso'].map((name) => number(name).boundingBox()),
  );
  if (isMobile(page)) {
    expect(Math.abs((feitas?.y ?? 0) - (abertas?.y ?? 1))).toBeLessThan(2);
    expect((atraso?.y ?? 0) > (feitas?.y ?? 0) + 40).toBe(true);
  } else {
    expect(Math.abs((feitas?.y ?? 0) - (atraso?.y ?? 1))).toBeLessThan(2);
    const chart = await page.getByRole('group', { name: 'Rotinas por hora' }).boundingBox();
    expect((chart?.x ?? 0) > (atraso?.x ?? 0)).toBe(true);
  }
  await noHorizontalScroll(page);
  // SC-004: estado normal (sem pausa nem aviso de ontem) cabe em ~300 px (PC) e ~450 px (celular)
  const card = await page.locator('section.rp').boundingBox();
  expect(card?.height ?? 9999).toBeLessThanOrEqual(isMobile(page) ? 470 : 330);
  await capture(page, info, 'visao-geral-painel', '014-painel-rotinas-visao-geral', false);

  await columns.nth(Math.max(0, Number(time?.slice(0, 2)) - 6)).click();
  await expect(page.getByRole('status').filter({ hasText: /^\d+h: / })).toBeVisible();
  await page.getByRole('link', { name: 'Abrir a Rotina' }).click();
  await expect(page).toHaveURL(/\/app\/rotina\?data=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Rotina' })).toBeVisible();
});
