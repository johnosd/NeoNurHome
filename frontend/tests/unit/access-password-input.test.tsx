import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import {
  keepTemporaryPassword,
  takeTemporaryPassword,
} from '../../src/features/access/handoff';
import { PasswordInput } from '../../src/features/access/PasswordInput';

afterEach(() => {
  cleanup();
  takeTemporaryPassword();
});

function field(value = 'segredo-123') {
  render(
    <>
      <label htmlFor="p">Senha</label>
      <PasswordInput
        id="p"
        value={value}
        onChange={() => {}}
        autoComplete="current-password"
        toggleName="senha"
      />
    </>,
  );
  return screen.getByLabelText('Senha', { selector: 'input' }) as HTMLInputElement;
}

it('começa oculto e o olho mostra e oculta o texto, com nome e estado acessíveis', () => {
  const input = field();
  expect(input.type).toBe('password');
  const show = screen.getByRole('button', { name: 'Mostrar senha' });
  expect(show.getAttribute('aria-pressed')).toBe('false');
  expect(show.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  fireEvent.click(show);
  expect(input.type).toBe('text');
  const hide = screen.getByRole('button', { name: 'Ocultar senha' });
  expect(hide.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(hide);
  expect(input.type).toBe('password');
});

it('o botão do olho não envia formulário nem rouba o autocomplete', () => {
  const input = field();
  expect(input.getAttribute('autocomplete')).toBe('current-password');
  expect(
    screen.getByRole('button', { name: 'Mostrar senha' }).getAttribute('type'),
  ).toBe('button');
});

it('a senha temporária guardada só vale uma vez e nunca vai ao armazenamento do navegador', () => {
  keepTemporaryPassword('Temp-123');
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
  expect(takeTemporaryPassword()).toBe('Temp-123');
  expect(takeTemporaryPassword()).toBeNull();
});
