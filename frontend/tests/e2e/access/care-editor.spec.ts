import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import {
  ACCOUNTS,
  at,
  home,
  isMobile,
  noHorizontalScroll,
  openMore,
  openSettings,
  reseed,
  signIn,
} from './support';
import { addFreeField, careRow } from './care-support';

// 010, US2/US3: criar e editar um modelo nas três larguras (390, 768 e 1440). Contas e dados
// FICTÍCIOS. Capturas em .sdd/specs/010-catalogo-cuidados/screenshots/e2e/.

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string, fullPage = false) {
  const dir = resolve('..', '.sdd', 'specs', '010-catalogo-cuidados', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage });
}

async function openCatalog(page: Page) {
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Cuidados' }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Cuidados' })
      .click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Cuidados' })).toBeVisible();
}

/** Abaixo de 768 px cada campo abre em tela própria e precisa ser concluído. */
async function done(page: Page) {
  if (isMobile(page)) await page.getByRole('button', { name: 'Concluir' }).click();
}

test('US2/US3: criar um cuidado com os tipos, ver a prévia e depois editar (nova versão)', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
  await openCatalog(page);

  await page.getByRole('link', { name: 'Criar cuidado' }).first().click();
  await expect(page).toHaveURL(/\/app\/cuidados\/catalogo\/novo$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Novo cuidado' })).toBeVisible();
  // O editor é um formulário: sem a barra inferior no celular.
  await expect(page.getByRole('navigation', { name: 'Navegação no celular' })).toHaveCount(0);

  await page.getByLabel(/Nome do cuidado/).fill('Curativo E2E');
  if (isMobile(page)) await page.getByRole('button', { name: /Campo sem nome/ }).click();
  await page.getByLabel(/Nome do campo/).fill('Local da lesão');
  await done(page);

  await addFreeField(page);
  await page.getByLabel(/Nome do campo/).fill('Temperatura');
  await page.getByLabel('Tipo de resposta').selectOption('decimal');
  await page.getByLabel('Unidade (opcional)').fill('°C');
  await page.getByLabel(/Mínimo de referência/).fill('35,5');
  await page.getByLabel(/Máximo de referência/).fill('36,9');
  if (isMobile(page)) await capture(page, info, '07-editor-folha');
  await done(page);

  await addFreeField(page);
  await page.getByLabel(/Nome do campo/).fill('Aspecto');
  await page.getByLabel('Tipo de resposta').selectOption('single');
  for (const option of ['Limpo', 'Com secreção']) {
    await page.getByLabel('Adicionar alternativa').fill(option);
    await page.getByLabel('Adicionar alternativa').press('Enter');
  }
  await expect(page.getByRole('button', { name: 'Remover Com secreção' })).toBeVisible();
  await done(page);
  await noHorizontalScroll(page);
  await capture(page, info, '08-editor');

  // Prévia: ao lado no PC largo; no alternador nas demais larguras.
  if (await page.getByRole('tablist', { name: 'Editor' }).count()) {
    await page.getByRole('tab', { name: 'Prévia' }).click();
  }
  const side = page.getByRole('complementary', { name: 'Prévia do formulário' });
  await expect(side).toBeVisible();
  await expect(side.getByRole('textbox', { name: 'Temperatura' })).toBeVisible();
  await side.getByRole('textbox', { name: 'Temperatura' }).fill('37,8');
  await expect(side.getByText(/Acima da faixa de referência/)).toBeVisible();
  await expect(side.getByRole('radio', { name: 'Com secreção' })).toBeVisible();
  await capture(page, info, '09-editor-previa');
  if (await page.getByRole('tablist', { name: 'Editor' }).count()) {
    await page.getByRole('tab', { name: 'Campos' }).click();
  }

  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page).toHaveURL(/\/app\/cuidados\/catalogo$/);
  await expect(page.getByText('Curativo E2E: cuidado criado.')).toBeVisible();
  const card = await careRow(page, 'Curativo E2E');
  await expect(card).toContainText('3 campos · Versão 1');
  await expect(page.getByRole('tab', { name: 'Disponíveis (11)' })).toBeVisible();

  // Editar: uma nova versão; nada muda, nenhuma versão nova.
  await card.getByRole('link', { name: 'Editar Curativo E2E' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editar cuidado' })).toBeVisible();
  await expect(page.getByText('Versão 1 · sem alterações')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText(/Curativo E2E: nada mudou/)).toBeVisible();
  await (await careRow(page, 'Curativo E2E'))
    .getByRole('link', { name: 'Editar Curativo E2E' })
    .click();
  await page.getByLabel(/Nome do cuidado/).fill('Curativo E2E (v2)');
  await expect(page.getByText('Alterações não salvas')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText(/Curativo E2E \(v2\): versão 2 salva/)).toBeVisible();
  await expect(await careRow(page, 'Curativo E2E (v2)')).toContainText('Versão 2');
});

test('US2: erros levam o foco ao campo; nome repetido é recusado pelo servidor', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  await page.getByRole('link', { name: 'Criar cuidado' }).first().click();

  // Nome vazio: mensagem junto ao nome e foco nele.
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText('Informe o nome do cuidado.')).toBeVisible();
  await expect(page.getByLabel(/Nome do cuidado/)).toBeFocused();
  await capture(page, info, '10-editor-erro');

  // Nome de um modelo pronto (sem acento nem maiúscula): o servidor recusa.
  await page.getByLabel(/Nome do cuidado/).fill('SINAIS VITAIS');
  if (isMobile(page)) await page.getByRole('button', { name: /Campo sem nome/ }).click();
  await page.getByLabel(/Nome do campo/).fill('Qualquer');
  await done(page);
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText('Já existe um cuidado com este nome. Use outro nome.')).toBeVisible();
  await expect(page.getByLabel(/Nome do cuidado/)).toBeFocused();
});

test('US3: reordenar campos por Subir/Descer anuncia a nova posição', at(1440), async ({ page }) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  const card = await careRow(page, 'Evolução diária');
  await card.getByRole('link', { name: 'Editar Evolução diária' }).click();
  const names = () => page.locator('.care-fsum strong').allTextContents();
  await expect(page.locator('.care-fsum').first()).toBeVisible(); // o editor carrega por rede
  const first = (await names())[0];
  // Pelo teclado: no celular Subir/Descer ficam fora da vista até receberem foco (FR-018).
  await page.getByRole('button', { name: `Descer ${first}` }).focus();
  await page.keyboard.press('Enter');
  expect((await names())[1]).toBe(first);
  await expect(page.getByText(`Campo ${first} movido para a posição 2.`)).toBeAttached();
  await expect(page.locator('.care-fsum', { hasText: first })).toBeFocused();
});

test('US3: o histórico mostra as duas versões e os campos da versão antiga', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  // Uma segunda versão de "Glicemia" pela API (o editor já foi coberto acima).
  const origin = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;
  const listed = await (await page.request.get('/api/care/templates')).json();
  const glicemia = listed.templates.find((t: { name: string }) => t.name === 'Glicemia');
  const fields = glicemia.fields.map((f: { type: string }) =>
    // 015: a faixa é da variável; a obrigatoriedade continua sendo do formulário.
    f.type === 'decimal' ? { ...f, required: false } : f,
  );
  const put = await page.request.put(`/api/care/templates/${glicemia.id}`, {
    headers: { Origin: origin },
    data: {
      requestId: crypto.randomUUID(),
      version: glicemia.version,
      definition: { name: glicemia.name, description: glicemia.description, fields },
    },
  });
  expect(put.status()).toBe(200);
  await page.reload();

  const card = await careRow(page, 'Glicemia');
  await card.getByRole('button', { name: 'Mais ações de Glicemia' }).click();
  await card.getByRole('link', { name: 'Histórico' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/cuidados/catalogo/${glicemia.id}/historico$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Versão 2/ })).toContainText('atual');
  await expect(page.getByText('Campos alterados: Glicemia')).toBeVisible();
  await expect(page.getByText('Criado')).toBeVisible();
  await noHorizontalScroll(page);

  const older = page.locator('li', { hasText: 'Versão 1' }).last();
  await older.getByText('Ver campos desta versão').click();
  await expect(older.getByText('Glicemia (mg/dL)')).toBeVisible();
  await expect(older.getByText('Número decimal · obrigatório')).toBeVisible();
  await capture(page, info, '11-historico', true);
  // O voltar leva à lista.
  await page.getByRole('link', { name: 'Cuidados', exact: true }).first().click();
  await expect(page).toHaveURL(/\/app\/cuidados\/catalogo$/);
});

test('US4/US5: duplicar, excluir e tudo auditado em Configurações › Logs', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);

  // Duplicar: no PC ao lado de Editar; no celular dentro do ⋯.
  const card = await careRow(page, 'Glicemia');
  if (isMobile(page)) {
    await card.getByRole('button', { name: 'Mais ações de Glicemia' }).click();
    await card.getByRole('link', { name: 'Duplicar' }).click();
  } else {
    await card.getByRole('link', { name: 'Duplicar Glicemia' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Duplicar cuidado' })).toBeVisible();
  await expect(page.getByLabel(/Nome do cuidado/)).toHaveValue('Glicemia — cópia');
  await expect(page.getByText('Alterações não salvas')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText('Glicemia — cópia: cuidado criado.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Disponíveis (11)' })).toBeVisible();

  // Excluir a cópia (sem uso): pede confirmação.
  const copy = await careRow(page, 'Glicemia — cópia');
  await copy.getByRole('button', { name: 'Mais ações de Glicemia — cópia' }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await copy.getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByRole('tab', { name: 'Disponíveis (10)' })).toBeVisible();
  await expect(page.locator('.care-acc-title', { hasText: 'Glicemia — cópia' })).toHaveCount(0);

  // Logs: o gestor vê os eventos do catálogo, inclusive os 10 modelos prontos (autor "Sistema").
  await openSettings(page, 'Logs');
  if (isMobile(page)) {
    await page.getByRole('button', { name: 'Cuidados', exact: true }).click();
  } else {
    await page.getByLabel('Tipo').selectOption('care');
    await page.getByRole('button', { name: 'Filtrar' }).click();
  }
  await expect(page.getByText('Excluiu o cuidado “Glicemia — cópia”').first()).toBeVisible();
  await expect(page.getByText('Criou o cuidado “Glicemia — cópia”').first()).toBeVisible();
  await expect(page.getByText('Sistema').first()).toBeVisible();
  await expect(page.getByText('Criou o cuidado “Sinais vitais”').first()).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, '12-logs-cuidados');
});
