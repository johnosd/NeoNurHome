import { expect, test } from '@playwright/test';

// 003-landing-seo-conversao (US1): CTAs de WhatsApp na prévia real, nas três larguras.
const MESSAGE =
  'Olá! Vim pelo site e gostaria de informações sobre a Casa de Repouso Belotti.';
const WITH_MESSAGE = `https://wa.me/5531984616431?text=${encodeURIComponent(MESSAGE)}`;

test.beforeEach(async ({ context }) => {
  await context.route(/^https:\/\/www\.google\.com\/maps\?/, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="pt-BR"><title>Mapa simulado</title><body><p>Mapa simulado.</p></body></html>',
    }),
  );
});

test('SC-001/FR-001/003: CTA visible without scrolling, message in header, hero and floating links', async ({
  page,
}, info) => {
  await page.goto('/');
  const header = page
    .getByRole('banner')
    .getByRole('link', { name: 'WhatsApp', exact: true });
  await expect(header).toBeInViewport();
  await expect(header).toHaveAttribute('href', WITH_MESSAGE);
  const hero = page.locator('#inicio').getByRole('link', {
    name: 'Falar no WhatsApp',
  });
  await expect(hero).toHaveAttribute('href', WITH_MESSAGE);
  await expect(
    page.getByRole('link', { name: 'Abrir conversa no WhatsApp' }),
  ).toHaveAttribute('href', WITH_MESSAGE);
  await expect(
    page.getByRole('link', { name: 'Conversar pelo WhatsApp' }),
  ).toHaveAttribute('href', 'https://wa.me/5531984616431');
  await expect(
    page.locator('#inicio .hero-tagline'),
  ).toHaveText('Casa de repouso em Contagem e região de BH');
  await page.screenshot({
    path: `../.sdd/specs/003-landing-seo-conversao/screenshots/topo-${info.project.name}.png`,
  });
});

test('FR-002/FR-008: floating button stays visible, does not cover the footer controls; team access only in the footer', async ({
  page,
}, info) => {
  await page.goto('/');
  const floating = page.getByRole('link', { name: 'Abrir conversa no WhatsApp' });
  await expect(floating).toBeInViewport();
  const box = await floating.boundingBox();
  expect(box && box.width >= 44 && box.height >= 44).toBe(true);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(floating).toBeInViewport();
  const floatBox = await floating.boundingBox();
  for (const control of [
    page.getByRole('contentinfo').getByRole('link', { name: 'Instagram' }),
    page.getByRole('contentinfo').getByRole('button', { name: 'Acesso da equipe' }),
    page.getByRole('contentinfo').getByRole('link', { name: 'Voltar ao início' }),
  ]) {
    await expect(control).toBeInViewport();
    const other = await control.boundingBox();
    const overlap =
      floatBox &&
      other &&
      floatBox.x < other.x + other.width &&
      floatBox.x + floatBox.width > other.x &&
      floatBox.y < other.y + other.height &&
      floatBox.y + floatBox.height > other.y;
    expect(overlap).toBeFalsy();
  }
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Acesso da equipe' }),
  ).toHaveCount(0);
  await page.screenshot({
    path: `../.sdd/specs/003-landing-seo-conversao/screenshots/rodape-${info.project.name}.png`,
  });
});

test('SC-009: 200 percent text zoom keeps CTAs usable, without horizontal scroll', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'WhatsApp', exact: true }),
  ).toBeInViewport();
  await expect(
    page.getByRole('link', { name: 'Abrir conversa no WhatsApp' }),
  ).toBeInViewport();
});

test('FR-002/SC-009: floating button is reachable and focusable by keyboard', async ({
  page,
}) => {
  await page.goto('/');
  const floating = page.getByRole('link', { name: 'Abrir conversa no WhatsApp' });
  await floating.focus();
  await expect(floating).toBeFocused();
  await expect(floating).toHaveCSS('outline-style', 'solid');
});

test('FR-006: phone in the contact section starts a call', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.locator('#contato').getByRole('link', { name: '(31) 98461-6431' }),
  ).toHaveAttribute('href', 'tel:+5531984616431');
});

test('FR-002: floating button does not cover the hero video control', async ({
  page,
}) => {
  await page.goto('/');
  const floating = page.getByRole('link', { name: 'Abrir conversa no WhatsApp' });
  const control = page.getByRole('button', { name: /vídeo/ });
  await control.scrollIntoViewIfNeeded();
  // Alinha o fim do topo com o fim da janela: pior caso de sobreposição.
  await page.evaluate(() => {
    const hero = document.getElementById('inicio') as HTMLElement;
    window.scrollTo(0, hero.getBoundingClientRect().bottom + window.scrollY - window.innerHeight);
  });
  const a = await floating.boundingBox();
  const b = await control.boundingBox();
  expect(a && b).toBeTruthy();
  if (a && b) {
    const overlap =
      a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    expect(overlap).toBe(false);
  }
});
test.describe('FR-018/FR-022/FR-023: conteúdo no HTML sem JavaScript, prévia fora dos buscadores', () => {
  test.use({ javaScriptEnabled: false });

  test('the server delivers the main content without running JavaScript', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Casa de Repouso Belotti' }),
    ).toBeVisible();
    await expect(page.locator('.hero-tagline')).toHaveText(
      'Casa de repouso em Contagem e região de BH',
    );
    await expect(
      page.getByRole('heading', { name: 'Encontre a casa.' }),
    ).toBeVisible();
    await expect(
      page.getByText('Rua São Geraldo, 150 — Bairro Nossa Senhora do Carmo'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: '(31) 98461-6431' })).toHaveAttribute(
      'href',
      'tel:+5531984616431',
    );
    await expect(page.locator('link[rel="canonical"], meta[property^="og:"], script[type="application/ld+json"]')).toHaveCount(0);
  });

  test('robots.txt blocks everything and sitemap does not exist in the preview', async ({
    request,
  }) => {
    const robots = await request.get('/robots.txt');
    expect(await robots.text()).toContain('Disallow: /');
    expect(robots.headers()['x-robots-tag']).toContain('noindex');
    expect((await request.get('/sitemap.xml')).status()).toBe(404);
  });
});

test('FR-016/FR-023: /privacidade shows the standard notice in the preview, stays noindex and is linked from the footer', async ({
  page,
  request,
}, info) => {
  const response = await request.get('/privacidade');
  expect(response.status()).toBe(200);
  expect(response.headers()['x-robots-tag']).toContain('noindex');
  await page.goto('/');
  await page
    .getByRole('contentinfo')
    .getByRole('link', { name: 'Privacidade' })
    .click();
  await expect(page).toHaveURL(/\/privacidade$/);
  await expect(page).toHaveTitle(/^Privacidade — Casa de Repouso Belotti/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeVisible();
  await expect(page.getByText('Atualizado em 06/12/2026')).toBeVisible();
  await expect(page.getByText(/Lei 13\.709\/2018/)).toBeVisible();
  // Sem medição ativa, nenhum aviso de cookies nem botão de preferências.
  await expect(page.getByRole('region', { name: 'Aviso de cookies' })).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  await page.screenshot({
    path: `../.sdd/specs/003-landing-seo-conversao/screenshots/privacidade-${info.project.name}.png`,
    fullPage: true,
  });
});
