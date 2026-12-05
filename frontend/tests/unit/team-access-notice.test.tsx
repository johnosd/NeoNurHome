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

it('offers both entry points, announces preparation and never creates credentials or a session', () => {
  const { container } = render(<LandingPage site={approvedSiteFixture()} />);
  const buttons = screen.getAllByRole('button', { name: 'Acesso da equipe' });
  expect(buttons).toHaveLength(2);
  for (const button of buttons) {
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
    fireEvent.click(
      within(status).getByRole('button', { name: 'Fechar aviso' }),
    );
    expect(status.textContent).toBe('');
    expect(
      screen.getByRole('link', { name: 'Contato' }).getAttribute('href'),
    ).toBe('#contato');
  }
});
