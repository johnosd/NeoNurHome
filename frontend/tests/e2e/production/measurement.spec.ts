import { expect, type Page, test } from '@playwright/test';

// 003 US2 (ADR-008) em produção SINTÉTICA: nada do Google antes do aceite; conversão após o aceite.
const MEASUREMENT_HOSTS =
  /(googletagmanager\.com|google-analytics\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com)/;

async function isolate(page: Page) {
  const measured: string[] = [];
  await page.context().route(/^https:\/\/www\.google\.com\/maps\?/, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Mapa simulado</title><p>Mapa simulado.</p>',
    }),
  );
  await page.context().route(MEASUREMENT_HOSTS, (route) => {
    measured.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: '',
    });
  });
  await page.context().route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp interceptado em teste' }),
  );
  return measured;
}

const region = (page: Page) =>
  page.getByRole('region', { name: 'Aviso de cookies' });
const layer = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map(
      (entry) => Array.from(entry),
    ),
  );

test('SC-003 FR-010/011: no Google request before the choice or after declining, even after reloading', async ({
  page,
}) => {
  const measured = await isolate(page);
  await page.goto('/');
  await expect(region(page)).toBeVisible();
  await page.getByRole('link', { name: 'Abrir conversa no WhatsApp' }).evaluate(
    (link) => link.addEventListener('click', (e) => e.preventDefault(), { once: true }),
  );
  await page.getByRole('link', { name: 'Abrir conversa no WhatsApp' }).click();
  await page.waitForTimeout(300);
  expect(measured).toEqual([]);
  await region(page).getByRole('button', { name: 'Recusar' }).click();
  await expect(region(page)).toHaveCount(0);
  await page.reload();
  await expect(region(page)).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(measured).toEqual([]);
  expect(await layer(page)).toEqual([]);
});

test('US2/AC3+AC4 FR-014/015: accepting loads the tag once and each WhatsApp click is exactly one conversion', async ({
  page,
}) => {
  const measured = await isolate(page);
  const violations: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) =>
      (window as unknown as { __csp: string[] }).__csp.push(
        `${event.violatedDirective} ${event.blockedURI}`,
      ),
    );
    (window as unknown as { __csp: string[] }).__csp = [];
  });
  await page.goto('/');
  await region(page).getByRole('button', { name: 'Aceitar' }).click();
  await expect(region(page)).toHaveCount(0);
  await expect
    .poll(() => measured.filter((url) => url.includes('gtag/js?id=G-TEST1234')).length)
    .toBe(1);
  const popup = page.waitForEvent('popup');
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'WhatsApp', exact: true })
    .click();
  await (await popup).close();
  const events = (await layer(page)).filter((entry) => entry[0] === 'event');
  expect(events.map((entry) => entry[1])).toEqual(['whatsapp_click', 'conversion']);
  expect(events[1][2]).toMatchObject({ send_to: 'AW-123456789/TestLabel_1' });
  violations.push(
    ...(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)),
  );
  expect(violations).toEqual([]);
});

test('FR-013: preferences reopen the notice; revoking stops events and removes measurement cookies', async ({
  page,
}) => {
  const measured = await isolate(page);
  await page.goto('/');
  await region(page).getByRole('button', { name: 'Aceitar' }).click();
  await expect.poll(() => measured.length).toBeGreaterThan(0);
  await page.evaluate(() => {
    for (const cookie of ['_ga=1', '_ga_TEST1234=1', '_gcl_au=1', 'outro=1']) {
      // biome-ignore lint/suspicious/noDocumentCookie: semeia cookies de medição para provar a revogação.
      document.cookie = `${cookie}; path=/`;
    }
  });
  const preferences = page
    .getByRole('contentinfo')
    .getByRole('button', { name: 'Preferências de cookies' });
  await preferences.click();
  await expect(region(page)).toBeFocused();
  await region(page).getByRole('button', { name: 'Recusar' }).click();
  await expect(region(page)).toHaveCount(0);
  await expect(preferences).toBeFocused();
  expect(await page.evaluate(() => document.cookie)).toBe('outro=1');
  const before = (await layer(page)).length;
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Abrir conversa no WhatsApp' }).click();
  await (await popup).close();
  const after = (await layer(page)).slice(before);
  expect(after.filter((entry) => entry[0] === 'event')).toEqual([]);
});

test('CSP: production with measurement allows only the listed Google origins', async ({
  request,
}) => {
  const policy = (await request.get('/')).headers()['content-security-policy'];
  expect(policy).toContain('https://www.googletagmanager.com');
  expect(policy).not.toContain("'unsafe-inline'");
  expect(policy).not.toContain("'unsafe-eval'");
});

test('US2/AC8 FR-016: /privacidade shows the approved notice and links back; the footer offers it', async ({
  page,
}) => {
  await isolate(page);
  await page.goto('/');
  await region(page).getByRole('link', { name: /privacidade/i }).click();
  await expect(page).toHaveURL(/\/privacidade$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeVisible();
  await expect(page.getByText('Controlador sintético de teste')).toBeVisible();
  await expect(page.getByText('Atualizado em 06/12/2026')).toBeVisible();
  await expect(page).toHaveTitle(/^Privacidade — Casa de Repouso Belotti/);
  await page.getByRole('link', { name: /Página inicial/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'Privacidade' }),
  ).toHaveAttribute('href', '/privacidade');
});

test('SC-009: notice and floating button never overlap; buttons are large enough; no horizontal scroll', async ({
  page,
}, info) => {
  await isolate(page);
  await page.goto('/');
  await expect(region(page)).toBeVisible();
  const notice = (await region(page).boundingBox()) as NonNullable<
    Awaited<ReturnType<ReturnType<Page['locator']>['boundingBox']>>
  >;
  const float = await page
    .getByRole('link', { name: 'Abrir conversa no WhatsApp' })
    .boundingBox();
  expect(float && float.y + float.height <= notice.y).toBe(true);
  for (const name of ['Recusar', 'Aceitar']) {
    const box = await region(page).getByRole('button', { name }).boundingBox();
    expect(box && box.height >= 44 && box.width >= 44).toBe(true);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(
    page.getByRole('contentinfo').getByRole('button', { name: 'Acesso da equipe' }),
  ).toBeInViewport();
  const footerButton = await page
    .getByRole('contentinfo')
    .getByRole('button', { name: 'Preferências de cookies' })
    .boundingBox();
  expect(footerButton && footerButton.y + footerButton.height <= notice.y).toBe(true);
  await page.screenshot({
    path: `../.sdd/specs/003-landing-seo-conversao/screenshots/cookies-${info.project.name}.png`,
  });
});

test('US3/AC1-AC4 FR-018/020/021/022: production HTML has content, canonical, Open Graph, JSON-LD, robots and sitemap', async ({
  request,
}) => {
  const html = await (await request.get('/')).text();
  expect(html).toContain('<h1 id="hero-title">Casa de Repouso Belotti</h1>');
  expect(html).toContain('Encontre a casa.');
  expect(html).toContain(
    '<link rel="canonical" href="https://casaderepousobelotti.com.br/">',
  );
  expect(html).toContain('<meta property="og:title" content="Casa de Repouso Belotti');
  expect(html).toContain('<link rel="icon"');
  const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html);
  expect(ld).not.toBeNull();
  const data = JSON.parse((ld as RegExpExecArray)[1]);
  expect(data['@type']).toBe('LocalBusiness');
  expect(data.telephone).toBe('+5531984616431');
  expect(data.address.addressLocality).toBe('Contagem');
  const response = await request.get('/');
  expect(response.headers()['x-robots-tag'] ?? '').not.toContain('noindex');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Allow: /');
  expect(robots).toContain('Sitemap: https://casaderepousobelotti.com.br/sitemap.xml');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('<loc>https://casaderepousobelotti.com.br/</loc>');
  expect(sitemap).toContain('<loc>https://casaderepousobelotti.com.br/privacidade</loc>');
});
