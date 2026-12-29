import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Locator, type Page, type TestInfo, test } from '@playwright/test';
import { ACCOUNTS, at, noHorizontalScroll, reseed, signIn, signInCaregiver, signOut } from './support';

// 006: residentes ponta a ponta (quickstart §3, exceto câmera real e impressão física).
// Dados FICTÍCIOS; o seed limpa residentes e restaura a visibilidade padrão a cada teste.

const ORIGIN = `http://127.0.0.1:${process.env.E2E_ACCESS_PORT ?? '8767'}`;
const MASK = '***********';
// PNG 1×1 válido (a tela redimensiona a foto no navegador antes de enviar).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test.beforeEach(() => reseed());

// 008 (R-011): abaixo de 768 px a lista, o cadastro novo (passo a passo) e a edição (sanfona) têm
// o desenho do celular, coberto por residents-mobile.spec.ts; aqui nenhum teste roda em 390 px.

async function capture(page: Page, info: TestInfo, name: string) {
  const dir = resolve('..', '.sdd', 'specs', '006-residentes-cadastro-qr', 'screenshots', 'e2e');
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${name}-${info.project.name}.png`), fullPage: true });
}

async function asGestor(page: Page) {
  await signIn(page, ACCOUNTS.gestor.user, ACCOUNTS.gestor.password);
  await expect(page).toHaveURL(/\/app$/);
}

async function asCuidador(page: Page) {
  await signInCaregiver(page, ACCOUNTS.cuidador.user, ACCOUNTS.cuidador.password);
  await expect(page).toHaveURL(/\/app$/);
}

/** Cria pela API com a sessão da página (preparo rápido; o cadastro pela tela tem teste próprio). */
async function createResident(page: Page, data: Record<string, unknown>): Promise<string> {
  const response = await page.request.post('/api/residents', {
    headers: { Origin: ORIGIN },
    data: { requestId: randomUUID(), data },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).resident.id as string;
}

test('US1/US2: gestor cadastra com foto, CPF e anexo; perfil, QR e etiqueta', at(1440), async ({ page }, info) => {
  await asGestor(page);
  // 014: com Cuidados ligado a Visão geral não tem "Localizar residente"; vai-se pelo menu.
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Residentes' }).click();
  await expect(page).toHaveURL(/\/app\/residentes$/);
  // Lista vazia: o botão aparece no topo e no estado vazio.
  await page.getByRole('link', { name: /Cadastrar residente/ }).first().click();
  await expect(page).toHaveURL(/\/app\/residentes\/novo$/);

  await page.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(page.getByText('Informe o nome completo para salvar o cadastro.')).toBeVisible();

  await page.getByLabel(/Nome completo/).fill('Maria Fictícia da Silva');
  await page.locator('.rs-avatar-button input[type=file]').setInputFiles({
    name: 'foto.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  // 2026-12-22: antes de enviar, a foto passa pelo quadrado-guia de enquadramento.
  const frame = page.getByRole('dialog', { name: 'Enquadrar a foto' });
  await expect(frame).toBeVisible();
  await expect(frame.getByRole('button', { name: 'Usar esta foto' })).toBeEnabled();
  await capture(page, info, 'enquadrar-foto');
  await frame.getByRole('button', { name: 'Usar esta foto' }).click();
  await expect(frame).toBeHidden();
  await page.getByRole('textbox', { name: 'CPF' }).fill('529.982.247-25');
  await capture(page, info, 'cadastro-dados-pessoais');
  await page.getByRole('tab', { name: /Admissão e contrato/ }).click();
  await page.getByRole('textbox', { name: 'Acomodação' }).fill('Ala Norte 7');
  await page.getByRole('tab', { name: /Pertences e anexos/ }).click();
  const documents = page.getByRole('region', { name: 'Documentos digitalizados' });
  await documents.locator('input[type=file]').first().setInputFiles({
    name: 'rg.pdf',
    mimeType: 'application/pdf',
    buffer: PDF,
  });
  await expect(documents.getByText('1 de 20 arquivos')).toBeVisible();
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: 'Salvar cadastro' }).click();

  await expect(page).toHaveURL(/\/app\/residentes\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop() as string;
  // 008: a tela começa pelo cartão; o título é o nome do residente.
  await expect(page.getByRole('heading', { level: 1, name: 'Maria Fictícia da Silva' })).toBeVisible();
  await expect(page.getByText('529.982.247-25')).toBeVisible();
  await openSection(page, 'Pertences e anexos');
  await expect(page.getByText('rg.pdf')).toBeVisible();
  const photo = page.locator(`img[src*="/api/residents/${id}/files/"]`).first();
  await expect(photo).toBeVisible();
  // Espera a imagem terminar de carregar (ler a largura logo ao aparecer era intermitente).
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await noHorizontalScroll(page);
  await capture(page, info, 'perfil-gestor');

  await page.getByRole('link', { name: /Ver QR/ }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}/qr$`));
  const qr = page.getByRole('img', { name: 'QR code para o perfil de Maria Fictícia da Silva' });
  await expect(qr).toBeVisible();
  await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Baixar QR' }).click();
  expect((await download).suggestedFilename()).toBe('qr-residente.png');
  await noHorizontalScroll(page);
  await capture(page, info, 'qr');

  // Etiqueta: na impressão só QR, nome e casa.
  await page.emulateMedia({ media: 'print' });
  const label = page.locator('.rs-label');
  await expect(label).toBeVisible();
  await expect(label).toContainText('Maria Fictícia da Silva');
  await expect(page.getByRole('button', { name: 'Imprimir etiqueta' })).toBeHidden();
  expect(await label.textContent()).not.toContain('529');
  await capture(page, info, 'etiqueta-impressao');
  await page.emulateMedia({ media: 'screen' });

  // CPF repetido em outro residente.
  await page.goto('/app/residentes/novo');
  await page.getByLabel(/Nome completo/).fill('José Fictício');
  await page.getByRole('textbox', { name: 'CPF' }).fill('52998224725');
  await page.getByRole('button', { name: 'Salvar cadastro' }).click();
  const owner = page.getByRole('alert').filter({ hasText: 'Este CPF já está no cadastro de' });
  await expect(owner).toContainText('Maria Fictícia da Silva');
  await expect(owner.getByRole('link', { name: 'Abrir cadastro' })).toBeVisible();
  await expect(page).toHaveURL(/\/app\/residentes\/novo$/);
});

test('US2: QR sem sessão leva ao login e volta ao mesmo residente', at(1440), async ({ page }) => {
  await asGestor(page);
  const id = await createResident(page, { name: 'Rita Fictícia' });
  await signOut(page);
  await page.goto(`/app/residentes/${id}`);
  await expect(page).toHaveURL(/\/entrar\?retorno=/);
  await page.getByLabel('Usuário').fill(ACCOUNTS.cuidador.user);
  await page.getByLabel('Senha', { exact: true }).fill(ACCOUNTS.cuidador.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}$`));
  await expect(page.getByText('Rita Fictícia').first()).toBeVisible();

  await page.goto(`/app/residentes/${randomUUID()}`);
  await expect(page.getByRole('heading', { name: 'Residente não encontrado' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buscar na lista de residentes' })).toBeVisible();
});

test('US3/D4: gestor oculta um campo; cuidador vê *********** e nenhuma ação de edição', at(1440), async ({
  page,
}, info) => {
  await asGestor(page);
  const id = await createResident(page, {
    name: 'Ana Fictícia',
    cpf: '52998224725',
    room: 'Ala Sul 3',
    medicalNotes: 'Hipertensão controlada',
  });
  await page.goto('/app/equipe');
  await page
    .getByRole('navigation', { name: 'Configurações' })
    .getByRole('link', { name: 'Perfis de acesso' })
    .click();
  await expect(page).toHaveURL(/\/app\/equipe\/visibilidade$/);
  const room = page.getByRole('checkbox', { name: 'Acomodação — Cuidador' });
  await expect(room).toBeChecked();
  // A caixa só muda depois que o servidor confirma (sem estado falso).
  await room.click();
  await expect(room).not.toBeChecked();
  await expect(page.getByText('Salvo: Acomodação oculto para Cuidador.')).toBeAttached();
  await expect(page.getByRole('checkbox', { name: 'Acomodação — Enfermeiro' })).toBeChecked();
  await noHorizontalScroll(page);
  await capture(page, info, 'visibilidade');
  await signOut(page);

  await asCuidador(page);
  // 014: com Cuidados ligado a Visão geral não tem "Localizar residente"; vai-se pelo menu.
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Residentes' }).click();
  await expect(page.getByRole('link', { name: /Cadastrar residente/ })).toHaveCount(0);
  await page.getByLabel('Buscar por nome ou prontuário').fill('ana ficticia');
  await expect(page.getByText('1 residente')).toBeVisible();
  await page.getByRole('link', { name: /Abrir perfil/ }).click();
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}$`));
  // Saúde fica numa seção recolhível do perfil: o dado chega (visível a todos os perfis).
  await openSection(page, 'Saúde e dependência');
  await expect(page.getByText('Hipertensão controlada')).toBeVisible();
  await expect(page.getByText(MASK).first()).toBeVisible();
  const body = await page.locator('main').textContent();
  expect(body).not.toContain('529');
  expect(body).not.toContain('Ala Sul 3');
  await expect(page.getByRole('link', { name: /Editar/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mais ações' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Arquivar/ })).toHaveCount(0);
  await expect(page.getByText('Histórico de alterações')).toHaveCount(0);
  await noHorizontalScroll(page);
  await capture(page, info, 'perfil-cuidador');

  // Endereço de edição manda o cuidador ao perfil.
  await page.goto(`/app/residentes/${id}/editar`);
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}$`));
});

test('US4: remover anexo com alerta, arquivar, filtro de arquivados, reativar e histórico', at(1440), async ({
  page,
}, info) => {
  await asGestor(page);
  const id = await createResident(page, { name: 'Luiz Fictício', room: 'Ala Leste 2' });
  const upload = await page.request.post(
    `/api/residents/${id}/files?category=documents&name=laudo.pdf&requestId=${randomUUID()}`,
    { headers: { Origin: ORIGIN, 'Content-Type': 'application/octet-stream' }, data: PDF },
  );
  expect(upload.status()).toBe(201);
  await page.goto(`/app/residentes/${id}`);
  await openSection(page, 'Pertences e anexos');

  await page.getByRole('button', { name: 'Remover laudo.pdf' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Remover laudo.pdf?')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('laudo.pdf').first()).toBeVisible();
  await page.getByRole('button', { name: 'Remover laudo.pdf' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remover definitivamente' }).click();
  await expect(page.getByText('laudo.pdf foi removido.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remover laudo.pdf' })).toHaveCount(0);

  // 008: arquivar fica no menu ⋯ e pede confirmação.
  page.once('dialog', (confirm) => void confirm.accept());
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Arquivar residente' }).click();
  await expect(page.getByText('Este residente está arquivado.')).toBeVisible();
  await page.goto('/app/residentes');
  const card = page.getByRole('heading', { name: 'Luiz Fictício' });
  await expect(card).toHaveCount(0);
  await page.getByText('Arquivados').click();
  await expect(card).toBeVisible();
  await page.getByRole('link', { name: /Abrir perfil/ }).click();
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Reativar residente' }).click();
  await expect(page.getByText('Residente reativado.')).toBeVisible();

  await page.getByText('Histórico de alterações').click();
  const history = page.locator('details.rs-sec', { hasText: 'Histórico de alterações' });
  await expect(history.getByText('Reativou o residente')).toBeVisible();
  await expect(history.getByText('Arquivou o residente')).toBeVisible();
  await expect(history.getByText(/Removeu em Documentos digitalizados: laudo\.pdf/)).toBeVisible();
  await expect(history.getByText('Gestor de Teste').first()).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'historico');
});

test('T034: sair do cadastro com alterações não salvas pergunta antes de descartar', at(1440), async ({ page }) => {
  await asGestor(page);
  // 014: com Cuidados ligado a Visão geral não tem "Localizar residente"; vai-se pelo menu.
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Residentes' }).click();
  await page.getByRole('link', { name: /Cadastrar residente/ }).first().click();
  await page.getByLabel(/Nome completo/).fill('Maria Fictícia');

  const messages: string[] = [];
  let accept = false;
  page.on('dialog', async (dialog) => {
    messages.push(dialog.message());
    await (accept ? dialog.accept() : dialog.dismiss());
  });
  await page.getByRole('link', { name: 'Ver residentes' }).click();
  await expect(page).toHaveURL(/\/app\/residentes\/novo$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/app\/residentes\/novo$/);
  await expect(page.getByLabel(/Nome completo/)).toHaveValue('Maria Fictícia');
  expect(messages).toEqual([
    'Há alterações não salvas. Sair mesmo assim?',
    'Há alterações não salvas. Sair mesmo assim?',
  ]);

  accept = true;
  await page.getByRole('link', { name: 'Ver residentes' }).click();
  await expect(page).toHaveURL(/\/app\/residentes$/);
  expect(messages).toHaveLength(3);
});

/** Texto a 200% em toda navegação, inclusive depois de recarregar (FR-038, SC-007). */
async function zoomText(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%';
    });
  });
}

test('T035: lista, cadastro, perfil e etiqueta com texto a 200% sem rolagem horizontal', at(768, 1440), async ({
  page,
}, info) => {
  await zoomText(page);
  await asGestor(page);
  const id = await createResident(page, {
    name: 'Maria Aparecida Fictícia dos Santos Oliveira',
    cpf: '52998224725',
    room: 'Ala Norte, quarto 12',
    contacts: [{ name: 'Carla Prado Fictícia', phone: '31999990000', email: 'carla.ficticia@exemplo.test' }],
    inventory: [{ description: 'Óculos de leitura', quantity: 1 }],
  });
  await page.request.post(
    `/api/residents/${id}/files?category=documents&name=documento-com-um-nome-bem-comprido.pdf&requestId=${randomUUID()}`,
    { headers: { Origin: ORIGIN, 'Content-Type': 'application/octet-stream' }, data: PDF },
  );

  await page.goto('/app/residentes');
  expect(await page.evaluate(() => document.documentElement.style.fontSize)).toBe('200%');
  await expect(page.getByRole('heading', { name: /Maria Aparecida/ })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-lista');

  await page.goto(`/app/residentes/${id}/editar`);
  await expect(page.getByLabel(/Nome completo/)).toBeVisible();
  for (const tab of ['Dados pessoais', 'Saúde', 'Responsáveis', 'Admissão e contrato', 'Pertences e anexos']) {
    await page.getByRole('tab', { name: new RegExp(tab) }).click();
    await expect(page.getByRole('button', { name: 'Salvar cadastro' })).toBeVisible();
    await noHorizontalScroll(page);
  }
  await capture(page, info, 'zoom-cadastro-anexos');

  await page.goto(`/app/residentes/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: /Maria Aparecida/ })).toBeVisible();
  // Abre todas as seções e o histórico (que carrega ao abrir).
  for (const title of ['Saúde e dependência', 'Responsáveis', 'Admissão e contrato', 'Pertences e anexos']) {
    await openSection(page, title);
  }
  await page.getByText('Histórico de alterações').click();
  await expect(page.getByText('Cadastrou o residente')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Editar$/ })).toBeVisible();
  await noHorizontalScroll(page);
  // D10: no tamanho normal os documentos seguem em 2 colunas no celular; a 200%, uma.
  const columns = () =>
    page.locator('.rs-docs').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  if ((page.viewportSize()?.width ?? 0) < 560) {
    expect(await columns()).toBe(1);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    expect(await columns()).toBe(2);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  }
  await capture(page, info, 'zoom-perfil');

  await page.goto(`/app/residentes/${id}/qr`);
  await expect(page.getByRole('button', { name: 'Imprimir etiqueta' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Baixar QR' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-qr');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.rs-label')).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'zoom-etiqueta');
});

/** 008: abre uma seção recolhível da tela do residente, se estiver fechada. */
async function openSection(page: Page, title: string) {
  const toggle = page.getByRole('button', { name: new RegExp(`^${title}`) });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** Chega ao elemento só com Tab, como quem não usa mouse. */
async function tabTo(page: Page, target: Locator, limit = 120) {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error(`Tab não alcançou ${target}`);
}

test('T035: cadastrar, abrir QR, remover anexo e filtrar só com o teclado', at(1440), async ({ page }) => {
  // Sem animação de rolagem: a posição do foco é medida depois de a tela assentar.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await asGestor(page);
  await page.goto('/app/residentes');
  await expect(page.getByText('Nenhum residente cadastrado ainda.')).toBeVisible();
  await tabTo(page, page.getByRole('link', { name: /Cadastrar residente/ }).first());
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/app\/residentes\/novo$/);

  // Foto: o seletor de arquivo recebe foco pelo teclado.
  await tabTo(page, page.locator('.rs-avatar-button input[type=file]'));
  await tabTo(page, page.getByLabel(/Nome completo/));
  await page.keyboard.type('Rita Teclado Fictícia');

  // Percorrendo o formulário com Tab, a barra de salvar (fixa no rodapé) não cobre o campo em foco.
  const covered: string[] = [];
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Tab');
    const hidden = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el.closest('.rs-main')) return null;
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return top && (top === el || el.contains(top)) ? null : `${el.tagName}#${el.id}`;
    });
    if (hidden) covered.push(hidden);
  }
  expect(covered).toEqual([]);

  // Abas: setas trocam de seção, como num conjunto de abas.
  await page.getByRole('tab', { name: /Dados pessoais/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('tab', { name: /Saúde/ })).toBeFocused();
  await expect(page.getByRole('tab', { name: /Saúde/ })).toHaveAttribute('aria-selected', 'true');
  await tabTo(page, page.getByRole('button', { name: 'Salvar cadastro' }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/app\/residentes\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop() as string;

  await tabTo(page, page.getByRole('link', { name: /Ver QR/ }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/app/residentes/${id}/qr$`));
  await tabTo(page, page.getByRole('button', { name: 'Imprimir etiqueta' }));
  await tabTo(page, page.getByRole('link', { name: 'Baixar QR' }));

  await page.request.post(
    `/api/residents/${id}/files?category=documents&name=laudo.pdf&requestId=${randomUUID()}`,
    { headers: { Origin: ORIGIN, 'Content-Type': 'application/octet-stream' }, data: PDF },
  );
  await page.goto(`/app/residentes/${id}`);
  const files = page.getByRole('button', { name: /^Pertences e anexos/ });
  await tabTo(page, files);
  await page.keyboard.press('Enter');
  const remove = page.getByRole('button', { name: 'Remover laudo.pdf' });
  await expect(remove).toBeVisible();
  await tabTo(page, remove);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(remove).toBeFocused(); // o foco volta a quem abriu o alerta
  // 008: arquivar fica no menu ⋯; Esc fecha o menu e devolve o foco ao botão.
  const more = page.getByRole('button', { name: 'Mais ações' });
  await more.focus();
  await page.keyboard.press('Enter');
  // O foco vai ao primeiro item (para a gestora, o histórico); Arquivar vem em seguida.
  await expect(page.getByRole('menuitem', { name: 'Histórico de alterações' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Arquivar residente' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();

  await page.goto('/app/residentes');
  await tabTo(page, page.getByRole('radio', { name: 'Ativos' }));
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Arquivados' })).toBeChecked();
});

// 2026-12-22 (protótipo `perfil-residente-pc`): lista em modo cards/lista no PC, atalhos no cartão,
// Cadastro empilhado e histórico paginado. Só no PC: no celular essas telas têm outro desenho.
test('PC: lista em cards ou tabela, atalhos no cartão, cadastro empilhado e histórico paginado', at(1440), async ({
  page,
}, info) => {
  await asGestor(page);
  const id = await createResident(page, { name: 'Maria Fictícia da Silva', room: '5', birthDate: '1941-03-14' });
  await createResident(page, { name: 'João Fictício de Souza' });
  // 12 alterações para o histórico passar de uma página de 10.
  for (let version = 1; version <= 12; version++) {
    const response = await page.request.patch(`/api/residents/${id}`, {
      headers: { Origin: ORIGIN },
      data: { requestId: randomUUID(), version, data: { room: String(10 + version) } },
    });
    expect(response.status()).toBe(200);
  }

  await page.goto('/app/residentes');
  await expect(page.getByRole('button', { name: 'Cards' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.rs-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'Lista' }).click();
  const table = page.getByRole('table', { name: 'Residentes' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table.getByRole('link', { name: 'Maria Fictícia da Silva', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: '22', exact: true })).toBeVisible(); // acomodação do perfil
  await noHorizontalScroll(page);
  await capture(page, info, 'lista-modo-lista');
  await page.reload(); // a escolha fica guardada no aparelho
  await expect(page.getByRole('table', { name: 'Residentes' })).toBeVisible();
  await page.getByRole('button', { name: 'Cards' }).click();
  await expect(page.locator('.rs-card')).toHaveCount(2);
  await capture(page, info, 'lista-modo-cards');

  await page.getByRole('link', { name: /Abrir perfil/ }).first().click();
  await expect(page).toHaveURL(/\/app\/residentes\/[0-9a-f-]{36}$/);
  // Cartão com atalhos só de ícone, sem o botão de texto "Registrar material".
  const card = page.getByRole('region', { name: 'Identificação' });
  await expect(card.getByRole('link', { name: 'Editar cadastro' })).toBeVisible();
  await noHorizontalScroll(page);
  await capture(page, info, 'perfil-cartao-atalhos');

  await page.goto(`/app/residentes/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Maria Fictícia da Silva' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Avaliações de enfermagem/ })).toBeVisible();
  // Seções empilhadas: cada uma ocupa a largura toda, como o histórico.
  const widths = await page
    .locator('.rs-cadastro .rs-psec, .rs-history-box')
    .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)));
  expect(widths).toHaveLength(7); // 5 seções, avaliações (020) e histórico
  expect(new Set(widths).size).toBe(1);
  // O intervalo entre os cartões é o mesmo em todos, inclusive até o histórico (sem encostar).
  const gaps = await page
    .locator('.rs-cadastro .rs-psec, .rs-history-box')
    .evaluateAll((nodes) =>
      nodes.slice(1).map((node, i) => Math.round(node.getBoundingClientRect().top - nodes[i].getBoundingClientRect().bottom)),
    );
  expect(new Set(gaps)).toEqual(new Set([12]));

  await page.getByText('Histórico de alterações').click();
  const history = page.locator('details.rs-history-box');
  await expect(history.getByRole('listitem')).toHaveCount(10);
  await expect(history.getByText('Página 1 · eventos 1 a 10')).toBeVisible();
  await history.getByRole('button', { name: 'Próxima' }).click();
  await expect(history.getByText('Página 2 · eventos 11 a 13')).toBeVisible();
  await expect(history.getByRole('listitem')).toHaveCount(3);
  await expect(history.getByRole('button', { name: 'Próxima' })).toBeDisabled();
  await capture(page, info, 'historico-paginado');
  await history.getByRole('button', { name: 'Anterior' }).click();
  await expect(history.getByRole('listitem')).toHaveCount(10);
});
