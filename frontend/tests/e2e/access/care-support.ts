import { expect, type Locator, type Page } from '@playwright/test';

// Ajuda dos E2E do catálogo (010): cada cuidado é uma linha expansível e a lista é paginada
// (10 por página), então o cuidado certo se acha pela busca e se abre antes de usar as ações.

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A linha do cuidado, sem abrir (acha pela busca, com o título exato). */
export async function careRowClosed(page: Page, name: string): Promise<Locator> {
  await page.getByLabel('Buscar cuidado').fill(name);
  const row = page
    .locator('.care-acc')
    .filter({ has: page.locator('.care-acc-title', { hasText: new RegExp(`^${literal(name)}$`) }) });
  await expect(row).toHaveCount(1);
  return row;
}

/** A linha do cuidado, aberta: o resumo, os campos e as ações ficam à vista. */
export async function careRow(page: Page, name: string): Promise<Locator> {
  const row = await careRowClosed(page, name);
  if (!(await row.evaluate((node) => (node as HTMLDetailsElement).open))) {
    await row.locator('summary').click();
  }
  await expect(row.getByRole('button', { name: /^Prévia de / })).toBeVisible();
  return row;
}

/** 015: "Adicionar campo" abre o catálogo de variáveis; aqui se segue com um campo livre. */
export async function addFreeField(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Adicionar campo' }).click();
  await page.getByRole('button', { name: 'Usar um campo livre' }).click();
  await expect(page.getByLabel(/Nome do campo/)).toBeFocused();
}

/** 015: "Criar cuidado" abre já na busca de variáveis; aqui se segue com um campo livre. */
export async function newCareWithFreeField(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Criar cuidado' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Adicionar campo' })).toBeVisible();
  await page.getByRole('button', { name: 'Usar um campo livre' }).click();
  await expect(page.getByLabel(/Nome do campo/)).toBeFocused();
}

