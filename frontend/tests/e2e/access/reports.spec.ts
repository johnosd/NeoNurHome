import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import {
  ACCOUNTS,
  at,
  isMobile,
  noHorizontalScroll,
  openMore,
  reseed,
  signIn,
  signInCaregiver,
} from './support';

// 019: relatório do residente nas duas molduras (390 e 1440). Contas e dados FICTÍCIOS.
// Jornada 1: aba do perfil → "Este mês" → PDF → Logs. Jornada 2: menu → busca → prévia; o
// cuidador vê "Relatórios" indisponível e o servidor o recusa.

test.beforeEach(() => reseed());

const RESIDENT = 'Maria Fictícia Souza';
const SHOTS = resolve('..', '.sdd', 'specs', '019-historico-pdf-residente', 'screenshots', 'e2e');

async function capture(page: Page, info: TestInfo, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: resolve(SHOTS, `${name}-${info.project.name}.png`), fullPage: true });
}

/** Texto a 200% por um instante: sem rolagem lateral, com captura, e volta ao normal. */
async function zoomed(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await noHorizontalScroll(page);
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: resolve(SHOTS, `${name}-${info.project.name}.png`) });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  });
}

async function api(page: Page, path: string, data: unknown) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post(path, { headers: { Origin: origin }, data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

/** Residente com um cuidado, um medicamento e um material usado hoje. */
async function seedResident(page: Page): Promise<string> {
  const id = (await api(page, '/api/residents', { requestId: randomUUID(), data: { name: RESIDENT } }))
    .resident.id as string;
  const { templates } = await (await page.request.get('/api/care/templates')).json();
  const vitals = templates.find((item: { name: string }) => item.name === 'Sinais vitais');
  await api(page, `/api/care/residents/${id}/assignments`, {
    requestId: randomUUID(),
    templateId: vitals.id,
    schedules: [{ kind: 'daily', times: ['23:55'] }],
  });
  await api(page, `/api/medication/residents/${id}/medications`, {
    requestId: randomUUID(),
    name: 'Losartana potássica',
    strength: '50 mg',
    form: 'comprimido',
    route: 'oral',
    dose: '1 comprimido',
    kind: 'scheduled',
    schedule: { kind: 'daily', times: ['23:55'] },
  });
  const { item } = await api(page, '/api/supplies/items', {
    requestId: randomUUID(),
    name: 'Fralda geriátrica G',
    category: 'Fraldas',
    unit: 'unidade',
    priceCents: 260,
  });
  await api(page, `/api/supplies/residents/${id}/uses`, { requestId: randomUUID(), itemId: item.id });
  return id;
}

test('US1/US3/US5: aba do perfil, prévia, PDF e Logs (gestor)', at(390, 1440), async ({ page }, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await seedResident(page);

  await page.goto(`/app/residentes/${id}`);
  await page.getByRole('tab', { name: 'Relatório' }).click();
  await expect(page).toHaveURL(/aba=relatorio$/);
  await expect(page.getByRole('heading', { level: 3, name: 'Destaques do período' })).toBeVisible();
  await capture(page, info, '01-aba-relatorio');
  await page.getByRole('button', { name: 'Este mês' }).click();
  await expect(page.locator('.rpt-preview-head span')).toContainText(/^01\//);
  await expect(page.getByRole('heading', { level: 3, name: 'Autores dos registros' })).toBeVisible();
  await expect(page.locator('.rpt-doc')).toContainText('Fralda geriátrica G');
  await expect(page.locator('.rpt-doc')).not.toContainText('R$');
  await noHorizontalScroll(page);
  await capture(page, info, '05-este-mes');
  await zoomed(page, info, '05-este-mes-200');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar PDF' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    /^relatorio-1-maria-ficticia-souza-\d{4}-\d{2}-01-\d{4}-\d{2}-\d{2}\.pdf$/,
  );
  const path = info.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  expect(readFileSync(path).subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByLabel('De', { exact: true }).fill('2020-01-01');
  await expect(page.getByRole('alert')).toContainText('no máximo 93 dias');
  await expect(page.getByRole('button', { name: 'Baixar PDF' })).toBeDisabled();
  await capture(page, info, '06-periodo-invalido');

  await page.goto('/app/logs?tipo=relatorios');
  await expect(page.getByText('Gerou o relatório em PDF').first()).toBeVisible();
  await expect(page.getByText(/Blocos: todos/).first()).toBeVisible();
  await capture(page, info, '12-logs');
});

test('US4/US5: menu e busca; o cuidador não tem o relatório', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await seedResident(page);

  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Relatórios' }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Relatórios' })
      .click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Relatórios' })).toBeVisible();
  await page.getByLabel('Residente', { exact: true }).fill('ficticia');
  await expect(page.getByRole('button', { name: /Maria Fictícia Souza/ })).toBeVisible();
  await capture(page, info, '02-busca');
  await page.getByRole('button', { name: /Maria Fictícia Souza/ }).click();
  await expect(page).toHaveURL(new RegExp(`residente=${id}$`));
  await expect(page.getByRole('heading', { level: 3, name: 'Destaques do período' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, '03-residente-escolhido');
  await zoomed(page, info, '03-residente-escolhido-200');

  const other = await browser.newPage({ viewport: page.viewportSize() ?? undefined });
  await signInCaregiver(other, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await other.goto(`/app/residentes/${id}?aba=relatorio`);
  await expect(other.getByRole('tab', { name: 'Cadastro' })).toBeVisible();
  await expect(other.getByRole('tab', { name: 'Relatório' })).toHaveCount(0);
  const scope = isMobile(other)
    ? await openMore(other)
    : other.getByRole('navigation', { name: 'Navegação principal' });
  await expect(scope.getByText('Relatórios', { exact: true })).toBeVisible();
  await expect(scope.getByRole('link', { name: 'Relatórios' })).toHaveCount(0);
  const refused = await other.request.get(`/api/reports/residents/${id}?from=2026-01-01&to=2026-01-01`);
  expect(refused.status()).toBe(403);
  await capture(other, info, '10-cuidador');
  await other.close();
});
