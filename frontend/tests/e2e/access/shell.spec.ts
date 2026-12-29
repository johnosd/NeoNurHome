import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test, type TestInfo } from '@playwright/test';
import {
  ACCOUNTS,
  at,
  chip,
  home,
  isMobile,
  noHorizontalScroll,
  openMore,
  openSettings,
  reseed,
  signIn,
} from './support';

// 009: moldura por largura (barra lateral × barra inferior), Visão geral e Logs de ponta a ponta.

const ORIGIN = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;
// 010: com o módulo ligado (a prévia liga), "Cuidados" é um link. 018: "Materiais" também, para o
// gestor (a prévia liga os materiais); Medicação e Histórico seguem desativados.
const MODULES = ['Medicação'];

test.beforeEach(() => reseed());

async function capture(page: Page, info: TestInfo, name: string, fullPage = true) {
  const dir = resolve('..', '.sdd', 'specs', '009-tela-inicial-menu', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage });
}

async function asGestor(page: Page) {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(home(page)).toBeVisible();
}

async function createResident(page: Page, name: string): Promise<{ id: string; version: number }> {
  const response = await page.request.post('/api/residents', {
    headers: { Origin: ORIGIN },
    data: { requestId: randomUUID(), data: { name } },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).resident;
}

/** Nenhuma violação da política de conteúdo (o símbolo é pintado por máscara). */
function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) problems.push(message.text());
  });
  return problems;
}

test('US1/US2/US3: moldura da largura, Visão geral sem nomes e contagem da aba Ativos', async ({
  page,
}, info) => {
  const csp = watchConsole(page);
  await asGestor(page);
  await createResident(page, 'Maria Fictícia da Silva');
  await createResident(page, 'José Fictício Almeida');
  await page.reload();

  await expect(page.getByRole('main')).toContainText(/2\s*Residentes ativos/);
  await expect(page.locator('body')).not.toContainText('Fictíci'); // SC-005: só a contagem
  if (isMobile(page)) {
    await expect(page.getByRole('complementary')).toHaveCount(0);
    const bar = page.getByRole('navigation', { name: 'Navegação no celular' });
    await expect(bar.getByRole('link', { name: 'Painel' })).toHaveAttribute('aria-current', 'page');
    // 012 (R-016): com o módulo de cuidados ligado, a barra é Painel · Rotina · Mais.
    await expect(bar.getByRole('link', { name: 'Residentes' })).toHaveCount(0);
    for (const item of [bar.getByRole('link', { name: 'Rotina' }), bar.getByRole('button')]) {
      const box = await item.boundingBox();
      expect(box && box.height >= 44 && box.width >= 44).toBe(true);
    }
  } else {
    await expect(page.getByRole('navigation', { name: 'Navegação no celular' })).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    for (const label of MODULES) {
      await expect(nav.locator('[aria-disabled="true"]', { hasText: label })).toBeVisible();
      await expect(nav.getByRole('link', { name: label })).toHaveCount(0);
    }
    await expect(nav.getByRole('link', { name: 'Cuidados' })).toHaveAttribute('href', '/app/cuidados');
    await expect(nav.getByRole('link', { name: 'Materiais' })).toHaveAttribute('href', '/app/materiais');
    // 019: com o relatório ligado, "Relatórios" ocupa o lugar de "Histórico".
    await expect(nav.getByRole('link', { name: 'Relatórios' })).toHaveAttribute('href', '/app/relatorios');
    await expect(page.getByRole('complementary').getByRole('button', { name: 'Sair' })).toBeInViewport();
  }
  await noHorizontalScroll(page);
  await capture(page, info, 'visao-geral', false);

  // SC-004: a mesma contagem da lista de ativos. 014: com Cuidados ligado não há "Localizar
  // residente" na Visão geral; vai-se pelo menu (no celular, pela folha "Mais", R-016).
  await expect(page.getByRole('main').getByRole('link', { name: 'Localizar residente' })).toHaveCount(0);
  if (isMobile(page)) {
    await (await openMore(page)).getByRole('link', { name: 'Residentes' }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Residentes' })
      .click();
  }
  await expect(page).toHaveURL(/\/app\/residentes$/);
  if (isMobile(page)) {
    await expect(page.getByRole('button', { name: 'Ativos (2)' })).toBeVisible();
    // FR-010: o ＋ fica acima da barra, sem cobrir nenhum item.
    const fab = await page.locator('.rs-fab').boundingBox();
    const bar = await page.locator('.app-bottom').boundingBox();
    expect(fab && bar && fab.y + fab.height <= bar.y).toBe(true);
    await capture(page, info, 'residentes', false);
  } else {
    await expect(page.getByText('2 residentes')).toBeVisible();
  }
  expect(csp).toEqual([]);
});

test('US1/US3: só pelo teclado — módulos fora do Tab, chip e folha "Mais"', async ({ page }, info) => {
  await asGestor(page);
  const account = chip(page, 'Gestor de Teste');
  await account.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Alterar senha' })).toBeFocused();
  await capture(page, info, 'menu-perfil', false);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(account).toBeFocused();

  if (isMobile(page)) {
    const more = page.getByRole('button', { name: 'Mais', exact: true });
    await more.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Mais opções' });
    await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeFocused();
    await capture(page, info, 'mais', false);
    // Tab circula dentro da folha: depois de uma volta inteira o foco continua nela.
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(more).toBeFocused();
    // SC-001: cada destino a 2 toques.
    await (await openMore(page)).getByRole('link', { name: 'Alterar senha' }).click();
    await expect(page).toHaveURL(/\/app\/senha$/);
    await expect(page.getByRole('navigation', { name: 'Navegação no celular' })).toHaveCount(0);
  } else {
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    await nav.getByRole('link', { name: 'Residentes' }).focus();
    await page.keyboard.press('Tab');
    // 010: Cuidados entra na ordem do Tab; os módulos ainda desativados continuam de fora.
    await expect(nav.getByRole('link', { name: 'Cuidados' })).toBeFocused();
    await page.keyboard.press('Tab');
    // 018: Materiais (gestor) também entra; 019: e Relatórios. Medicação continua de fora.
    await expect(nav.getByRole('link', { name: 'Materiais' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', { name: 'Relatórios' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('link', { name: 'Configurações' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Contas' })).toBeFocused();
    await capture(page, info, 'contas', false);
  }
});

test('US4: alterar um residente aparece em Logs, com filtro e link para ele', at(390, 1440), async ({ page }, info) => {
  await asGestor(page);
  const resident = await createResident(page, 'Maria Fictícia da Silva');
  await createResident(page, 'José Fictício Almeida');
  const patched = await page.request.patch(`/api/residents/${resident.id}`, {
    headers: { Origin: ORIGIN },
    data: { requestId: randomUUID(), version: resident.version, data: { room: 'Quarto 3' } },
  });
  expect(patched.status()).toBe(200);

  await openSettings(page, 'Logs');
  const rows = page.locator('.logs-table tbody tr, .logs-cards li');
  await expect(rows.first()).toContainText('Alterou Acomodação');
  await expect(rows.first()).toContainText('(vazio) → “Quarto 3”');
  await expect(rows.first()).toContainText('Gestor de Teste');
  await expect(rows.filter({ hasText: 'Cadastrou residente' })).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Entrada' })).toHaveCount(1);
  await noHorizontalScroll(page);
  await capture(page, info, 'logs');

  // Filtrar por um residente mostra os mesmos eventos do histórico dele (SC-007).
  if (isMobile(page)) await page.getByRole('button', { name: /^Filtros/ }).click();
  await page.getByLabel('Residente', { exact: true }).selectOption({ label: 'Maria Fictícia da Silva' });
  await page.getByRole('button', { name: 'Filtrar' }).click();
  const history = await (await page.request.get(`/api/residents/${resident.id}/history`)).json();
  await expect(rows).toHaveCount(history.events.length);
  await rows.first().getByRole('link', { name: /Maria Fictícia da Silva/ }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${resident.id}$`));
});

test('FR-011: em telas baixas, "Sair" e o menu inteiro continuam à vista', at(1440), async ({ page }, info) => {
  await asGestor(page);
  const sizes: Array<[number, number]> = [
    [1366, 657],
    [1180, 700],
    [1024, 650],
    [1280, 600],
  ];
  const out = page.getByRole('complementary').getByRole('button', { name: 'Sair' });
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const path of ['/app', '/app/logs']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(out, `${path} em ${width}x${height}`).toBeInViewport({ ratio: 1 });
      // A partir de 650 px de altura nada precisa rolar; abaixo, o item atual fica à vista.
      if (height >= 650) {
        for (const name of ['Visão geral', 'Residentes', 'Configurações']) {
          await expect(nav.getByRole('link', { name })).toBeInViewport({ ratio: 1 });
        }
      }
      // No trilho (até 1199 px) os subitens não aparecem: vale o último item atual visível.
      // 0,9: a rolagem até o item pode deixar uma fração de pixel de fora.
      await expect(nav.locator('[aria-current="page"]:visible').last()).toBeInViewport({ ratio: 0.9 });
      await noHorizontalScroll(page);
    }
    if (width === 1366) await capture(page, info, 'tela-baixa-logs', false);
    if (width === 1024) {
      await page.goto('/app');
      await expect(page.getByRole('main')).toContainText('Residentes ativos');
      await capture(page, info, 'tela-baixa-visao-geral', false);
    }
  }
});

/** Campos dos filtros em que o valor não cabe: baixo demais para o texto, ou data estreita. */
async function clippedFields(page: Page): Promise<string[]> {
  return page.locator('.logs-filters :is(select, input)').evaluateAll((fields) =>
    fields.flatMap((field) => {
      const style = getComputedStyle(field);
      const size = Number.parseFloat(style.fontSize);
      const box = field.getBoundingClientRect();
      const extra = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'] as const;
      const needed = size * 1.2 + extra.reduce((sum, key) => sum + Number.parseFloat(style[key]), 0);
      const problems = [];
      if (box.height + 0.5 < needed) problems.push(`${field.id}: altura ${box.height} < ${needed}`);
      // "dd/mm/aaaa" com o ícone do calendário pede cerca de 8 vezes o tamanho da letra, fora a
      // margem interna do campo.
      const inside =
        box.width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      if (field.getAttribute('type') === 'date' && inside < size * 8) {
        problems.push(`${field.id}: espaço ${inside} < ${size * 8}`);
      }
      return problems;
    }),
  );
}

test('texto a 200%: filtros de Logs, rodapé da barra lateral e barra do celular sem corte', at(1440), async ({
  page,
}, info) => {
  await asGestor(page);
  const zoom = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  for (const [width, height] of [
    [390, 844],
    [320, 700],
    [768, 900],
    [1024, 650],
    [1200, 800],
    [1366, 657],
    [1920, 950],
  ] as Array<[number, number]>) {
    await page.setViewportSize({ width, height });
    await page.goto('/app/logs');
    await expect(page.getByRole('heading', { level: 1, name: 'Logs' })).toBeVisible();
    const mobile = width < 768;
    if (mobile) await page.getByRole('button', { name: /^Filtros/ }).click();
    expect.soft(await clippedFields(page), `filtros em ${width}px no tamanho normal`).toEqual([]);
    await zoom();
    expect.soft(await clippedFields(page), `filtros em ${width}px`).toEqual([]);
    // As três abas de Configurações inteiras na largura, inclusive a atual.
    const hiddenTabs = await page.locator('.config-tabs a').evaluateAll((tabs) =>
      tabs.flatMap((tab) =>
        tab.getBoundingClientRect().right > window.innerWidth + 0.5 ? [tab.textContent ?? ''] : [],
      ),
    );
    expect.soft(hiddenTabs, `abas em ${width}px`).toEqual([]);
    if (mobile) {
      // Cada rótulo da barra inferior numa linha só e dentro da tela.
      const broken = await page.locator('.app-bottom > *').evaluateAll((items) =>
        items.flatMap((item) => {
          const text = [...item.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
          if (!text) return [];
          const range = document.createRange();
          range.selectNodeContents(text);
          const lines = range.getClientRects().length;
          const out = item.getBoundingClientRect().right > window.innerWidth + 0.5;
          return lines > 1 || out ? [`${text.textContent}: ${lines} linhas${out ? ', fora' : ''}`] : [];
        }),
      );
      expect.soft(broken, `barra inferior em ${width}px`).toEqual([]);
      await capture(page, info, `texto200-logs-${width}`, false);
    } else {
      const cut = await page.locator('.app-side-foot > *').evaluateAll((items) => {
        const side = document.querySelector('.app-side') as HTMLElement;
        const limit = side.getBoundingClientRect().right;
        return items.flatMap((item) =>
          item.scrollWidth > item.clientWidth + 1 || item.getBoundingClientRect().right > limit
            ? [item.textContent ?? '']
            : [],
        );
      });
      expect.soft(cut, `rodapé da barra em ${width}px`).toEqual([]);
      if (width === 1024) await capture(page, info, 'texto200-logs-1024', false);
    }
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect.soft(extra, `rolagem lateral em ${width}px`).toBeLessThanOrEqual(0);
  }
});

test('SC-002: sem rolagem lateral em 320 e 1024 px e com o texto a 200%', at(1440), async ({ page }, info) => {
  await asGestor(page);
  const { id } = await createResident(page, 'Maria Fictícia da Silva');
  const screens = [
    '/app',
    '/app/residentes',
    `/app/residentes/${id}`,
    `/app/residentes/${id}/editar`,
    `/app/residentes/${id}/qr`,
    '/app/equipe',
    '/app/equipe/visibilidade',
    '/app/logs',
    '/app/senha',
  ];
  const widths = [page.viewportSize()?.width ?? 1440, 320, 1024];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    for (const zoom of ['100%', '200%']) {
      for (const path of screens) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        // Só o que está à mostra: o histórico fechado do perfil guarda o seu "Carregando".
        await expect(page.getByText('Carregando').filter({ visible: true })).toHaveCount(0);
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size;
        }, zoom);
        const extra = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect.soft(extra, `${path} em ${width}px a ${zoom}`).toBeLessThanOrEqual(0);
      }
    }
    if (width === 1024 && info.project.name === 'width-1440') {
      await page.goto('/app');
      await expect(page.getByRole('main')).toContainText('Residentes ativos');
      await capture(page, info, 'visao-geral-1024', false);
    }
  }
});
