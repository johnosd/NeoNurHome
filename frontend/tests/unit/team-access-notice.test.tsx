import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { LandingPage } from '../../src/features/landing/LandingPage';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';

afterEach(cleanup);

// 003-landing-seo-conversao (FR-008): o acesso da equipe fica só no rodapé; o cabeçalho tem o CTA de WhatsApp.
it('offers the team entry point only in the footer, announces preparation and never creates credentials or a session', () => {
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
  fireEvent.click(button);
  const status = document.getElementById(
    button.getAttribute('aria-controls') as string,
  ) as HTMLElement;
  expect(
    within(status).getByText('O acesso da equipe está em preparação.'),
  ).toBeTruthy();
  expect(status.getAttribute('aria-live')).toBe('polite');
  expect(screen.queryByLabelText(/senha|perfil|email/i)).toBeNull();
  expect(container.querySelector('form')).toBeNull();
  fireEvent.click(within(status).getByRole('button', { name: 'Fechar aviso' }));
  expect(status.textContent).toBe('');
  expect(
    screen.getByRole('link', { name: 'Contato' }).getAttribute('href'),
  ).toBe('#contato');
});
