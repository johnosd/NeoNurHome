import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Locator, type Page, type TestInfo, test } from '@playwright/test';
import { ACCOUNTS, noHorizontalScroll, reseed, signIn } from './support';

// 007: busca de endereço pelo CEP ponta a ponta, com o serviço FALSO de scripts/dev/fake-cep.py
// (o serviço real nunca é chamado). Dados fictícios.

const SEARCHING = 'Buscando o endereço…';
const NOT_FOUND = 'CEP não encontrado. Preencha o endereço à mão.';
const UNAVAILABLE = 'Não foi possível buscar o CEP agora. Preencha o endereço à mão.';

test.beforeEach(() => reseed());

// 008 (R-011): abaixo de 768 px o cadastro novo é o passo a passo, que tem o CEP coberto por
// residents-mobile.spec.ts; aqui fica o formulário em abas (768 e 1440 px).
test.skip(
  ({ viewport }) => (viewport?.width ?? 0) < 768,
  'Formulário do PC; o CEP no celular é coberto por residents-mobile.spec.ts (008, R-011).',
);

async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '007-busca-cep', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage: true });
}

async function openNewForm(page: Page) {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/app/residentes/novo');
  await expect(page.locator('#address-postalCode')).toBeVisible();
}

const field = (page: Page, name: string, prefix = 'address') =>
  page.locator(`[id="${prefix}-${name}"]`);

async function typeCep(cep: Locator, value: string) {
  await cep.fill('');
  await cep.pressSequentially(value);
}

test('US1: preenche, troca, avisa e salva o endereço do residente', async ({ page }, info) => {
  await openNewForm(page);
  const cep = field(page, 'postalCode');
  await expect(page.getByText(/Preenchimento manual/)).toHaveCount(0);

  await typeCep(cep, '77777000'); // o falso demora 2 s
  await expect(page.getByText(SEARCHING)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar cadastro' })).toBeEnabled();
  await capture(page, info, 'buscando');
  await expect(field(page, 'street')).toHaveValue('Rua Fictícia 77777000');
  await expect(field(page, 'neighborhood')).toHaveValue('Bairro Exemplo');
  await expect(field(page, 'city')).toHaveValue('Cidade Teste');
  await expect(field(page, 'state')).toHaveValue('SP');
  await expect(field(page, 'country')).toHaveValue('Brasil');
  await expect(field(page, 'number')).toBeFocused();
  // FR-019: o que veio do CEP fica bloqueado; número e complemento, livres.
  for (const name of ['street', 'neighborhood', 'city', 'country']) {
    await expect(field(page, name)).not.toBeEditable();
  }
  await expect(field(page, 'state')).toBeDisabled();
  await expect(field(page, 'complement')).toBeEditable();
  await expect(page.getByRole('button', { name: 'Corrigir endereço' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'bloqueado');
  await page.keyboard.type('42');
  await field(page, 'complement').fill('Casa 2');

  await typeCep(cep, '32040000'); // trocar o CEP: novo endereço, sem o número antigo
  await expect(field(page, 'street')).toHaveValue('Rua Fictícia 32040000');
  await expect(field(page, 'number')).toHaveValue('');
  await expect(field(page, 'complement')).toHaveValue('');

  await typeCep(cep, '99999999');
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(field(page, 'street')).toHaveValue('Rua Fictícia 32040000');
  await expect(field(page, 'street')).toBeEditable(); // outro CEP no campo: nada travado
  await noHorizontalScroll(page);
  await capture(page, info, 'nao-encontrado');

  await typeCep(cep, '88888888');
  await expect(page.getByText(UNAVAILABLE)).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'indisponivel');

  await field(page, 'number').fill('55');
  await typeCep(cep, '35500000'); // CEP de cidade: mantém rua, bairro e número
  await expect(field(page, 'city')).toHaveValue('Cidade Única');
  await expect(field(page, 'street')).toHaveValue('Rua Fictícia 32040000');
  await expect(field(page, 'number')).toHaveValue('55');

  await page.getByLabel(/Nome completo/).fill('Maria Fictícia da Silva');
  await page.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(page).toHaveURL(/\/app\/residentes\/[0-9a-f-]{36}$/);
  const saved = await page.request.get(`/api/residents/${page.url().split('/').pop()}`);
  expect((await saved.json()).resident.data.address).toEqual({
    postalCode: '35500000',
    street: 'Rua Fictícia 32040000',
    number: '55',
    neighborhood: 'Bairro Exemplo',
    city: 'Cidade Única',
    state: 'MG',
    country: 'Brasil',
  });

  // Cadastro salvo com CEP abre bloqueado; "Corrigir endereço" libera e a correção é salva.
  await page.goto(`${page.url()}/editar`);
  await expect(field(page, 'city')).not.toBeEditable();
  await expect(field(page, 'state')).toBeDisabled();
  await page.getByRole('button', { name: 'Corrigir endereço' }).click();
  await expect(field(page, 'street')).toBeFocused();
  await expect(field(page, 'state')).toBeEnabled();
  await field(page, 'city').fill('Cidade Corrigida');
  await page.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(page).toHaveURL(/\/app\/residentes\/[0-9a-f-]{36}$/);
  const again = await page.request.get(`/api/residents/${page.url().split('/').pop()}`);
  expect((await again.json()).resident.data.address.city).toBe('Cidade Corrigida');
});

test('US2: cada responsável recebe o seu endereço; copiar não busca', async ({ page }, info) => {
  await openNewForm(page);
  let lookups = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/residents/cep-lookup')) lookups += 1;
  });
  await typeCep(field(page, 'postalCode'), '32040000');
  await expect(field(page, 'street')).toHaveValue('Rua Fictícia 32040000');

  await page.getByRole('tab', { name: /Responsáveis/ }).click();
  const add = page.getByRole('button', { name: /Adicionar responsável/ });
  await add.click();
  await add.click();
  const summaries = page.getByText('Endereço do responsável', { exact: true });
  await summaries.nth(0).click();
  await summaries.nth(1).click();
  await typeCep(field(page, 'postalCode', 'contacts.0.address'), '11111000');
  await expect(field(page, 'street', 'contacts.0.address')).toHaveValue('Rua Fictícia 11111000');
  await expect(field(page, 'number', 'contacts.0.address')).toBeFocused();
  await typeCep(field(page, 'postalCode', 'contacts.1.address'), '99999999');
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(field(page, 'street', 'contacts.0.address')).toHaveValue('Rua Fictícia 11111000');
  await expect(field(page, 'street', 'contacts.1.address')).toHaveValue('');
  await noHorizontalScroll(page);
  await capture(page, info, 'responsaveis');

  expect(lookups).toBe(3);
  await page.getByRole('button', { name: 'Copiar endereço do residente' }).nth(1).click();
  await expect(field(page, 'street', 'contacts.1.address')).toHaveValue('Rua Fictícia 32040000');
  await expect(page.getByText(NOT_FOUND)).toHaveCount(0);
  expect(lookups).toBe(3);
});

test('FR-017: só com o teclado e com texto a 200%, sem rolagem horizontal', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%';
    });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openNewForm(page);
  expect(await page.evaluate(() => document.documentElement.style.fontSize)).toBe('200%');

  // Chega ao CEP pelo Tab, digita e o foco segue para o número sem clique.
  await field(page, 'postalCode').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(field(page, 'postalCode')).toBeFocused();
  await page.keyboard.type('99999999');
  const notice = page.getByText(NOT_FOUND);
  await expect(notice).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-nao-encontrado');

  for (let i = 0; i < 8; i += 1) await page.keyboard.press('Backspace');
  await page.keyboard.type('88888888');
  await expect(page.getByText(UNAVAILABLE)).toBeVisible();
  await noHorizontalScroll(page);

  for (let i = 0; i < 8; i += 1) await page.keyboard.press('Backspace');
  await page.keyboard.type('32040000');
  const number = field(page, 'number');
  await expect(number).toBeFocused();
  // A barra de salvar (fixa no rodapé) não cobre o campo que recebeu o foco.
  await expect
    .poll(() =>
      number.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return top === el;
      }),
    )
    .toBe(true);
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-preenchido');
});
