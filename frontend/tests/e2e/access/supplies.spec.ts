import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import { ACCOUNTS, at, isMobile, noHorizontalScroll, openMore, reseed, signIn } from './support';

// 018: materiais nas duas molduras (390 e 1440). Contas e dados FICTÍCIOS.
// Jornada 1 (gestor): cadastro com código e reajuste, registro pelo perfil, correção, fechamento
// do mês, dia e Logs. Jornada 2 (cuidador): atalho da Rotina, aba sem valores, menu acinzentado
// e a API de preços recusada; perfil com as quatro abas a 200% (R-004).

test.beforeEach(() => reseed());

const RESIDENT = 'Maria Fictícia Souza';
const SHOTS = resolve('..', '.sdd', 'specs', '018-insumos-fechamento-mensal', 'screenshots', 'e2e');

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

/** Controles dos materiais com menos de 44 px no toque (só abaixo de 768 px). */
async function smallTargets(page: Page): Promise<string[]> {
  if (!isMobile(page)) return [];
  return page.evaluate(() => {
    const found: string[] = [];
    for (const area of document.querySelectorAll('.sp, .sp-tab, .sp-routine, [role=dialog]')) {
      for (const node of area.querySelectorAll<HTMLElement>('button, a[href], select, summary, input')) {
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height || node.closest('.care-sr')) continue;
        if ((node as HTMLInputElement).type === 'radio' || (node as HTMLInputElement).type === 'checkbox') continue;
        if (box.height < 43.5 || box.width < 43.5) {
          const label = (node.getAttribute('aria-label') ?? node.textContent ?? node.tagName).trim().slice(0, 40);
          found.push(`${node.tagName}.${node.className} "${label}" ${Math.round(box.width)}x${Math.round(box.height)}`);
        }
      }
    }
    return [...new Set(found)];
  });
}

async function api(page: Page, path: string, data: unknown) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.post(path, { headers: { Origin: origin }, data });
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

/** "Materiais" pela moldura: barra lateral no PC, folha "Mais" no celular. */
async function openMaterials(page: Page) {
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Materiais' }).click();
  } else {
    await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Materiais' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Materiais' })).toBeVisible();
}

test('US1–US4: cadastro, registro pelo perfil, correção, fechamento e Logs (gestor)', at(390, 1440), async ({
  page,
}, info) => {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);

  // US1: cadastro, com a bolinha "+" no celular e o botão do topo no PC.
  await openMaterials(page);
  await page.getByRole('navigation', { name: 'Materiais' }).getByRole('link', { name: 'Cadastro' }).click();
  await expect(page.getByRole('heading', { name: 'Nenhum material cadastrado' })).toBeVisible();
  const add = async () => {
    if (isMobile(page)) {
      await expect(page.getByRole('button', { name: 'Cadastrar material' })).toHaveCount(1);
      await page.locator('.sp-fab').click();
    } else {
      await page.getByRole('button', { name: 'Cadastrar material' }).click();
    }
    return page.getByRole('dialog', { name: 'Cadastrar material' });
  };
  let dialog = await add();
  await dialog.getByLabel(/^Nome/).fill('Fralda geriátrica G');
  await dialog.getByLabel(/^Código/).fill('FRD-G-01');
  await dialog.getByLabel(/^Categoria/).fill('Fraldas');
  await dialog.getByLabel(/^Preço por unidade/).fill('2,40');
  await capture(page, info, '09-cadastrar-material');
  await zoomed(page, info, '09-cadastrar-material-200');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Fralda geriátrica G: material cadastrado.')).toBeVisible();
  dialog = await add();
  await dialog.getByLabel(/^Nome/).fill('Luva de procedimento');
  await dialog.getByLabel(/^Categoria/).fill('Higiene');
  await dialog.getByLabel(/^Unidade/).fill('par');
  await dialog.getByLabel(/^Preço por unidade/).fill('0,60');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Luva de procedimento: material cadastrado.')).toBeVisible();

  // Reajuste: o preço anterior aparece na janela de edição.
  await page.getByRole('button', { name: 'Editar Fralda geriátrica G' }).click();
  dialog = page.getByRole('dialog', { name: 'Editar material' });
  await dialog.getByLabel(/^Preço por unidade/).fill('2,60');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Fralda geriátrica G: material salvo.')).toBeVisible();
  await page.getByRole('button', { name: 'Editar Fralda geriátrica G' }).click();
  await expect(page.getByText(/Preço anterior: R\$ 2,40/)).toBeVisible();
  await capture(page, info, '10-editar-material');
  await page.getByRole('dialog', { name: 'Editar material' }).getByRole('button', { name: 'Cancelar' }).click();
  const list = page.getByRole('list', { name: 'Materiais cadastrados' });
  await expect(list).toContainText('FRD-G-01 · Fraldas · por unidade · R$ 2,60');
  await capture(page, info, '08-cadastro-de-materiais');
  await zoomed(page, info, '08-cadastro-de-materiais-200');
  expect(await smallTargets(page)).toEqual([]);

  // US2: registro pelo perfil.
  const id = (await api(page, '/api/residents', { requestId: randomUUID(), data: { name: RESIDENT } }))
    .resident.id as string;
  await page.goto(`/app/residentes/${id}?aba=materiais`);
  await expect(page.getByRole('heading', { level: 2, name: 'Materiais' })).toBeVisible();
  // PC: o botão fica no cabeçalho da aba (2026-12-22); celular: a bolinha "+".
  const record = isMobile(page)
    ? page.getByRole('button', { name: 'Registrar material' })
    : page.getByRole('tabpanel').getByRole('button', { name: 'Registrar material' });
  await record.click();
  dialog = page.getByRole('dialog', { name: 'Registrar material' });
  await dialog.getByText('Fralda geriátrica G · R$ 2,60').click();
  await dialog.getByRole('button', { name: 'Mais um' }).click();
  await capture(page, info, '03-registrar-pelo-perfil');
  expect(await smallTargets(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Uso registrado: Fralda geriátrica G · 2.')).toBeVisible();
  await expect(page.getByText('2 unidades · R$ 5,20')).toBeVisible();

  // Sugestão: a próxima já vem com a fralda escolhida.
  await record.click();
  dialog = page.getByRole('dialog', { name: 'Registrar material' });
  await expect(dialog.getByRole('radio', { name: 'Fralda geriátrica G · R$ 2,60' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();

  // US4: correção pelo lápis.
  await page.getByRole('button', { name: /^Corrigir ou anular o uso das/ }).click();
  dialog = page.getByRole('dialog', { name: /^Corrigir uso das/ });
  await dialog.getByRole('button', { name: 'Menos um' }).click();
  await capture(page, info, '05-corrigir-ou-anular');
  await dialog.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByText('Correção salva. O registro anterior fica no histórico.')).toBeVisible();
  await expect(page.getByText('1 unidade · R$ 2,60')).toBeVisible();
  await expect(page.getByText(/· corrigido/)).toBeVisible();
  await capture(page, info, '01-aba-materiais');
  await zoomed(page, info, '01-aba-materiais-200');

  // US3: fechamento do mês e o dia.
  await openMaterials(page);
  await expect(page.locator('.sp-kpis')).toContainText('R$ 2,60');
  if (isMobile(page)) {
    await expect(page.getByRole('list', { name: 'Fechamento por residente' })).toContainText(RESIDENT);
    await expect(page.getByRole('table')).toHaveCount(0);
  } else {
    await expect(page.getByRole('table')).toContainText('Total da casa');
  }
  await capture(page, info, '06-fechamento-do-mes');
  await zoomed(page, info, '06-fechamento-do-mes-200');
  await page.locator('.sp-dayl button').first().click();
  const day = page.getByRole('dialog', { name: /^Usos de / });
  await expect(day).toContainText(`${RESIDENT} · Fralda geriátrica G · 1`);
  await capture(page, info, '07-dia-do-fechamento');
  await day.getByRole('button', { name: 'Fechar' }).click();

  // Logs: o rastro dos materiais com o filtro "Materiais".
  await page.goto('/app/logs?tipo=materiais');
  await expect(page.getByText('Corrigiu o uso de “Fralda geriátrica G”').first()).toBeVisible();
  await expect(page.getByText('Cadastrou o material “Luva de procedimento”').first()).toBeVisible();
});

test('US2/US5: cuidador registra pela Rotina, vê só quantidades e não abre Materiais', at(390, 1440), async ({
  page,
  browser,
}, info) => {
  // Preparação pelo gestor (API), noutro contexto.
  const manager = await browser.newPage({ viewport: page.viewportSize() ?? undefined });
  await signIn(manager, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(manager).toHaveURL(/\/app$/);
  const id = (await api(manager, '/api/residents', { requestId: randomUUID(), data: { name: RESIDENT } }))
    .resident.id as string;
  for (const [name, category, unit, price] of [
    ['Fralda geriátrica M', 'Fraldas', 'unidade', 240],
    ['Luva de procedimento', 'Higiene', 'par', 60],
  ] as const) {
    await api(manager, '/api/supplies/items', { requestId: randomUUID(), name, category, unit, priceCents: price });
  }
  await manager.close();

  await signIn(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(page).toHaveURL(/\/app\/rotina$/);

  // US5: no PC, o atalho acima do título da Rotina; no celular, a bolinha "+" abre a folha com as
  // duas ações (2026-12-22). Escolhe o residente.
  if (isMobile(page)) {
    await page.getByRole('button', { name: 'Registrar material ou incluir atividade', exact: true }).click();
    await page.getByRole('dialog', { name: 'Registrar' }).getByRole('button', { name: /^Registrar material/ }).click();
  } else {
    await page.getByRole('button', { name: 'Registrar material', exact: true }).click();
  }
  const dialog = page.getByRole('dialog', { name: 'Registrar material' });
  await dialog.getByLabel(/^Residente/).selectOption({ label: RESIDENT });
  await dialog.getByText('Fralda geriátrica M').click();
  await expect(dialog.getByText(/R\$/)).toHaveCount(0); // o cuidador não vê preço
  await capture(page, info, '04-registrar-pela-rotina');
  expect(await smallTargets(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Uso registrado: Fralda geriátrica M · 1.')).toBeVisible();

  // Aba do perfil: só quantidades, lápis no próprio uso; perfil com quatro abas a 200%.
  await page.goto(`/app/residentes/${id}?aba=materiais`);
  await expect(page.getByRole('heading', { level: 2, name: 'Materiais' })).toBeVisible();
  await expect(page.getByText('1 unidade', { exact: true })).toBeVisible();
  await expect(page.locator('.sp-tab').getByText(/R\$/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Corrigir ou anular o uso das/ })).toHaveCount(1);
  await expect(page.getByRole('tab')).toHaveCount(4);
  await capture(page, info, '02-aba-materiais-cuidador');
  await zoomed(page, info, '02-aba-materiais-cuidador-200');

  // Menu "Materiais" acinzentado e a API de cadastro e fechamento recusada.
  const scope = isMobile(page) ? await openMore(page) : page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(scope.getByText('Materiais', { exact: true })).toBeVisible();
  await expect(scope.getByRole('link', { name: 'Materiais' })).toHaveCount(0);
  for (const path of ['/api/supplies/items', '/api/supplies/closing']) {
    const response = await page.request.get(path);
    expect(response.status()).toBe(403);
  }
  const tab = await (await page.request.get(`/api/supplies/residents/${id}`)).text();
  expect(tab).not.toMatch(/priceCents|unitPriceCents|valueCents/);
});
