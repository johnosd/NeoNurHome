import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as navigation from '../../src/features/access/navigation';
import { PasswordPage } from '../../src/features/access/PasswordPage';
import { mockFetch } from './access-helpers';

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(mandatory = true, initialCurrent?: string) {
  const onChanged = vi.fn();
  const onCancel = vi.fn();
  render(
    <PasswordPage
      mandatory={mandatory}
      initialCurrent={initialCurrent}
      onChanged={onChanged}
      onCancel={onCancel}
    />,
  );
  const type = (label: RegExp | string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar senha' }));
  return { onChanged, onCancel, type, submit };
}

it('modo obrigatório: pede uma nova senha e nenhum atalho para outra tela', () => {
  setup(true);
  expect(screen.getByRole('heading', { name: 'Defina sua senha' })).toBeTruthy();
  expect(
    screen.getByText('Escolha uma nova senha para continuar.'),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
});

it('modo voluntário: título "Alterar senha", sem aviso, com Cancelar', () => {
  const { onCancel } = setup(false);
  expect(screen.getByRole('heading', { name: 'Alterar senha' })).toBeTruthy();
  expect(screen.queryByText(/temporária/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(onCancel).toHaveBeenCalled();
});

it('quatro erros em linha, cada um no seu campo e com o foco nele', async () => {
  const { type, submit } = setup();
  const fetchSpy = mockFetch(() => ({
    status: 401,
    body: { error: 'invalid-credentials' },
  }));

  type('Senha atual', 'temporaria1');
  type(/Nova senha/, '1234567');
  type('Confirmar nova senha', '1234567');
  submit();
  const tooShort = await screen.findByText(
    'A nova senha precisa ter ao menos 8 caracteres.',
  );
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/Nova senha/)));
  expect(screen.getByLabelText(/Nova senha/).getAttribute('aria-describedby')).toBe(
    tooShort.id,
  );

  type(/Nova senha/, 'temporaria1');
  type('Confirmar nova senha', 'temporaria1');
  submit();
  expect(await screen.findByText('Use uma senha diferente da atual.')).toBeTruthy();

  type(/Nova senha/, 'nova-senha-9');
  type('Confirmar nova senha', 'outra-coisa-9');
  submit();
  expect(await screen.findByText('As senhas não conferem.')).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Confirmar nova senha')));
  expect(fetchSpy.calls).toHaveLength(0); // erros locais não chegam ao servidor

  type('Confirmar nova senha', 'nova-senha-9');
  submit();
  expect(await screen.findByText('Senha atual incorreta.')).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Senha atual')));
});

it('sucesso envia as duas senhas e avisa a tela', async () => {
  const { onChanged, type, submit } = setup();
  const { calls } = mockFetch(() => ({ status: 204 }));
  type('Senha atual', 'temporaria1');
  type(/Nova senha/, 'nova-senha-9');
  type('Confirmar nova senha', 'nova-senha-9');
  submit();
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(calls[0].url).toBe('/api/access/password');
  expect(calls[0].init?.body).toBe(
    JSON.stringify({ currentPassword: 'temporaria1', newPassword: 'nova-senha-9' }),
  );
});

it('erros do servidor sobre a nova senha aparecem no campo certo', async () => {
  const { type, submit } = setup();
  mockFetch(() => ({ status: 400, body: { error: 'password-unchanged' } }));
  type('Senha atual', 'temporaria1');
  type(/Nova senha/, 'nova-senha-9');
  type('Confirmar nova senha', 'nova-senha-9');
  submit();
  expect(await screen.findByText('Use uma senha diferente da atual.')).toBeTruthy();
});

it.each([
  ['password-too-short', 'A nova senha precisa ter ao menos 8 caracteres.'],
  ['password-username', 'A senha não pode ser igual ao seu usuário.'],
  ['password-sequence', 'Evite sequências e repetições, como 12345678.'],
  ['password-common', 'Essa senha é muito comum. Tente uma frase curta.'],
])('021: recusa %s explica o motivo e não apaga nenhum campo', async (code, message) => {
  const { type, submit, onChanged } = setup();
  mockFetch(() => ({ status: 400, body: { error: code } }));
  type('Senha atual', 'temporaria1');
  type(/Nova senha/, 'recusada-pelo-servidor');
  type('Confirmar nova senha', 'recusada-pelo-servidor');
  submit();
  expect(await screen.findByText(message)).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/Nova senha/)));
  const values = ['Senha atual', /Nova senha/, 'Confirmar nova senha'].map(
    (label) => (screen.getByLabelText(label) as HTMLInputElement).value,
  );
  expect(values).toEqual(['temporaria1', 'recusada-pelo-servidor', 'recusada-pelo-servidor']);
  expect(onChanged).not.toHaveBeenCalled();
});

it('401 de sessão vencida leva à entrada', async () => {
  const { type, submit } = setup();
  mockFetch(() => ({ status: 401, body: { error: 'unauthenticated' } }));
  type('Senha atual', 'temporaria1');
  type(/Nova senha/, 'nova-senha-9');
  type('Confirmar nova senha', 'nova-senha-9');
  submit();
  await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalled());
});

it('falha de rede: alerta e nenhuma troca', async () => {
  const { onChanged, type, submit } = setup();
  mockFetch(() => new TypeError('Failed to fetch'));
  type('Senha atual', 'temporaria1');
  type(/Nova senha/, 'nova-senha-9');
  type('Confirmar nova senha', 'nova-senha-9');
  submit();
  expect((await screen.findByRole('alert')).textContent).toMatch(/servidor/);
  expect(onChanged).not.toHaveBeenCalled();
});

it('a senha atual já vem preenchida e os três campos têm olho próprio', () => {
  setup(true, 'Temp-E2E-1');
  const current = screen.getByLabelText('Senha atual') as HTMLInputElement;
  expect(current.value).toBe('Temp-E2E-1');
  expect(current.type).toBe('password');
  for (const name of ['senha atual', 'nova senha', 'confirmação da nova senha']) {
    expect(screen.getByRole('button', { name: `Mostrar ${name}` })).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha atual' }));
  expect(current.type).toBe('text');
  expect((screen.getByLabelText(/Nova senha/) as HTMLInputElement).type).toBe('password');
});

it('sem senha entregue, a senha atual começa vazia', () => {
  setup(false);
  expect((screen.getByLabelText('Senha atual') as HTMLInputElement).value).toBe('');
});

it('com a senha atual preenchida basta digitar a nova para salvar', async () => {
  const { onChanged, type, submit } = setup(true, 'Temp-E2E-1');
  const { calls } = mockFetch(() => ({ status: 204 }));
  type(/Nova senha/, 'Nova-Senha-9');
  type('Confirmar nova senha', 'Nova-Senha-9');
  submit();
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(JSON.parse(String(calls[0].init?.body))).toEqual({
    currentPassword: 'Temp-E2E-1',
    newPassword: 'Nova-Senha-9',
  });
});
