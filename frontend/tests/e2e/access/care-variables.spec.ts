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
import { careRow } from './care-support';

// 015: variáveis de cuidado no navegador (SC-007). Uma jornada em 390 e 1440 px: no celular o campo
// abre em folha própria e as janelas ocupam a tela. Regras, perfis e observações ficam nos contratos.
// Contas FICTÍCIAS. Capturas em .sdd/specs/015-variaveis-cuidado/screenshots/e2e/.

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '015-variaveis-cuidado', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`) });
}

/** Controles menores que 44 px na janela aberta. */
const small = (page: Page) =>
  page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="dialog"] button, [role="dialog"] select, [role="dialog"] input:not([type="radio"]):not([type="checkbox"]), [role="dialog"] label:has(input), [role="dialog"] summary',
      ),
    )
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.height > 0 && r.height < 43.5)
      .map(({ el }) => el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 40)),
  );

/** O que passa da largura da tela dentro da janela (vazio = cabe). */
const overflow = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="dialog"] *'))
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
      .map((el) => `${el.tagName}.${el.className}: ${el.textContent?.trim().slice(0, 40)}`),
  );

test('015: criar variável pelo editor, usar, ligar campo livre, mudar a faixa e ver nos Logs', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Cuidados' }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Cuidados' })
      .click();
  }
  await expect(page.getByRole('link', { name: 'Variáveis' })).toBeVisible();
  await capture(page, info, '01-cuidados');

  // Cuidado novo: a busca não acha, o gestor cria a variável ali e ela já entra no formulário.
  await page.getByRole('link', { name: 'Criar cuidado' }).first().click(); // abre já na busca
  const picker = page.getByRole('dialog', { name: 'Adicionar campo' });
  await expect(picker.getByRole('button', { name: /^Temperatura/ })).toBeVisible();
  expect(await small(page)).toEqual([]);
  expect(await overflow(page)).toEqual([]);
  await capture(page, info, '02-adicionar-campo');
  await picker.getByLabel(/Buscar no catálogo/).fill('Altura');
  await picker.getByRole('button', { name: 'Criar variável “Altura”' }).click();
  const form = page.getByRole('dialog', { name: 'Criar variável' });
  await form.getByLabel(/^Unidade/).fill('cm');
  await form.getByLabel(/Máximo de referência/).fill('190,5');
  expect(await small(page)).toEqual([]);
  await capture(page, info, '03-criar-variavel');
  await form.getByRole('button', { name: 'Criar e usar neste cuidado' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('1 campo', { exact: true })).toBeVisible();
  await page.getByLabel(/Nome do cuidado/).fill('Antropometria E2E');

  // E uma do catálogo inicial, mais um campo livre.
  await page.getByRole('button', { name: 'Adicionar campo' }).click();
  await picker.getByRole('button', { name: /^Pressão sistólica/ }).click();
  await page.getByRole('button', { name: 'Adicionar campo' }).click();
  await picker.getByRole('button', { name: 'Usar um campo livre' }).click();
  await page.getByLabel(/Nome do campo/).fill('Panturrilha');
  await page.getByLabel('Tipo de resposta').selectOption('decimal');
  if (isMobile(page)) await page.getByRole('button', { name: 'Concluir' }).click();
  await page.locator('.care-fsum', { hasText: 'Altura' }).click();
  await expect(page.getByText('Variável do catálogo')).toBeVisible();
  await expect(page.getByText('Até 190,5', { exact: true })).toBeVisible();
  await expect(page.getByLabel(/Nome do campo/)).toHaveCount(0);
  await noHorizontalScroll(page);
  await capture(page, info, '04-campo-com-variavel');
  if (isMobile(page)) await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByRole('button', { name: 'Salvar cuidado' }).click();
  await expect(page.getByText('Antropometria E2E: cuidado criado.')).toBeVisible();

  // Campo livre salvo: ligar à variável, sem criar versão do cuidado.
  const row = await careRow(page, 'Antropometria E2E');
  await row.getByRole('link', { name: 'Editar Antropometria E2E' }).click();
  await page.locator('.care-fsum', { hasText: 'Panturrilha' }).click();
  await page.getByRole('button', { name: 'Ligar a uma variável' }).click();
  const link = page.getByRole('dialog', { name: 'Ligar a uma variável' });
  await link.getByRole('radio', { name: /^Glicemia/ }).check();
  await expect(link.getByRole('button', { name: 'Ligar campo' })).toBeDisabled();
  await link.getByRole('checkbox', { name: /estão em mg\/dL/ }).check();
  expect(await small(page)).toEqual([]);
  expect(await overflow(page)).toEqual([]);
  await capture(page, info, '05-ligar-campo');
  await link.getByRole('button', { name: 'Ligar campo' }).click();
  await expect(page.getByRole('dialog', { name: 'Ligar a uma variável' })).toHaveCount(0);
  await expect(page.getByText(/vêm da variável “Glicemia”/)).toBeVisible();
  // Ligado por vínculo: o gestor pode trocar depois (ajuste de 2026-12-11).
  await expect(page.getByText('ligada a partir do campo livre “Panturrilha”')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trocar variável' })).toBeVisible();
  if (isMobile(page)) await page.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.getByText('Versão 1 · sem alterações')).toBeVisible();

  // Catálogo: mudar a faixa de uma variável em uso vale já nos cuidados prontos.
  await page.getByRole('link', { name: 'Cuidados' }).first().click();
  if (isMobile(page)) await expect(page.getByRole('heading', { level: 1, name: 'Cuidados' })).toBeVisible();
  await page.getByRole('link', { name: 'Variáveis' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Variáveis' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Ativas (32)' })).toBeVisible();
  await page.getByLabel('Buscar variável').fill('temperatura');
  await page.locator('.care-acc summary').click();
  await noHorizontalScroll(page);
  await capture(page, info, '06-variaveis');
  await page.getByRole('button', { name: 'Editar Temperatura' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar variável' });
  await expect(edit.getByLabel('Tipo de resposta')).toBeDisabled();
  await edit.getByLabel(/Máximo de referência/).fill('38,5');
  await capture(page, info, '07-editar-em-uso');
  await edit.getByRole('button', { name: 'Salvar variável' }).click();
  await expect(page.getByText('Temperatura: variável salva.')).toBeVisible();
  await page.getByRole('button', { name: 'Histórico de Temperatura' }).click();
  await expect(page.getByText('Mudou: faixa de referência')).toBeVisible();
  await capture(page, info, '08-historico');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Histórico de Temperatura' })).toBeFocused();

  await page.getByRole('link', { name: 'Cuidados' }).first().click();
  const vitals = await careRow(page, 'Sinais vitais');
  await expect(vitals).toContainText('faixa 35 a 38,5');
  await expect(vitals).toContainText('Versão 1');

  await openSettings(page, 'Logs');
  await expect(page.getByText('Alterou a variável “Temperatura”').first()).toBeVisible();
  await expect(
    page.getByText('Ligou um campo do cuidado “Antropometria E2E” à variável “Glicemia”').first(),
  ).toBeVisible();
  await expect(page.getByText('Criou a variável “Altura”').first()).toBeVisible();
});

test('015: janelas a 768 px e a 320 px com texto a 200%, e o cuidador não vê as variáveis', at(390), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
  // Tablet: a mesma tela, com janela em vez de tela cheia (FR-031).
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/app/cuidados/variaveis');
  await page.locator('.care-acc summary').first().click();
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: 'Criar variável' }).click();
  expect(await overflow(page)).toEqual([]);
  expect(await small(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/app/cuidados/variaveis');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.getByLabel('Buscar variável').fill('mobilidade');
  // A busca também traz "Auxílio na mobilidade".
  await page.locator('.care-acc summary', { hasText: /^Mobilidade/ }).click();
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: /^Editar Mobilidade/ }).click();
  await expect(page.getByRole('button', { name: /^Desativar Andador/ })).toBeVisible();
  expect(await overflow(page)).toEqual([]);
  await capture(page, info, '09-texto-200');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(page).toHaveURL(/\/app\/rotina$/);
  await page.goto('/app/cuidados/catalogo');
  await expect(page.locator('.care-acc').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Variáveis' })).toHaveCount(0);
  await page.goto('/app/cuidados/variaveis');
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
});
