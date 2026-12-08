import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import { LEAVE_MESSAGE } from '../../src/features/access/leaveGuard';
import * as navigation from '../../src/features/access/navigation';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import { GESTOR, mockFetch } from './access-helpers';

// T034: sair do cadastro com alterações não salvas pergunta antes de descartar.

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function openForm(answer: boolean) {
  const confirm = vi.fn(() => answer);
  vi.stubGlobal('confirm', confirm);
  const { calls } = mockFetch((url) =>
    url.includes('/api/residents')
      ? { body: { residents: [], permissions: { canCreate: true }, hidden: [] } }
      : url.includes('/logout')
        ? { status: 204 }
        : { body: GESTOR },
  );
  window.history.replaceState(null, '', '/app/residentes/novo');
  render(<AccessApp site={approvedSiteFixture()} />);
  const name = await screen.findByLabelText(/Nome completo/);
  return { confirm, calls, name };
}

const type = (field: HTMLElement) =>
  fireEvent.change(field, { target: { value: 'Maria da Silva' } });
const menu = () =>
  within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', {
    name: 'Residentes',
  });
const beforeUnload = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('aviso de alterações não salvas', () => {
  it('sem nada digitado, sai sem perguntar', async () => {
    const { confirm } = await openForm(false);
    expect(beforeUnload()).toBe(false);
    fireEvent.click(menu());
    await waitFor(() => expect(window.location.pathname).toBe('/app/residentes'));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('menu, "Ver residentes", logo e "Sair": desistir mantém o formulário e o digitado', async () => {
    const { confirm, calls, name } = await openForm(false);
    type(name);
    fireEvent.click(menu());
    fireEvent.click(screen.getByRole('link', { name: 'Ver residentes' }));
    fireEvent.click(screen.getByRole('link', { name: /início da área da equipe/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(confirm).toHaveBeenCalledTimes(4);
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE);
    expect(window.location.pathname).toBe('/app/residentes/novo');
    expect((screen.getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('Maria da Silva');
    expect(calls.some((call) => call.url.includes('/logout'))).toBe(false);
    expect(beforeUnload()).toBe(true); // fechar/recarregar a aba continua avisando
  });

  it('confirmar sai, e depois não pergunta mais', async () => {
    const { confirm, name } = await openForm(true);
    type(name);
    fireEvent.click(menu());
    await waitFor(() => expect(window.location.pathname).toBe('/app/residentes'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(beforeUnload()).toBe(false);
  });

  it('"Sair" confirmado encerra a sessão sem segunda pergunta na recarga', async () => {
    const { confirm, calls, name } = await openForm(true);
    type(name);
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledWith('/entrar'));
    expect(calls.some((call) => call.url.includes('/logout'))).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(beforeUnload()).toBe(false);
  });

  it('voltar do navegador: desistir devolve o endereço; âncora na mesma tela não pergunta', async () => {
    const { confirm, name } = await openForm(false);
    type(name);
    window.history.replaceState(null, '', '/app/residentes/novo#conteudo');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(confirm).not.toHaveBeenCalled();

    window.history.replaceState(null, '', '/app/residentes');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/app/residentes/novo');
    expect((screen.getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('Maria da Silva');
  });
});
