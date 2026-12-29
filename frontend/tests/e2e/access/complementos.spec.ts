import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, isMobile, noHorizontalScroll, openSettings, reseed, signIn } from './support';

// 020: complementos de registro nas duas molduras. Contas e dados FICTÍCIOS. O relógio é o real:
// as doses são marcadas para daqui a 3 minutos (perto da meia-noite o fluxo é pulado).

test.beforeEach(() => reseed());
test.use({ locale: 'pt-BR' }); // horas em 24 h nos campos, como na casa

const RESIDENT = 'Maria Fictícia Souza';
const SHOTS = resolve('..', '.sdd', 'specs', '020-complementos-registro', 'screenshots', 'e2e');

async function capture(page: Page, info: TestInfo, name: string, fullPage = true) {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: resolve(SHOTS, `${name}-${info.project.name}.png`), fullPage });
}

async function api(page: Page, path: string, data: unknown) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post(path, { headers: { Origin: origin }, data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

async function manager(page: Page): Promise<string> {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const body = { requestId: randomUUID(), data: { name: RESIDENT } };
  return (await api(page, '/api/residents', body)).resident.id as string;
}

const HOUSE = 'America/Sao_Paulo';
const houseDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: HOUSE });

function houseTimeAhead(minutes: number): string | null {
  const now = new Date(Date.now() + minutes * 60_000);
  if (houseDay(now) !== houseDay(new Date())) return null;
  return now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: HOUSE });
}

/** SC-008: alvos com menos de 44 px no toque (só abaixo de 768 px). */
async function smallTargets(page: Page, root: string): Promise<string[]> {
  if (!isMobile(page)) return [];
  return page.evaluate((selector) => {
    const found: string[] = [];
    for (const area of document.querySelectorAll(selector)) {
      const nodes = area.querySelectorAll<HTMLElement>('button, select, summary, input:not([type=radio])');
      for (const node of nodes) {
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        if (box.height < 43.5 || box.width < 43.5) {
          const label = (node.getAttribute('aria-label') ?? node.textContent ?? node.tagName).trim();
          found.push(`${node.tagName} "${label.slice(0, 40)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
        }
      }
    }
    return [...new Set(found)];
  }, root);
}

/** Texto a 200% por um instante: sem rolagem lateral, com captura, e volta ao normal. */
async function zoomed(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await capture(page, info, name, false);
  const wide = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('main *'))
      .filter((node) => node.getBoundingClientRect().right > window.innerWidth + 1)
      .slice(0, 8)
      .map((node) => `${node.tagName}.${node.className} ${Math.round(node.getBoundingClientRect().right)}`),
  );
  expect(wide, 'passa da largura').toEqual([]);
  await noHorizontalScroll(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  });
}

const row = (page: Page, text: string) => page.locator('tbody tr, li.rtm-it').filter({ hasText: text });

/** No celular a linha compacta abre ao toque e só então mostra as ações. */
async function act(page: Page, text: string, name: string) {
  const line = row(page, text);
  await expect(line).toBeVisible();
  const button = line.getByRole('button', { name: new RegExp(`^${name} ·`) });
  if (isMobile(page) && !(await button.isVisible())) await line.locator('button.rtm-row').click();
  await button.click();
}

test('US1: insulina de dose variável, "4 UI" e "Não" com motivo', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const time = houseTimeAhead(3);
  test.skip(time === null, 'perto da meia-noite');
  const id = await manager(page);
  await page.goto(`/app/residentes/${id}?aba=medicamentos`);
  await page.getByRole('tabpanel').getByRole('link', { name: 'Cadastrar medicamento' }).click();
  await page.locator('#md-f-name').fill('Insulina regular');
  await page.locator('#md-f-strength').fill('100 UI/mL');
  await page.locator('#md-f-form').selectOption('injetavel');
  await page.locator('#md-f-route').selectOption('subcutanea');
  await page.getByText('Dose variável', { exact: true }).click();
  await page.locator('#md-f-doseUnit').fill('UI');
  await page.locator('#md-f-doseRule').fill('Conforme glicemia, ver tabela da prescrição');
  await page.locator('#md-f-nt').fill(time as string);
  await page.getByRole('button', { name: 'Adicionar horário' }).click();
  await capture(page, info, '01-dose-variavel');
  await page.getByRole('button', { name: 'Cadastrar medicamento' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Medicamentos' })).toBeVisible();
  await api(page, `/api/medication/residents/${id}/medications`, {
    requestId: randomUUID(),
    name: 'Losartana potássica',
    strength: '50 mg',
    form: 'comprimido',
    route: 'oral',
    dose: '1 comprimido',
    kind: 'scheduled',
    schedule: { kind: 'daily', times: [time], weekdays: [] },
    inRoutine: true,
  });

  await page.goto('/app/rotina');
  await act(page, 'Insulina regular', 'Administrou');
  const sheet = page.getByRole('dialog', { name: 'Registrar dose' });
  await sheet.getByLabel(/Dose aplicada/).fill('4');
  await capture(page, info, '02-dose-aplicada', false);
  expect(await smallTargets(page, '.rt-dialog')).toEqual([]);
  await zoomed(page, info, '02-dose-aplicada-200');
  await sheet.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Dose registrada.')).toBeVisible();
  await expect(row(page, 'Insulina regular')).toContainText('4 UI');

  const context = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const carer = await context.newPage();
  await signIn(carer, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(carer).toHaveURL(/\/app\/rotina$/);
  await act(carer, 'Losartana', 'Não administrou');
  const refused = carer.getByRole('dialog', { name: 'Registrar dose' });
  await refused.getByRole('button', { name: 'Em hospital' }).click();
  await refused.getByLabel(/Observação/).fill('Internada desde ontem.');
  await capture(carer, info, '03-nao-administrado', false);
  expect(await smallTargets(carer, '.rt-dialog')).toEqual([]);
  await zoomed(carer, info, '03-nao-administrado-200');
  await refused.getByRole('button', { name: 'Salvar' }).click();
  await expect(refused).toHaveCount(0);
  await expect(row(carer, 'Losartana')).toContainText('Em hospital');
  await context.close();

  // FR-004: os Logs do gestor mostram a dose aplicada e o motivo.
  await page.goto('/app/logs');
  await expect(page.getByRole('main')).toContainText('Dose aplicada: 4 UI');
  await expect(page.getByRole('main')).toContainText('Não administrado · Em hospital');
});

test('US2/US4: registro profissional, plantões, Rotina agrupada e prontuário', at(390, 1440), async ({
  page,
}, info) => {
  const id = await manager(page);
  await openSettings(page, 'Contas');
  await page.getByRole('button', { name: `Ações de ${ACCOUNTS.enfermeira.name}` }).click();
  await page.getByRole('button', { name: 'Registro profissional', exact: true }).click();
  await page.getByLabel('Conselho').selectOption('COREN');
  await page.getByLabel('Número').fill('123456');
  await page.getByLabel('UF').selectOption('MG');
  await capture(page, info, '04-registro-profissional');
  expect(await smallTargets(page, 'form.panel')).toEqual([]);
  await zoomed(page, info, '04-registro-profissional-200');
  await page.locator('form.panel button[type=submit]').click();
  await expect(page.getByText(/COREN 123456 MG/).first()).toBeVisible();

  await api(page, `/api/medication/residents/${id}/medications`, {
    requestId: randomUUID(),
    name: 'Losartana potássica',
    strength: '50 mg',
    form: 'comprimido',
    route: 'oral',
    dose: '1 comprimido',
    kind: 'scheduled',
    schedule: { kind: 'daily', times: ['02:00', '08:00', '20:00'], weekdays: [] },
    inRoutine: true,
  });

  await page.goto('/app/equipe/plantoes');
  await expect(page.getByRole('heading', { level: 1, name: 'Plantões' })).toBeVisible();
  const add = page.getByRole('button', { name: 'Adicionar plantão' });
  await add.click();
  await add.click();
  const names = page.getByLabel('Nome do plantão');
  const starts = page.getByLabel('Início', { exact: true });
  const ends = page.getByLabel('Fim', { exact: true });
  await names.nth(0).fill('Diurno');
  await starts.nth(0).fill('07:00');
  await ends.nth(0).fill('18:00');
  await names.nth(1).fill('Noturno');
  await starts.nth(1).fill('19:00');
  await ends.nth(1).fill('07:00');
  await expect(page.getByText('Das 18:00 às 19:00, nenhum plantão cobre o horário.')).toBeVisible();
  await capture(page, info, '06b-plantoes-buraco');
  await ends.nth(0).fill('19:00');
  await expect(page.getByText('Cobertura completa: 24 horas, sem sobreposição.')).toBeVisible();
  await capture(page, info, '06-plantoes');
  expect(await smallTargets(page, '.cr-shifts')).toEqual([]);
  await zoomed(page, info, '06-plantoes-200');
  await page.getByRole('button', { name: 'Salvar plantões' }).click();
  await expect(page.getByText(/^Plantões salvos/)).toBeVisible();

  // A previsão de amanhã traz a madrugada, que é do plantão que começa hoje.
  await page.goto(`/app/rotina?data=${houseDay(new Date(Date.now() + 86_400_000))}`);
  await expect(page.getByText(/Noturno de \d\d\/\d\d/).first()).toBeVisible();
  await expect(page.getByText(/07:00–19:00/).first()).toBeVisible();
  await capture(page, info, '07-rotina-por-plantao');
  await noHorizontalScroll(page);
  await zoomed(page, info, '07-rotina-por-plantao-200');

  await page.goto('/app/residentes');
  await page.getByLabel('Buscar por nome ou prontuário').fill('1');
  await expect(page.getByText(RESIDENT).first()).toBeVisible();
  await capture(page, info, '08-prontuario-busca');
  await page.goto(`/app/residentes/${id}`);
  await expect(page.locator('.rs-id-fact.is-number')).toContainText('1');
  await capture(page, info, '08-prontuario-perfil');
});

test('US3: admissão, reavaliação, correção e leitura do cuidador', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  const id = await manager(page);
  await page.goto(`/app/residentes/${id}`);
  const fresh = () =>
    isMobile(page)
      ? page.getByRole('button', { name: 'Nova avaliação de enfermagem' })
      : page.getByRole('link', { name: 'Nova avaliação' });
  await fresh().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Avaliação de admissão' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Peso' }).fill('54,8');
  await page.getByRole('textbox', { name: 'Pressão sistólica' }).fill('120');
  await page.getByRole('textbox', { name: 'Pressão diastólica' }).fill('80');
  await capture(page, info, '05b-admissao');
  expect(await smallTargets(page, '.cr-ev')).toEqual([]);
  await zoomed(page, info, '05b-admissao-200');
  await page.getByRole('button', { name: 'Salvar avaliação' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Admissão de / })).toBeVisible();

  await page.goto(`/app/residentes/${id}`);
  await fresh().click();
  await page.getByRole('button', { name: /Igual à anterior ?: Sinais vitais/ }).click();
  await page.getByRole('textbox', { name: 'Peso' }).fill('58');
  await expect(page.getByText('mudou', { exact: true }).first()).toBeVisible();
  await capture(page, info, '05c-reavaliacao');
  await zoomed(page, info, '05c-reavaliacao-200');
  await page.getByRole('button', { name: 'Salvar avaliação' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Reavaliação de / })).toBeVisible();

  await page.getByRole('link', { name: 'Corrigir' }).click();
  await page.getByRole('textbox', { name: 'Peso' }).fill('58,4');
  await page.getByLabel('Motivo da correção (opcional)').fill('Peso digitado errado');
  await capture(page, info, '05d2-correcao');
  await page.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByText('Peso: antes 58 kg, depois 58,4 kg.')).toBeVisible();
  await capture(page, info, '05d-leitura');
  await noHorizontalScroll(page);
  const view = new URL(page.url()).pathname;
  await page.goto(`/app/residentes/${id}`);
  await expect(page.getByRole('heading', { name: /^Avaliações de enfermagem/ })).toBeVisible();
  await capture(page, info, '05a-perfil');

  const context = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  const carer = await context.newPage();
  await signIn(carer, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(carer).toHaveURL(/\/app\/rotina$/);
  await carer.goto(view);
  await expect(carer.getByRole('heading', { level: 1, name: /^Reavaliação de / })).toBeVisible();
  await expect(carer.getByRole('link', { name: 'Corrigir' })).toHaveCount(0);
  await capture(carer, info, '05e-leitura-cuidador');
  await carer.goto(`/app/residentes/${id}`);
  const section = carer.getByRole('heading', { name: /^Avaliações de enfermagem/ });
  await expect(section).toBeVisible();
  await expect(carer.getByRole('button', { name: 'Nova avaliação de enfermagem' })).toHaveCount(0);

  await openSettings(page, 'Perfis de acesso');
  const origin = new URL(page.url()).origin;
  const saved = await page.request.put('/api/residents/visibility', {
    headers: { Origin: origin },
    data: { requestId: randomUUID(), role: 'cuidador', item: 'nursingAssessment', visible: false },
  });
  expect(saved.ok(), await saved.text()).toBe(true);
  await carer.reload();
  await expect(carer.getByRole('heading', { level: 1, name: RESIDENT })).toBeVisible();
  await expect(section).toHaveCount(0);
  await context.close();
});
