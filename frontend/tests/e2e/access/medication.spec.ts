import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Locator, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, isMobile, noHorizontalScroll, reseed, signIn } from './support';

// 017: medicação nas duas molduras (390 e 1440). Contas e dados FICTÍCIOS. O relógio é o real:
// as doses são marcadas para daqui a 3 minutos (perto da meia-noite o fluxo é pulado).

test.beforeEach(() => reseed());

const RESIDENT = 'Maria Fictícia Souza';
const LOSARTANA = 'Losartana potássica 50 mg';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '017-medicacao-residente', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage: true });
}

async function api(page: Page, path: string, data: unknown) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post(path, { headers: { Origin: origin }, data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

const HOUSE = 'America/Sao_Paulo';
const houseDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: HOUSE });

function houseTimeAhead(minutes: number): string | null {
  const now = new Date(Date.now() + minutes * 60_000);
  if (houseDay(now) !== houseDay(new Date())) return null;
  return now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: HOUSE });
}

async function open(page: Page, name: string): Promise<Locator> {
  const row = page.locator('details.md-item').filter({ has: page.locator('.md-nm strong', { hasText: name }) });
  await expect(row).toHaveCount(1);
  if (!(await row.evaluate((node) => (node as HTMLDetailsElement).open))) {
    await row.locator('summary').click();
  }
  return row;
}

async function addTime(page: Page, time: string) {
  await page.locator('#md-f-nt').fill(time);
  await page.getByRole('button', { name: 'Adicionar horário' }).click();
}

test('US1/US3: receita, cadastro, "se necessário", troca de dose e cuidador sem ações', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const time = houseTimeAhead(3);
  test.skip(time === null, 'perto da meia-noite');
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = (await api(page, '/api/residents', { requestId: randomUUID(), data: { name: RESIDENT } }))
    .resident.id as string;
  await page.goto(`/app/residentes/${id}?aba=medicamentos`);
  await expect(page.getByRole('heading', { level: 2, name: 'Medicamentos' })).toBeVisible();

  await page.getByRole('button', { name: 'Adicionar receita' }).first().click();
  const receipt = page.getByRole('dialog', { name: 'Adicionar receita' });
  await receipt
    .locator('input[type=file][accept="image/jpeg,image/png,application/pdf"]')
    .setInputFiles({ name: 'receita-ficticia.png', mimeType: 'image/png', buffer: PNG });
  await receipt.getByLabel(/Médico/).fill('Dr. Paulo Fictício');
  await capture(page, info, '08-adicionar-receita');
  await receipt.getByRole('button', { name: 'Salvar receita' }).click();
  await expect(page.getByText('Receita adicionada.')).toBeVisible();

  await page.getByRole('link', { name: 'Cadastrar medicamento' }).click();
  await page.locator('#md-f-name').fill('Losartana potássica');
  await page.locator('#md-f-strength').fill('50 mg');
  await page.locator('#md-f-dose').fill('1 comprimido');
  await addTime(page, time as string);
  await page.locator('#md-f-prescriptionId').selectOption({ index: 1 });
  await capture(page, info, '05-cadastrar-horarios');
  await page.getByRole('button', { name: 'Cadastrar medicamento' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Medicamentos' })).toBeVisible();

  await page.getByRole('link', { name: 'Cadastrar medicamento' }).click();
  await page.locator('#md-f-name').fill('Dipirona');
  await page.locator('#md-f-strength').fill('500 mg');
  await page.locator('#md-f-dose').fill('1 comprimido');
  await page.locator('.md-kinds label').filter({ hasText: 'Se necessário' }).click();
  await page.locator('#md-f-prnWhen').fill('Febre ou dor');
  await capture(page, info, '06-cadastrar-se-necessario');
  await page.getByRole('button', { name: 'Cadastrar medicamento' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Medicamentos' })).toBeVisible();

  const first = await open(page, LOSARTANA);
  await first.getByRole('link', { name: 'Trocar dose' }).click();
  await page.locator('#md-f-strength').fill('100 mg');
  await page.locator('#md-f-dose').fill('1 comprimido');
  await capture(page, info, '07-trocar-dose');
  await page.getByRole('button', { name: 'Trocar dose' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Medicamentos' })).toBeVisible();
  await open(page, 'Losartana potássica 100 mg');
  await capture(page, info, '01-aba-medicamentos');
  await noHorizontalScroll(page);

  await open(page, LOSARTANA);
  await capture(page, info, '04-substituido');
  await page.getByRole('button', { name: /^Ver receita de/ }).click();
  const viewer = page.getByRole('dialog', { name: 'Receita · Dr. Paulo Fictício' });
  await expect(viewer.getByRole('img', { name: 'Receita de Dr. Paulo Fictício' })).toBeVisible();
  await capture(page, info, '09-ver-receita');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // US4: desativar o agendamento pelo ⋯ e conferir quem desativou.
  const active = await open(page, 'Losartana potássica 100 mg');
  await active.getByRole('button', { name: 'Mais ações de Losartana potássica 100 mg' }).click();
  await page.getByRole('menuitem', { name: 'Desativar agendamento' }).click();
  await page.getByRole('dialog', { name: 'Desativar agendamento?' }).getByRole('button', { name: 'Desativar' }).click();
  await expect(page.getByText('Agendamento desativado.').first()).toBeVisible();
  const off = await open(page, 'Losartana potássica 100 mg');
  await expect(off.getByText(`Desativado por ${ACCOUNTS.gestor.name}`, { exact: false })).toBeVisible();
  await capture(page, info, '15-agendamento-desativado');
  await page.getByRole('link', { name: 'Cadastrar medicamento' }).click();
  await page.getByText('Agendamento na Rotina').click();
  await capture(page, info, '16-cadastrar-agendamento-desativado');
  await page.goto(`/app/residentes/${id}?aba=medicamentos`);

  // O cuidador vê tudo, sem cadastrar, e registra o "se necessário".
  const context = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const carer = await context.newPage();
  await signIn(carer, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(carer).toHaveURL(/\/app\/rotina$/);
  await carer.goto(`/app/residentes/${id}?aba=medicamentos`);
  const prn = await open(carer, 'Dipirona 500 mg');
  await expect(carer.getByRole('link', { name: 'Cadastrar medicamento' })).toHaveCount(0);
  await expect(prn.getByRole('link', { name: 'Editar' })).toHaveCount(0);
  await capture(carer, info, '03-se-necessario-aberto');
  await prn.getByRole('button', { name: 'Registrar dose' }).click();
  const sheet = carer.getByRole('dialog', { name: 'Registrar dose (se necessário)' });
  await sheet.getByLabel(/Motivo e observação/).fill('Temperatura 38,1 °C.');
  await capture(carer, info, '13-registrar-dose-sos');
  await sheet.getByRole('button', { name: 'Registrar dose' }).click();
  await expect(carer.getByText('Dose registrada.')).toBeVisible();
  await expect((await open(carer, 'Dipirona 500 mg')).getByText(/Doses de hoje: 1/)).toBeVisible();

  // Texto a 200%: a aba continua sem rolagem lateral.
  await carer.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await noHorizontalScroll(carer);
  await capture(carer, info, '02-aba-cuidador-200');
  await context.close();
});

test('US2/US5/US6: "Sim" e "Não" na Rotina com o filtro Tipo, correção pela grade', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const time = houseTimeAhead(3);
  test.skip(time === null, 'perto da meia-noite');
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = (await api(page, '/api/residents', { requestId: randomUUID(), data: { name: RESIDENT } }))
    .resident.id as string;
  const base = {
    form: 'comprimido',
    dose: '1 comprimido',
    kind: 'scheduled',
    schedule: { kind: 'daily', times: [time], weekdays: [] },
    inRoutine: true,
    startsOn: houseDay(new Date()),
  };
  const meds = `/api/medication/residents/${id}/medications`;
  await api(page, meds, { requestId: randomUUID(), ...base, name: 'Losartana potássica', strength: '50 mg', route: 'oral' });
  await api(page, meds, { requestId: randomUUID(), ...base, name: 'Metformina', strength: '850 mg', route: 'oral' });
  await api(page, meds, { requestId: randomUUID(), ...base, name: 'Insulina NPH', strength: '100 UI/mL', form: 'injetavel', route: 'subcutanea' });

  const context = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const carer = await context.newPage();
  await signIn(carer, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(carer).toHaveURL(/\/app\/rotina$/);
  if (isMobile(carer)) {
    await carer.getByRole('button', { name: /^Filtros/ }).click();
    const filters = carer.getByRole('dialog', { name: 'Filtros' });
    await filters.getByRole('button', { name: 'Medicamentos' }).click();
    await filters.getByRole('button', { name: /^Ver / }).click();
  } else {
    await carer.getByLabel('Tipo').selectOption('medication');
  }

  const row = (text: string) => carer.locator('tbody tr, li.rtm-it').filter({ hasText: text });
  const act = async (line: Locator, name: string) => {
    await expect(line).toBeVisible();
    // o rótulo falado leva o nome do atendimento depois da ação
    const button = line.getByRole('button', { name: new RegExp(`^${name} ·`) });
    if (isMobile(carer) && !(await button.isVisible())) await line.locator('button.rtm-row').click();
    await button.click();
  };
  // A via restrita mostra o bloqueio, sem os botões.
  const insulin = row('Insulina NPH');
  await expect(insulin).toBeVisible();
  if (isMobile(carer)) await insulin.locator('button.rtm-row').click();
  await expect(insulin.getByText('Só enfermagem ou gestor registram esta dose')).toBeVisible();
  await capture(carer, info, '10-rotina-cuidador');
  await noHorizontalScroll(carer);

  await act(row('Losartana'), 'Administrou');
  const sheet = carer.getByRole('dialog', { name: 'Registrar dose' });
  await expect(sheet.getByRole('button', { name: 'Salvar' })).toBeVisible();
  await capture(carer, info, '12-registrar-dose');
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(carer.getByText('Dose registrada.')).toBeVisible();

  await act(row('Metformina'), 'Não administrou');
  const refused = carer.getByRole('dialog', { name: 'Registrar dose' });
  await refused.getByLabel(/Observação/).fill('Recusou.');
  await refused.getByRole('button', { name: 'Salvar' }).click();
  await expect(refused).toHaveCount(0);
  await expect(row('Metformina')).toContainText('Recusou.');
  await context.close();

  // A gestão corrige pela grade do mês.
  await page.goto(`/app/residentes/${id}?aba=medicamentos`);
  await page.getByRole('link', { name: 'Grade do mês' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Grade do mês' })).toBeVisible();
  const given = page.getByRole('button', { name: new RegExp(`^${LOSARTANA}, .*: Administrado$`) });
  await expect(given).toBeVisible();
  await capture(page, info, '14-grade-do-mes');
  await noHorizontalScroll(page);
  await given.click();
  const detail = page.getByRole('dialog', { name: 'Registro da dose' });
  await detail.getByRole('button', { name: 'Corrigir' }).click();
  const fix = page.getByRole('dialog', { name: 'Corrigir dose' });
  await fix.locator('.md-yn-opt').filter({ hasText: 'Não' }).click();
  await fix.getByLabel(/Observação/).fill('Cuspiu o comprimido.');
  await fix.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^${LOSARTANA}, .*: Não administrado$`) })).toBeVisible();
});