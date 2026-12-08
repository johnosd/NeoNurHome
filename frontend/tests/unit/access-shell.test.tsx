import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '../../src/features/access/AppShell';
import { useUnsavedChanges } from '../../src/features/access/leaveGuard';
import * as navigation from '../../src/features/access/navigation';
import type { Session } from '../../src/features/access/types';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import { GESTOR, mockFetch } from './access-helpers';

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const session: Session = { ...(GESTOR as Session), name: 'Ana Souza', username: 'ana.souza' };

function Dirty() {
  useUnsavedChanges(true);
  return <h1 tabIndex={-1}>Editar residente</h1>;
}

function shell(go = vi.fn(), children = <h1 tabIndex={-1}>Visão geral</h1>, path = '/app') {
  const site = approvedSiteFixture();
  render(
    <AppShell site={site} session={session} path={path} go={go}>
      {children}
    </AppShell>,
  );
  return { go, site };
}

const chip = () => screen.getByRole('button', { name: 'Conta de Ana Souza, Gestor(a)' });

describe('moldura no PC (009, US1)', () => {
  it('topo: instituição, contexto da tela e chip com iniciais, nome e perfil', () => {
    const { site } = shell();
    const header = screen.getByRole('banner');
    expect(within(header).getByText(site.institution.name)).toBeTruthy();
    expect(within(header).getByText('Painel administrativo')).toBeTruthy();
    expect(chip().textContent).toContain('AS');
    expect(chip().textContent).toContain('Gestor(a)');
  });

  it('chip abre o menu, as setas percorrem e Esc devolve o foco', () => {
    shell();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(chip());
    expect(chip().getAttribute('aria-expanded')).toBe('true');
    const password = screen.getByRole('menuitem', { name: 'Alterar senha' });
    const out = screen.getByRole('menuitem', { name: 'Sair' });
    expect(document.activeElement).toBe(password);
    fireEvent.keyDown(password, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(out);
    fireEvent.keyDown(out, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(password);
    fireEvent.keyDown(password, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(chip());
  });

  it('clique fora fecha o menu do chip', () => {
    shell();
    fireEvent.click(chip());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('"Sair" do chip encerra no servidor e vai à entrada', async () => {
    const { calls } = mockFetch(() => ({ status: 204 }));
    shell();
    fireEvent.click(chip());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sair' }));
    await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledWith('/entrar'));
    expect(calls.some((call) => call.url === '/api/access/logout')).toBe(true);
  });

  it('com alteração não salva, links da moldura e "Sair" pedem confirmação (FR-017)', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { calls } = mockFetch(() => ({ status: 204 }));
    const { go, site } = shell(vi.fn(), <Dirty />, '/app/residentes/x/editar');
    const side = screen.getByRole('complementary');
    fireEvent.click(within(side).getByRole('link', { name: 'Visão geral' }));
    fireEvent.click(
      within(side).getByRole('link', { name: `${site.institution.name} — início da área da equipe` }),
    );
    fireEvent.click(within(side).getByRole('button', { name: 'Sair' }));
    // preventDefault no link de página inteira: a navegação não acontece.
    expect(fireEvent.click(screen.getByRole('link', { name: 'Ver página institucional' }))).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(4);
    expect(go).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  it('traz o item e o subitem atuais para a área visível do menu (telas baixas)', () => {
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function () {
      seen.push(this.textContent ?? '');
    };
    shell(vi.fn(), <h1 tabIndex={-1}>Logs</h1>, '/app/logs');
    expect(seen).toEqual(['Configurações', 'Logs']);
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('módulos futuros não entram na ordem do Tab', () => {
    shell();
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    for (const label of ['Cuidados', 'Medicação', 'Materiais', 'Histórico']) {
      const item = within(nav).getByText(label).closest('[aria-disabled="true"]');
      expect(item?.getAttribute('tabindex')).toBeNull();
      expect(item?.tagName).toBe('SPAN');
      expect(item?.textContent).toContain('(indisponível)');
    }
  });
});

describe('moldura no celular (009, US3)', () => {
  function asMobile() {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
  const bar = () => screen.queryByRole('navigation', { name: 'Navegação no celular' });
  const more = () => screen.getByRole('button', { name: 'Mais' });
  const sheet = () => screen.queryByRole('dialog', { name: 'Mais opções' });

  it('sem barra lateral; topo com a marca e o círculo do perfil, com o mesmo menu', () => {
    asMobile();
    const { site } = shell();
    expect(screen.queryByRole('complementary')).toBeNull();
    const header = screen.getByRole('banner');
    expect(
      within(header).getByRole('link', { name: `${site.institution.name} — início da área da equipe` }),
    ).toBeTruthy();
    expect(chip().textContent).toBe('AS');
    fireEvent.click(chip());
    expect(screen.getByRole('menuitem', { name: 'Alterar senha' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Sair' })).toBeTruthy();
  });

  it('o foco entra em "Fechar" e circula dentro da folha', () => {
    asMobile();
    shell();
    fireEvent.click(more());
    const closer = screen.getByRole('button', { name: 'Fechar' });
    expect(document.activeElement).toBe(closer);
    const dialog = sheet() as HTMLElement;
    const signOut = within(dialog).getByRole('button', { name: 'Sair' });
    fireEvent.keyDown(closer, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(signOut);
    fireEvent.keyDown(signOut, { key: 'Tab' });
    expect(document.activeElement).toBe(closer);
  });

  it('"Fechar" e o toque no fundo fecham e devolvem o foco ao "Mais"', () => {
    asMobile();
    shell();
    fireEvent.click(more());
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(more());
    fireEvent.click(more());
    fireEvent.click(document.querySelector('.app-scrim') as Element);
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(more());
  });

  it('link da folha navega e a fecha', () => {
    asMobile();
    const { go } = shell();
    fireEvent.click(more());
    fireEvent.click(within(sheet() as HTMLElement).getByRole('link', { name: 'Logs' }));
    expect(go).toHaveBeenCalledWith('/app/logs');
    expect(sheet()).toBeNull();
  });

  it('com alteração não salva e desistência, a folha continua aberta e nada navega', () => {
    asMobile();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { go } = shell(vi.fn(), <Dirty />, '/app/residentes/x');
    fireEvent.click(more());
    fireEvent.click(within(sheet() as HTMLElement).getByRole('link', { name: 'Contas' }));
    expect(go).not.toHaveBeenCalled();
    expect(sheet()).toBeTruthy();
  });

  it('a barra some na edição e na troca de senha', () => {
    asMobile();
    shell(vi.fn(), <h1 tabIndex={-1}>Editar residente</h1>, '/app/residentes/x/editar');
    expect(bar()).toBeNull();
    cleanup();
    shell(vi.fn(), <h1 tabIndex={-1}>Alterar senha</h1>, '/app/senha');
    expect(bar()).toBeNull();
  });

  it('"Mais" fica marcado nas telas de Configurações', () => {
    asMobile();
    shell(vi.fn(), <h1 tabIndex={-1}>Logs</h1>, '/app/logs');
    expect(more().getAttribute('aria-current')).toBe('page');
  });

  it('troca de senha obrigatória: sem barra, sem chip, só "Sair"', () => {
    asMobile();
    render(
      <AppShell
        site={approvedSiteFixture()}
        session={{ ...session, mustChangePassword: true }}
        path="/app/senha"
        go={vi.fn()}
        limited
      >
        <h1 tabIndex={-1}>Defina sua senha</h1>
      </AppShell>,
    );
    expect(bar()).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1); // só "Ir para o conteúdo"
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Sair' })).toBeTruthy();
  });
});

it('voltar do navegador com a folha "Mais" aberta fecha a folha junto com a tela', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /max-width/.test(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const site = approvedSiteFixture();
  const frame = (path: string) => (
    <AppShell site={site} session={session} path={path} go={vi.fn()}>
      <h1 tabIndex={-1}>Tela</h1>
    </AppShell>
  );
  const view = render(frame('/app/logs'));
  fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
  expect(screen.getByRole('dialog', { name: 'Mais opções' })).toBeTruthy();
  view.rerender(frame('/app'));
  expect(screen.queryByRole('dialog')).toBeNull();
});
