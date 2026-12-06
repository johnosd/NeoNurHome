import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as navigation from '../../src/features/access/navigation';
import { LandingPage } from '../../src/features/landing/LandingPage';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';

afterEach(cleanup);
beforeEach(() => {
  vi.spyOn(navigation, 'goTo').mockImplementation(() => {});
});

// 004-acesso-equipe (FR-003/FR-028) e 003 (FR-008): o ponto único do rodapé continua um `button`
// com o mesmo nome, não aparece no cabeçalho e agora leva à entrada, sem aviso nem formulário.
it('offers the team entry point only in the footer and navigates to the login page without credentials on the landing', () => {
  const { container } = render(<LandingPage site={approvedSiteFixture()} />);
  const buttons = screen.getAllByRole('button', { name: 'Acesso da equipe' });
  expect(buttons).toHaveLength(1);
  expect(
    within(screen.getByRole('banner')).queryByRole('button', {
      name: 'Acesso da equipe',
    }),
  ).toBeNull();
  const [button] = buttons;
  expect(
    within(screen.getByRole('contentinfo')).getByRole('button', {
      name: 'Acesso da equipe',
    }),
  ).toBe(button);
  expect(button.getAttribute('aria-expanded')).toBeNull();
  fireEvent.click(button);
  expect(navigation.goTo).toHaveBeenCalledTimes(1);
  expect(navigation.goTo).toHaveBeenCalledWith('/entrar');
  expect(screen.queryByText(/em preparação\./)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Fechar aviso' })).toBeNull();
  expect(screen.queryByLabelText(/senha|perfil|email/i)).toBeNull();
  expect(container.querySelector('form')).toBeNull();
  expect(
    screen.getByRole('link', { name: 'Contato' }).getAttribute('href'),
  ).toBe('#contato');
});
