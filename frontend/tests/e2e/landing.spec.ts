import { expect, test } from '@playwright/test';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';

test.beforeEach(async ({ context }) => {
  // The external provider is isolated in E2E; real rendering is checked separately.
  await context.route(/^https:\/\/www\.google\.com\/maps\?/, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="pt-BR"><title>Mapa simulado</title><body><p>Mapa simulado em teste automatizado.</p></body></html>',
    }),
  );
});

test('real preview is public, responsive, keyboard accessible and has safe error routes', async ({
  page,
  request,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Casa de Repouso Belotti' }),
  ).toBeVisible();
  await expect(
    page.getByText('Prévia de validação', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Encontre a casa.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Conversar pelo WhatsApp' }),
  ).toHaveAttribute('href', 'https://wa.me/5531984616431');
  await expect(
    page.getByText(
      'Rua São Geraldo, 150 — Bairro Nossa Senhora do Carmo, Contagem — MG',
    ),
  ).toBeVisible();
  await expect(page.getByText('Segunda a sexta, 8:00 às 18:00')).toBeVisible();
  const directions = page.getByRole('link', { name: 'Abrir no Google Maps' });
  const directionsUrl = new URL(
    (await directions.getAttribute('href')) as string,
  );
  expect(directionsUrl.searchParams.get('query')).toContain(
    'Rua São Geraldo, 150',
  );
  const frame = page.getByTitle(
    'Localização da Casa de Repouso Belotti no Google Maps',
  );
  await expect(frame).toHaveAttribute(
    'src',
    /^https:\/\/www\.google\.com\/maps\?/,
  );
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Pular para o conteúdo' }),
  ).toBeFocused();
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name: 'Contato', exact: true }).click();
  await expect(page).toHaveURL(/#contato$/);
  await expect
    .poll(async () =>
      page
        .locator('#contact-title')
        .evaluate((e) => Math.round(e.getBoundingClientRect().top)),
    )
    .toBeGreaterThan(85);
  const trigger = page
    .getByRole('button', { name: 'Acesso da equipe', exact: true })
    .first();
  await trigger.focus();
  await page.keyboard.press('Enter');
  const noticeId = await trigger.getAttribute('aria-controls');
  await expect(page.locator(`[id="${noticeId}"]`)).toContainText(
    'O acesso da equipe está em preparação.',
  );
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Fechar aviso' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('O acesso da equipe está em preparação.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('form,input[type=password]')).toHaveCount(0);
  for (const path of [
    '/login',
    '/api/unknown',
    '/content/belotti.preview.json',
    '/assets/missing.js',
  ])
    expect((await request.get(path)).status()).toBe(404);
  const api = await request.get('/api/public/site');
  expect(api.status()).toBe(200);
  expect(await api.text()).not.toContain('approval');
  expect(errors).toEqual([]);
  await page.goto('/');
  await page.screenshot({
    path: `../.sdd/specs/001-landing-institucional/screenshots/landing-${info.project.name}.png`,
    fullPage: true,
  });
});

test('supplied hero video plays silently for the viewport and supports pause and a static cover', async ({
  page,
}, info) => {
  const requestedVideos: string[] = [];
  page.on('request', (request) => {
    if (/\/media\/hero-.*\.mp4/.test(request.url()))
      requestedVideos.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  const video = page.locator('.hero-media video');
  const source =
    (info.project.use.viewport?.width ?? 1440) < 768
      ? '/media/hero-mobile.mp4'
      : '/media/hero-desktop.mp4';
  await expect(video).toHaveAttribute('src', source);
  await expect(video).toHaveJSProperty('muted', true);
  await expect(video).toHaveJSProperty('loop', true);
  await expect(video).toHaveJSProperty('playsInline', true);
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
  expect(requestedVideos.length).toBeGreaterThan(0);
  expect(requestedVideos.every((url) => url === source)).toBe(true);
  await page.getByRole('button', { name: 'Pausar vídeo' }).click();
  await expect(video).toHaveJSProperty('paused', true);
  await page.getByRole('button', { name: 'Reproduzir vídeo' }).click();
  await expect(video).toHaveJSProperty('paused', false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(video).toHaveJSProperty('paused', true);
  await expect(video).toHaveAttribute('preload', 'none');
  const cover = page.locator('.hero-poster');
  await expect(cover).toHaveAttribute('src', '/media/hero-capa.webp');
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test('valid synthetic contact points to WhatsApp without sending or contacting the external service', async ({
  page,
}) => {
  const site = approvedSiteFixture();
  // Only this test's public response is synthetic; real approval is never inferred.
  site.hero.video = null;
  await page.route('**/api/public/site', (route) =>
    route.fulfill({ json: site }),
  );
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Conversar pelo WhatsApp' });
  await expect(link).toHaveAttribute(
    'href',
    `https://wa.me/${site.contact.whatsappDigits}`,
  );
  await expect(page.getByText(site.contact.phoneLabel as string)).toBeVisible();
  await expect(page.getByText(/Nenhuma mensagem é enviada/)).toBeVisible();
  let destination = '';
  await page.context().route('https://wa.me/**', async (route) => {
    destination = route.request().url();
    await route.fulfill({ body: 'Synthetic intercepted navigation' });
  });
  const popup = page.waitForEvent('popup');
  await link.click();
  const opened = await popup;
  await opened.waitForLoadState('domcontentloaded');
  expect(destination).toBe(`https://wa.me/${site.contact.whatsappDigits}`);
  await opened.close();
});

test('failed video keeps poster fallback and contact navigation available', async ({
  page,
}) => {
  const site = approvedSiteFixture();
  site.hero.poster = {
    src: '/brand/belotti-colorido.png',
    alt: 'Synthetic poster made from brand asset',
  };
  await page.route('**/api/public/site', (route) =>
    route.fulfill({ json: site }),
  );
  await page.route('**/media/test-tour.mp4', (route) =>
    route.fulfill({ status: 404, body: 'No video in this synthetic test' }),
  );
  await page.goto('/');
  await expect(page.getByText(/Vídeo indisponível/)).toBeVisible();
  await expect(
    page.getByAltText('Synthetic poster made from brand asset'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Conversar pelo WhatsApp' }),
  ).toBeVisible();
});

test('reduced motion starts static and can explicitly play and pause a synthetic local video', async ({
  page,
}) => {
  const site = approvedSiteFixture();
  site.hero.poster = {
    src: '/brand/belotti-colorido.png',
    alt: 'Synthetic brand poster',
  };
  site.hero.video = { desktopSrc: '/media/e2e-only.mp4', mobileSrc: null };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/public/site', (route) =>
    route.fulfill({ json: site }),
  );
  await page.route('**/media/e2e-only.mp4', (route) =>
    route.fulfill({
      path: 'tests/e2e/fixtures/synthetic.mp4',
      contentType: 'video/mp4',
    }),
  );
  await page.goto('/');
  await expect(page.locator('video')).toHaveJSProperty('paused', true);
  await expect(
    page.getByRole('button', { name: 'Reproduzir vídeo' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reproduzir vídeo' }).click();
  await expect(
    page.getByRole('button', { name: 'Pausar vídeo' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Pausar vídeo' }).click();
  await expect(page.locator('video')).toHaveJSProperty('paused', true);
});

test('200 percent text zoom preserves reading and controls', async ({
  page,
}, info) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole('link', { name: 'Falar com a Casa de Repouso Belotti' }),
  ).toBeVisible();
  await page.screenshot({
    path: `../.sdd/specs/001-landing-institucional/screenshots/zoom-${info.project.name}.png`,
    fullPage: true,
  });
});
