import { expect, test } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  await context.route(/^https:\/\/www\.google\.com\/maps\?/, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>Mapa simulado.</p>' }),
  );
});

test('supplied photos load, identified founders appear and care has no collective team photo', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.hero-intro')).toContainText('Desde 2016');
  await expect(page.locator('#a-casa')).toContainText(
    'moradia permanente, hospedagem temporária e diária',
  );
  await expect(page.locator('main')).not.toContainText('Vivarte');
  for (const number of [1, 2, 3]) {
    const photo = page.locator(`#estrutura img[src="/media/ambiente-${number}.webp"]`);
    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(960);
  }
  const portrait = page.getByAltText(
    'Douglas Alexandre, cofundador e gestor da Casa de Repouso Belotti.',
  );
  await portrait.scrollIntoViewIfNeeded();
  await expect
    .poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: 'Daiane Belotti' })).toBeVisible();
  const daiane = page.getByAltText(
    'Daiane Belotti, enfermeira e cofundadora da Casa de Repouso Belotti.',
  );
  await daiane.scrollIntoViewIfNeeded();
  await expect
    .poll(() => daiane.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.getByText('Foto de Daiane Belotti em breve')).toHaveCount(0);
  await expect(page.locator('#equipe img, #equipe .media-placeholder')).toHaveCount(0);
  await expect(page.locator('#equipe')).toContainText('plano de cuidado');
  await expect(page.getByRole('link', { name: 'Conversar pelo WhatsApp' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('failed supplied photo preserves its description and contact', async ({ page }) => {
  await page.route('**/media/ambiente-1.webp', (route) =>
    route.fulfill({ status: 404, body: 'Image unavailable in test' }),
  );
  await page.goto('/');
  await page.locator('#estrutura').scrollIntoViewIfNeeded();
  await expect(page.locator('#estrutura .media-placeholder')).toBeVisible();
  await expect(page.locator('#estrutura')).toContainText(
    'Encontros e atividades fazem parte do dia a dia na Belotti.',
  );
  await expect(page.getByRole('link', { name: 'Conversar pelo WhatsApp' })).toHaveAttribute(
    'href',
    'https://wa.me/5531984616431',
  );
});
