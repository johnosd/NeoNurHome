import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Locator, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, isMobile, noHorizontalScroll, openMore, reseed, signIn, signInCaregiver, signOut } from './support';

// 011: associação e agendamento de cuidados no perfil do residente, nas três larguras (390, 768 e
// 1440). Contas e dados FICTÍCIOS. Capturas em .sdd/specs/011-associacao-cuidados/screenshots/e2e/.

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string, fullPage = true) {
  const dir = resolve('..', '.sdd', 'specs', '011-associacao-cuidados', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage });
}

async function createResident(page: Page, name: string): Promise<string> {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post('/api/residents', {
    headers: { Origin: origin },
    data: { requestId: randomUUID(), data: { name } },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).resident.id as string;
}

/** A linha (details) de um cuidado na seção do perfil, aberta. */
async function careRow(page: Page, name: string): Promise<Locator> {
  const row = page.locator('details.care-ra').filter({
    has: page.locator('.care-ra-title', { hasText: name }),
  });
  await expect(row).toHaveCount(1);
  if (!(await row.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await row.locator('summary').click();
  }
  return row;
}

async function addTime(page: Page, index: number, time: string) {
  await page.getByLabel('Novo horário').nth(index).fill(time);
  await page.getByRole('button', { name: 'Adicionar horário' }).nth(index).click();
}

async function rowAction(page: Page, row: Locator, name: string, label: string) {
  await row.getByRole('button', { name: `Mais ações de ${name}` }).click();
  await page.getByRole('button', { name: label, exact: true }).click();
}

test('US1/US2/US4: gestor associa com 3 agendamentos, confere, pausa, retoma, encerra e reabre', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await createResident(page, 'Maria Fictícia Souza');
  await page.goto(`/app/residentes/${id}`);

  // Abas aprovadas: o perfil abre em Cadastro; a aba Cuidados mostra o estado vazio.
  await expect(page.getByRole('tab', { name: 'Cadastro' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: /Cuidados/ }).click();
  await expect(page).toHaveURL(/\?aba=cuidados$/);
  const empty = page.getByText('Nenhum cuidado associado');
  await expect(empty).toBeVisible();
  await capture(page, info, '01-perfil-sem-cuidados');
  await page.getByRole('tabpanel').getByRole('link', { name: 'Associar cuidado' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}/cuidados/novo$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Associar cuidado' })).toBeVisible();
  if (isMobile(page)) {
    await expect(page.getByRole('navigation', { name: 'Navegação no celular' })).toHaveCount(0);
  }
  // Escolher troca a lista pelo cuidado escolhido: clique, não `check` (o rádio sai da tela).
  await page.getByRole('radio', { name: /^Sinais vitais/ }).click();

  // Agendamento 1: todos os dias às 07:00 e 14:00.
  await addTime(page, 0, '14:00');
  await addTime(page, 0, '07:00');
  // Agendamento 2: segunda e terça às 08:00.
  await page.getByRole('button', { name: 'Adicionar agendamento' }).click();
  await page.getByRole('button', { name: 'Segunda' }).nth(0).click();
  await page.getByRole('button', { name: 'Terça' }).nth(0).click();
  await addTime(page, 1, '08:00');
  // Agendamento 3: sexta às 20:00 e 07:00 (o 07:00 coincide com o diário).
  await page.getByRole('button', { name: 'Adicionar agendamento' }).click();
  await page.getByRole('button', { name: 'Sexta' }).nth(1).click();
  await addTime(page, 2, '20:00');
  await addTime(page, 2, '07:00');

  const check = page.getByRole('complementary', { name: 'Conferir antes de salvar' });
  await expect(check).toContainText(
    'Todos os dias às 07:00 e 14:00 · Segunda e terça às 08:00 · Sexta às 07:00 e 20:00',
  );
  await expect(check).toContainText('O horário 07:00 aparece em dois agendamentos');
  await expect(check.locator('.care-next-item')).toHaveCount(5);
  await noHorizontalScroll(page);
  await capture(page, info, '02-associar-3-agendamentos');
  await page.getByRole('button', { name: 'Associar cuidado' }).click();

  // De volta ao perfil, com a confirmação anunciada e o cuidado ativo.
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}\\?aba=cuidados$`));
  await expect(page.getByText('Sinais vitais: cuidado associado a Maria Fictícia Souza.')).toBeVisible();
  const row = await careRow(page, 'Sinais vitais');
  await expect(row.locator('.care-stp')).toHaveText('Ativo');
  await expect(row.locator('.care-sched-item')).toHaveCount(3);
  await expect(row.locator('.care-next-item')).toHaveCount(5);
  await noHorizontalScroll(page);
  await capture(page, info, '03-perfil-com-cuidado');

  // Pausar sem data, retomar, encerrar e reabrir.
  await rowAction(page, row, 'Sinais vitais', 'Pausar');
  const pause = page.getByRole('dialog', { name: 'Pausar Sinais vitais' });
  await expect(pause.getByLabel(/Retomar em/)).toBeFocused();
  await capture(page, info, '04-pausar', false);
  await pause.getByRole('button', { name: 'Pausar' }).click();
  await expect(page.getByText('Sinais vitais: pausado.')).toBeVisible();
  const paused = await careRow(page, 'Sinais vitais');
  await expect(paused.locator('.care-stp')).toHaveText('Pausado');
  await expect(paused.locator('.care-next-item')).toHaveCount(0);

  await rowAction(page, paused, 'Sinais vitais', 'Retomar agora');
  await expect(page.getByText('Sinais vitais: retomado.')).toBeVisible();
  const resumed = await careRow(page, 'Sinais vitais');
  await rowAction(page, resumed, 'Sinais vitais', 'Encerrar');
  await page.getByRole('dialog').getByRole('button', { name: 'Encerrar hoje' }).click();
  await expect(page.getByRole('heading', { name: 'Encerrados (1)' })).toBeVisible();
  const ended = await careRow(page, 'Sinais vitais');
  await rowAction(page, ended, 'Sinais vitais', 'Reabrir');
  await expect(page.getByText('Sinais vitais: reaberto.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Encerrados (1)' })).toHaveCount(0);

  // Editar: vale daqui para frente; muda o horário do diário.
  const again = await careRow(page, 'Sinais vitais');
  await again.getByRole('link', { name: 'Editar Sinais vitais' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editar cuidado' })).toBeVisible();
  await page.getByRole('button', { name: 'Remover 14:00' }).click();
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Sinais vitais: alterações salvas. Valem a partir de agora.')).toBeVisible();

  // Catálogo: "usado por 1 residente" e a exclusão recusada com orientação de desativar.
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Cuidados' }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Cuidados' })
      .click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Cuidados' })).toBeVisible();
  await page.getByLabel('Buscar cuidado').fill('Sinais vitais');
  const catalogRow = page.locator('details.care-acc').first();
  await catalogRow.locator('summary').click();
  await expect(catalogRow.getByText('Usado por 1 residente')).toBeVisible();
  await catalogRow.getByRole('button', { name: 'Mais ações de Sinais vitais' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Não é possível excluir' })).toBeVisible();
  await capture(page, info, '05-catalogo-exclusao-recusada', false);
  await page.getByRole('button', { name: 'Fechar' }).click();

  // Logs: o gestor vê os eventos com o residente.
  await page.goto('/app/logs?tipo=cuidados');
  await expect(page.getByText('Associou o cuidado “Sinais vitais”').first()).toBeVisible();
  await expect(page.getByText('Pausou o cuidado “Sinais vitais”').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Maria Fictícia Souza' }).first()).toBeVisible();
  await capture(page, info, '06-logs');
});

test('US3: cuidador vê os cuidados e os horários, sem nenhuma ação de alteração', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await createResident(page, 'João Fictício');
  const origin = new URL(page.url()).origin;
  const templates = (await (await page.request.get('/api/care/templates')).json()).templates as Array<{
    id: string;
    name: string;
  }>;
  const glicemia = templates.find((t) => t.name === 'Glicemia');
  const made = await page.request.post(`/api/care/residents/${id}/assignments`, {
    headers: { Origin: origin },
    data: {
      requestId: randomUUID(),
      templateId: glicemia?.id,
      schedules: [{ kind: 'daily', times: ['06:30', '18:00'] }],
    },
  });
  expect(made.status()).toBe(201);
  await signOut(page);

  // 012 (D-010): o cuidador entra pela Rotina.
  await signInCaregiver(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await page.goto(`/app/residentes/${id}`);
  // SC-006: os horários de um cuidado em no máximo 2 interações a partir do perfil (aba + linha).
  await page.getByRole('tab', { name: /Cuidados/ }).click();
  const row = await careRow(page, 'Glicemia');
  await expect(row.getByText('Todos os dias às 06:30 e 18:00').first()).toBeVisible();
  await expect(row.locator('.care-next-item').first()).toBeVisible();
  await expect(row.getByRole('button', { name: /Mais ações/ })).toHaveCount(0);
  await expect(row.getByRole('link', { name: /Editar/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Associar/ })).toHaveCount(0);
  await noHorizontalScroll(page);
  await capture(page, info, '07-cuidador');

  // O servidor recusa a alteração direta.
  const forced = await page.request.post(`/api/care/residents/${id}/assignments`, {
    headers: { Origin: origin },
    data: { bogus: true },
  });
  expect(forced.status()).toBe(403);
});

test('texto a 200% e tela baixa: perfil e editor sem rolagem horizontal nem corte', at(390, 1440), async ({
  page,
}, info) => {
  await page.setViewportSize({
    width: page.viewportSize()?.width ?? 1440,
    height: 600,
  });
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await createResident(page, 'Ana Fictícia');
  const zoom = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  const clipped = () =>
    page.evaluate(() => {
      const width = window.innerWidth;
      return Array.from(
        document.querySelectorAll<HTMLElement>('.care-btn, .care-iconbtn, .care-kind, .care-day, .care-tchip'),
      )
        .filter((el) => el.offsetParent !== null)
        .filter((el) => el.getBoundingClientRect().right > width + 1)
        .map((el) => el.textContent?.trim() || el.getAttribute('aria-label'));
    });

  await page.goto(`/app/residentes/${id}/cuidados/novo`);
  await page.getByRole('radio', { name: /^Glicemia/ }).click();
  await zoom();
  await page.locator('label.care-kind', { hasText: 'Dias do mês' }).click();
  await page.getByRole('button', { name: 'Dia 31' }).click();
  await addTime(page, 0, '07:00');
  await noHorizontalScroll(page);
  expect(await clipped()).toEqual([]);
  // A barra de salvar fixa não cobre o controle com foco.
  const time = page.getByLabel('Novo horário');
  await time.focus();
  const covered = await page.evaluate(() => {
    const bar = document.querySelector('.care-savebar')?.getBoundingClientRect();
    const field = document.activeElement?.getBoundingClientRect();
    return Boolean(bar && field && field.bottom > bar.top && field.top < bar.bottom);
  });
  expect(covered).toBe(false);
  await capture(page, info, '08-zoom-editor');
  await page.getByRole('button', { name: 'Associar cuidado' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}\\?aba=cuidados$`));
  await zoom();
  await careRow(page, 'Glicemia');
  await noHorizontalScroll(page);
  expect(await clipped()).toEqual([]);
  await capture(page, info, '09-zoom-perfil');
});

test('acessibilidade: alvos de 44 px e associação só pelo teclado', at(390, 1440), async ({ page }, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  const id = await createResident(page, 'Rui Fictício');
  await page.goto(`/app/residentes/${id}/cuidados/novo`);

  // Escolher pelo teclado: o rádio recebe o foco e Espaço marca.
  const radio = page.getByRole('radio', { name: /^Glicemia/ });
  await radio.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Trocar cuidado' })).toBeFocused();

  // Recorrência por setas; dia por Espaço; horário por Enter.
  await page.locator('label.care-kind', { hasText: 'Todos os dias' }).locator('input').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('label.care-kind', { hasText: 'Dias da semana' }).locator('input')).toBeChecked();
  const monday = page.getByRole('button', { name: 'Segunda' });
  await monday.focus();
  await page.keyboard.press('Space');
  await expect(monday).toHaveAttribute('aria-pressed', 'true');
  const time = page.getByLabel('Novo horário');
  await time.focus();
  await time.fill('07:30');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Remover 07:30' })).toBeVisible();

  // Todo controle de toque tem pelo menos 44 px de altura (FR-030).
  const small = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '.care-assign button, .care-assign a, .care-assign input:not([type=radio]), .care-kind',
      ),
    )
      .filter((el) => el.offsetParent !== null && !el.closest('.care-sr'))
      .filter((el) => el.getBoundingClientRect().height < 44)
      .map((el) => el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName),
  );
  expect(small).toEqual([]);
  await capture(page, info, '10-teclado');
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Associar cuidado' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}\\?aba=cuidados$`));

  // No perfil, a linha abre pelo teclado e o menu ⋯ fecha com Esc devolvendo o foco.
  const summary = page.locator('details.care-ra summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  const more = page.getByRole('button', { name: 'Mais ações de Glicemia' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  const tooSmall = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.care-rsec button, .care-rsec a'))
      .filter((el) => el.offsetParent !== null)
      .filter((el) => el.getBoundingClientRect().height < 44)
      .map((el) => el.textContent?.trim() || el.getAttribute('aria-label')),
  );
  expect(tooSmall).toEqual([]);
});
