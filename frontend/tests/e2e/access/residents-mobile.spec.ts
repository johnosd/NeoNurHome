import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, type TestInfo, test } from '@playwright/test';
import { ACCOUNTS, at, noHorizontalScroll, reseed, signIn } from './support';

// 008: residentes no celular ponta a ponta (390 px): passo a passo, lista/cards e ＋, edição em
// sanfona por ?secao=, tela do residente e percentual. Em 768/1440 px os fluxos do PC ficam em
// residents.spec.ts e cep.spec.ts (R-011). CEP pelo serviço FALSO (scripts/dev/fake-cep.py).
// Dados FICTÍCIOS; o seed limpa os residentes a cada teste.

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '008-residentes-celular', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage: true });
}

async function asGestor(page: Page) {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
}

/** Data de alguns dias atrás, no formato do campo de data. */
function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

async function next(page: Page, label = 'Continuar') {
  await page.getByRole('button', { name: label, exact: true }).click();
}

test('US1: cadastro inteiro pelo passo a passo, com foto e CEP, até a tela do residente', at(390), async ({
  page,
}, info) => {
  await asGestor(page);
  await page.goto('/app/residentes');
  await capture(page, info, 'lista-vazia');
  await page.getByRole('link', { name: 'Cadastrar residente', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/residentes\/novo$/);

  const name = page.getByLabel('Qual é o nome completo do residente?');
  await expect(page.getByText('Pergunta 1 de 14')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await name.fill('Maria Aparecida Souza');
  await noHorizontalScroll(page);
  await capture(page, info, 'passo-nome');
  await next(page);

  await expect(page.getByText('✓ Salvo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pular esta pergunta' })).toBeVisible();
  await capture(page, info, 'passo-foto');
  await page.locator('.rs-wz input[type=file]').setInputFiles({ name: 'rosto.png', mimeType: 'image/png', buffer: PNG });
  // 2026-12-22: a foto passa pelo quadrado-guia de enquadramento antes de ser enviada.
  const frame = page.getByRole('dialog', { name: 'Enquadrar a foto' });
  await expect(frame).toBeVisible();
  await capture(page, info, 'passo-foto-enquadrar');
  await frame.getByRole('button', { name: 'Usar esta foto' }).click();

  await page.getByLabel(/prefere ser chamad/).fill('Dona Cida');
  await next(page);
  await page.getByLabel('Qual é a data de nascimento?').fill('1941-03-14');
  await next(page);
  await page.getByRole('radio', { name: 'Feminino' }).click(); // avança sozinho
  await page.getByLabel('Qual é o CPF?').fill('529.982.247-25');
  await next(page);

  const cep = page.locator('#address-postalCode');
  await expect(page.getByLabel('Qual é o CEP do endereço de Dona Cida?')).toBeVisible();
  await cep.pressSequentially('30140071');
  await expect(page.getByText('Rua Fictícia 30140071')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Corrigir endereço' })).toBeVisible();
  await page.getByLabel('Número').fill('120');
  await noHorizontalScroll(page);
  await capture(page, info, 'passo-cep');
  await next(page);

  await page.getByLabel('Em qual acomodação Dona Cida vai ficar?').fill('8');
  await next(page);
  await page.getByLabel('Qual é a data de entrada?').fill(daysAgo(30));
  await next(page);
  await page.getByRole('radio', { name: 'Grau II', exact: true }).click();
  await page.getByRole('radio', { name: 'Nenhuma alergia relatada' }).click();
  await page.getByLabel('Quem é o responsável por Dona Cida?').fill('Paulo Souza');
  await next(page);
  await capture(page, info, 'passo-vinculo');
  await page.getByRole('radio', { name: 'Filho(a)' }).click();
  await page.getByLabel('Qual é o telefone de Paulo?').fill('19999990000');
  await next(page, 'Concluir');

  await expect(page.getByRole('heading', { name: 'Cadastro de Dona Cida salvo' })).toBeVisible();
  const fill = page.getByRole('region', { name: 'Preenchimento do cadastro' });
  await expect(fill).toContainText('Cadastro preenchido');
  await expect(fill).toContainText('52%');
  await expect(page.getByRole('link', { name: /Dados pessoais/ })).toContainText('6 de 7 preenchidos');
  await noHorizontalScroll(page);
  await capture(page, info, 'passo-fim');

  await page.getByRole('link', { name: 'Abrir perfil de Dona Cida' }).click();
  await expect(page).toHaveURL(/\/app\/residentes\/[0-9a-f-]{36}$/);
  const card = page.getByRole('region', { name: 'Identificação' });
  await expect(card.getByRole('heading', { level: 1 })).toHaveText('Maria Aparecida Souza');
  await expect(card).toContainText('“Dona Cida”');
  await expect(card).toContainText('Acomodação 8');
  await expect(card).toContainText('Grau II');
  const photo = card.locator('img[src*="/files/"]');
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await noHorizontalScroll(page);
  await capture(page, info, 'perfil');

  await card.getByRole('link', { name: /Ver QR/ }).click();
  await expect(page).toHaveURL(/\/qr$/);
  await expect(page.getByRole('link', { name: 'Baixar QR' })).toBeVisible();
});

test('US1/US2: cadastro interrompido fica "incompleto"; lista/cards lembrados e ＋ só em Ativos', at(390), async ({
  page,
}, info) => {
  await asGestor(page);
  await page.goto('/app/residentes/novo');
  await page.getByLabel('Qual é o nome completo do residente?').fill('José Almeida Teste');
  await next(page);
  await expect(page.getByText('✓ Salvo')).toBeVisible();
  await page.getByRole('link', { name: 'Sair' }).click();

  await expect(page).toHaveURL(/\/app\/residentes$/);
  const item = page.getByRole('link', { name: /José Almeida Teste/ });
  await expect(item).toContainText('Cadastro incompleto · 4%');
  await expect(page.getByRole('button', { name: 'Ativos (1)' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'lista');

  await page.getByRole('button', { name: 'Cards' }).click();
  await expect(item).toContainText('Incompleto · 4%');
  await capture(page, info, 'lista-cards');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cards' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByLabel('Buscar por nome ou prontuário').fill('zzz');
  await expect(page.getByText('Nenhum residente encontrado para “zzz”.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar busca' }).first().click();
  await expect(item).toBeVisible();

  await page.getByRole('button', { name: /^Arquivados/ }).click();
  await expect(page.getByText('Nenhum residente arquivado.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cadastrar residente', exact: true })).toHaveCount(0);
});

test('US3/US4: "Editar" da seção abre a sanfona nela; salvar volta ao perfil; menu ⋯ pelo teclado', at(390), async ({
  page,
}, info) => {
  await asGestor(page);
  await page.goto('/app/residentes/novo');
  await page.getByLabel('Qual é o nome completo do residente?').fill('Ana Fictícia');
  await next(page);
  await expect(page.getByText('✓ Salvo')).toBeVisible();
  const id = (
    await page.evaluate(async () => (await (await fetch('/api/residents')).json()).residents[0].id)
  ) as string;
  await page.goto(`/app/residentes/${id}`);

  const fill = page.getByRole('region', { name: 'Preenchimento do cadastro' });
  await expect(fill).toContainText('Faltam: Foto, Data de nascimento, CPF, Endereço');
  await page.getByRole('button', { name: /^Saúde e dependência/ }).click();
  await page.getByRole('link', { name: 'Editar Saúde e dependência' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}/editar\\?secao=health$`));
  await expect(page.getByRole('button', { name: /^Saúde/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: /^Dados pessoais/ })).toHaveAttribute('aria-expanded', 'false');
  await page.getByLabel('Grau de dependência').selectOption('Grau I');
  await expect(page.getByRole('button', { name: /^Saúde/ })).toContainText('1 de 7 preenchidos');
  await noHorizontalScroll(page);
  await capture(page, info, 'edicao-sanfona');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}$`));
  await expect(page.getByRole('region', { name: 'Identificação' })).toContainText('Grau I');

  const more = page.getByRole('button', { name: 'Mais ações' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Histórico de alterações' })).toBeFocused();
  await capture(page, info, 'perfil-menu');
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
});

test('texto a 200%: lista, passo a passo e tela do residente sem rolagem horizontal', at(390), async ({
  page,
}, info) => {
  await asGestor(page);
  const zoom = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  await page.goto('/app/residentes/novo');
  await zoom();
  await page.getByLabel('Qual é o nome completo do residente?').fill('Benedita Moraes Fictícia');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-passo');
  await next(page);
  await expect(page.getByText('✓ Salvo')).toBeVisible();

  await page.goto('/app/residentes');
  await zoom();
  await expect(page.getByRole('link', { name: /Benedita Moraes Fictícia/ })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-lista');

  await page.getByRole('link', { name: /Benedita Moraes Fictícia/ }).click();
  await zoom();
  await expect(page.getByRole('region', { name: 'Identificação' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-perfil');
});
