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
  reseed,
  signIn,
} from './support';
import { careRow } from './care-support';

// 010, polimento (T036/T037): o fluxo completo do enfermeiro com os 8 tipos, arrastar, histórico,
// desativar e excluir; texto a 200%, tela baixa e a varredura por teclado. 390, 768 e 1440 px.
// Contas FICTÍCIAS. Capturas em .sdd/specs/010-catalogo-cuidados/screenshots/e2e/.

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

async function asNurse(page: Page) {
  // Primeiro acesso: a senha temporária precisa ser trocada antes de qualquer tela.
  await signIn(page, ACCOUNTS.enfermeira.user, ACCOUNTS.enfermeira.password);
  await expect(page).toHaveURL(/\/app\/senha$/);
  await page.getByLabel(/Nova senha/).fill('Nova-Senha-E2E-9');
  await page.getByLabel('Confirmar nova senha').fill('Nova-Senha-E2E-9');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(home(page)).toBeVisible();
}

async function addField(page: Page, label: string, type: string, setup?: () => Promise<void>) {
  await page.getByRole('button', { name: 'Adicionar campo' }).click();
  await page.getByLabel(/Nome do campo/).fill(label);
  if (type !== 'text') await page.getByLabel('Tipo de resposta').selectOption(type);
  await setup?.();
  await done(page);
}

const names = (page: Page) => page.locator('.care-fsum strong').allTextContents();

test('enfermeiro: cria com os 8 tipos, reordena (alça e Descer), vê o histórico, desativa e exclui', at(390, 1440), async ({
  page,
}, info) => {
  await asNurse(page);
  await openCatalog(page);
  // Nem Configurações nem Logs: só o gestor.
  await expect(page.getByRole('link', { name: 'Logs' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Criar cuidado' }).first().click();
  await page.getByLabel(/Nome do cuidado/).fill('Todos os tipos E2E');
  if (isMobile(page)) await page.getByRole('button', { name: /Campo sem nome/ }).click();
  await page.getByLabel(/Nome do campo/).fill('Local');
  await done(page);
  await addField(page, 'Observação', 'textarea');
  await addField(page, 'Quantas vezes', 'integer', async () => {
    await page.getByLabel(/Mínimo de referência/).fill('1');
    await page.getByLabel(/Máximo de referência/).fill('5');
  });
  await addField(page, 'Temperatura', 'decimal', async () => {
    await page.getByLabel(/Mínimo de referência/).fill('35,5');
    await page.getByLabel(/Máximo de referência/).fill('36,9');
  });
  const options = (values: string[]) => async () => {
    for (const value of values) {
      await page.getByLabel('Adicionar alternativa').fill(value);
      await page.getByLabel('Adicionar alternativa').press('Enter');
    }
  };
  await addField(page, 'Via', 'single', options(['Oral', 'Enteral']));
  await addField(page, 'Alterações', 'multiple', options(['Febre', 'Queda']));
  await addField(page, 'Evacuou', 'yesno');
  await addField(page, 'Horário', 'time');
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText('Todos os tipos E2E: cuidado criado.')).toBeVisible();
  const card = await careRow(page, 'Todos os tipos E2E');
  await expect(card).toContainText('8 campos · Versão 1');

  // Prévia na lista: os 8 controles.
  await card.getByRole('button', { name: 'Prévia de Todos os tipos E2E' }).click();
  const dialog = page.getByRole('dialog', { name: 'Prévia — Todos os tipos E2E' });
  await expect(dialog.getByRole('textbox')).toHaveCount(5); // texto, texto longo, inteiro, decimal e horário
  await expect(dialog.getByRole('radio')).toHaveCount(2);
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: 'Sim', exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Horário')).toHaveAttribute('type', 'time');
  await capture(page, info, '13-previa-8-tipos');
  await page.keyboard.press('Escape');

  // Editar: Descer (pelo teclado: no celular os botões ficam fora da vista) e arrastar a alça.
  await card.getByRole('link', { name: 'Editar Todos os tipos E2E' }).click();
  await expect(page.locator('.care-fsum').first()).toBeVisible(); // o editor carrega por rede
  expect((await names(page))[0]).toBe('Local');
  const down = page.getByRole('button', { name: 'Descer Local' });
  await down.focus();
  await page.keyboard.press('Enter');
  expect((await names(page)).slice(0, 2)).toEqual(['Observação', 'Local']);
  await expect(page.getByText('Campo Local movido para a posição 2.')).toBeAttached();
  await expect(page.locator('.care-fsum', { hasText: 'Local' }).first()).toBeFocused();

  // Arrastar a alça do terceiro campo para antes do primeiro (Pointer Events, como o dedo). Os dois
  // ficam à vista no topo da lista: não há rolagem automática durante o arrasto.
  // Com a sanfona aberta o corpo do campo empurra os outros para fora da tela: fecha antes.
  const openItem = page.locator('.care-fi[data-open="true"] .care-fsum');
  if (await openItem.count()) await openItem.click();
  await page.locator('.care-fi').first().scrollIntoViewIfNeeded();
  const grip = page.getByRole('button', { name: 'Arrastar Quantas vezes para reordenar' });
  const from = (await grip.boundingBox()) as { x: number; y: number; width: number; height: number };
  const first = (await page.locator('.care-fi').first().boundingBox()) as { y: number };
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, first.y + 4, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await names(page))[0]).toBe('Quantas vezes');
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText(/Todos os tipos E2E: versão 2 salva/)).toBeVisible();

  // Histórico: a versão 2 diz que a ordem mudou; a versão 1 mostra a ordem antiga.
  const saved = await careRow(page, 'Todos os tipos E2E');
  await saved.getByRole('button', { name: 'Mais ações de Todos os tipos E2E' }).click();
  await saved.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.getByText('ordem alterada')).toBeVisible();
  const older = page.locator('li', { hasText: 'Versão 1' }).last();
  await older.getByText('Ver campos desta versão').click();
  await expect(older.locator('details li').first()).toContainText('Local');
  await expect(older.locator('details li').nth(1)).toContainText('Observação');
  await capture(page, info, '14-historico-ordem');

  // Desativar, reativar e excluir.
  await page.getByRole('link', { name: 'Cuidados', exact: true }).first().click();
  let row = await careRow(page, 'Todos os tipos E2E');
  await row.getByRole('button', { name: 'Mais ações de Todos os tipos E2E' }).click();
  await row.getByRole('button', { name: 'Desativar' }).click();
  await page.getByRole('tab', { name: /Indisponíveis \(1\)/ }).click();
  row = await careRow(page, 'Todos os tipos E2E');
  await row.getByRole('button', { name: 'Mais ações de Todos os tipos E2E' }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await row.getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByRole('tab', { name: /Indisponíveis \(0\)/ })).toBeVisible();
});

test('texto a 200%: lista, editor e folha sem corte nem rolagem horizontal', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  const zoom = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  await zoom();
  await noHorizontalScroll(page);

  // Nada cortado: o texto de cada botão cabe e nenhum botão passa da largura da tela.
  const clipped = async () =>
    page.evaluate(() => {
      const width = window.innerWidth;
      return Array.from(document.querySelectorAll<HTMLElement>('.care-btn, .care-iconbtn, .care-seg button, .pager .button, .care-acc > summary'))
        .filter((el) => el.offsetParent !== null)
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > width + 1)
        .map((el) => el.textContent?.trim() || el.getAttribute('aria-label'));
    });
  expect(await clipped()).toEqual([]);
  await capture(page, info, '15-zoom-lista');

  await page.getByRole('link', { name: 'Criar cuidado' }).first().click();
  await zoom();
  if (isMobile(page)) await page.getByRole('button', { name: /Campo sem nome/ }).click();
  await page.getByLabel(/Nome do campo/).fill('Temperatura');
  await page.getByLabel('Tipo de resposta').selectOption('decimal');
  await noHorizontalScroll(page);
  expect(await clipped()).toEqual([]);
  await capture(page, info, '16-zoom-editor');
  await done(page);
  await noHorizontalScroll(page);
  // A barra de salvar fixa não cobre o botão "Adicionar campo" ao rolar até ele.
  const add = page.getByRole('button', { name: 'Adicionar campo' });
  await add.focus();
  const overlapped = () =>
    page.evaluate(() => {
      const target = document.querySelector<HTMLElement>('.care-addf');
      const bar = document.querySelector<HTMLElement>('.care-savebar');
      if (!target || !bar) return true;
      return target.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1;
    });
  await expect.poll(overlapped).toBe(false);
});

test('tela baixa: a barra de salvar não cobre o campo que recebe foco', at(390, 1440), async ({ page }, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  const width = page.viewportSize()?.width ?? 1440;
  await page.setViewportSize({ width, height: 520 });
  await page.getByRole('link', { name: 'Criar cuidado' }).first().click();
  await page.getByLabel(/Nome do cuidado/).fill('Tela baixa');
  await page.getByLabel('Descrição (opcional)').focus();
  const covered = () =>
    page.evaluate(() => {
      const target = document.activeElement as HTMLElement;
      const bar = document.querySelector<HTMLElement>('.care-savebar');
      if (!bar) return true;
      return target.getBoundingClientRect().bottom > bar.getBoundingClientRect().top + 1;
    });
  await expect.poll(covered).toBe(false);
  await capture(page, info, '17-tela-baixa');
  await noHorizontalScroll(page);
});

test('teclado: ordem de foco, janela da prévia com foco preso e alvos de 44 px', at(1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  // A lista chega depois do título: sem esperar por ela, sob carga, o Tab chegava ao fim da página
  // (foco no body) antes das linhas existirem (teste instável na suíte cheia, 011 T032).
  await expect(page.locator('.care-acc')).toHaveCount(10);

  // Alvos de toque dos controles principais (as etiquetas ‹ › ✕ das alternativas têm 32 px, como
  // no protótipo aprovado).
  const small = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>('.care-btn, .care-iconbtn, .care-seg button, .care-acc > summary, .pager .button'),
    )
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el: el.textContent?.trim() || el.getAttribute('aria-label'), r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.height < 43.5 || r.width < 43.5)
      .map(({ el }) => el),
  );
  expect(small).toEqual([]);

  // Tab percorre a página sem armadilha e o foco é sempre visível.
  // Parte do título: no celular o foco volta ao botão "Mais", o último da página.
  await page.getByRole('heading', { level: 1, name: 'Cuidados' }).focus();
  const seen = new Set<string>();
  for (let step = 0; step < 14; step += 1) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return {
        label: el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30) || el.tagName,
        // O anel padrão do navegador (`auto`) conta, como o do "Ir para o conteúdo".
        outline:
          style.outlineStyle === 'auto' ||
          (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2),
      };
    });
    seen.add(info.label);
    expect(info.outline, `foco invisível em ${info.label}`).toBe(true);
  }
  expect(seen.size).toBeGreaterThan(8);

  // Prévia: abre por teclado, o foco fica preso na janela e o Esc devolve ao botão.
  const row = await careRow(page, 'Sinais vitais');
  const open = row.getByRole('button', { name: 'Prévia de Sinais vitais' });
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Prévia — Sinais vitais' });
  await expect(dialog).toBeVisible();
  for (let step = 0; step < 30; step += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  }
  await capture(page, info, '18-previa-teclado');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test('editor: alvos de toque de 44 px (alça, linha do campo, botões, caixa de marcação)', at(390, 1440), async ({
  page,
}) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await openCatalog(page);
  const row = await careRow(page, 'Evolução diária');
  await row.getByRole('link', { name: 'Editar Evolução diária' }).click();
  await expect(page.locator('.care-fsum').first()).toBeVisible(); // o editor carrega por rede
  // As etiquetas ‹ › ✕ das alternativas (32 px) seguem como exceção do protótipo aprovado até
  // decisão do usuário (T045); aqui entram os demais controles do editor.
  const small = () =>
    page.evaluate(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.care-grip, .care-fsum, .care-iconbtn, .care-btn, .care-etab, .care-check',
        ),
      )
        .filter((el) => el.offsetParent !== null)
        // No celular Subir/Descer ficam fora da vista até receberem foco (FR-018): não contam.
        .filter((el) => !el.closest('.care-mv:not(:focus-within)'))
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.height < 43.5 || r.width < 43.5)
        .map(({ el }) => el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30)),
    );
  expect(await small()).toEqual([]);
  if (isMobile(page)) {
    // A folha do campo: "Concluir" e "Remover campo" também.
    await page.getByRole('button', { name: /^Evolução e observações/ }).click();
    expect(await small()).toEqual([]);
  }
});
