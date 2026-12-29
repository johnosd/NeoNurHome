import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountsPage } from '../../src/features/access/AccountsPage';
import { describeLog } from '../../src/features/access/logText';
import type { LogEventView } from '../../src/features/access/types';
import { mockFetch } from './access-helpers';

// 020 (US2): registro profissional na tela de Contas e nos Logs.

const account = {
  id: 'a1',
  username: 'ana.lima',
  name: 'Ana Lima',
  role: 'enfermeiro',
  active: true,
  locked: false,
  lockedUntil: null,
  mustChangePassword: false,
  createdAt: '2026-12-01T10:00:00Z',
  lastLoginAt: null,
  registration: null,
};
const session = { username: 'rita', name: 'Rita', role: 'gestor' as const, mustChangePassword: false };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openDialog() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ações de Ana Lima' }));
  fireEvent.click(screen.getByRole('button', { name: 'Registro profissional' }));
}

describe('020 · registro profissional', () => {
  it('valida por campo e grava pelo PUT', async () => {
    const calls = mockFetch((path) =>
      path.endsWith('/registration') ? { body: { account } } : { body: { accounts: [account] } },
    );
    render(<AccountsPage session={session} />);
    await openDialog();
    fireEvent.change(screen.getByLabelText('Conselho'), { target: { value: 'COREN' } });
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '12.345/6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByText('Use só letras, números e hífen.')).toBeTruthy();
    expect(screen.getByText('Escolha a UF do registro.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('UF'), { target: { value: 'MG' } });
    expect(screen.getByText(/Vai aparecer como/).textContent).toContain('Ana Lima · COREN 123456 MG');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await screen.findByText('Registro profissional de Ana Lima salvo.');
    const sent = calls.calls.find((call) => call.url.endsWith('/registration'));
    expect(sent?.init?.method).toBe('PUT');
    expect(JSON.parse(String(sent?.init?.body))).toEqual({
      registration: { council: 'COREN', number: '123456', uf: 'MG' },
      previous: null,
    });
  });

  it('sem a chave `registration` a ação não existe', async () => {
    const { registration: _, ...plain } = account;
    mockFetch(() => ({ body: { accounts: [plain] } }));
    render(<AccountsPage session={session} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ações de Ana Lima' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Registro profissional' })).toBeNull(),
    );
  });

  it('avisa quando o registro mudou em outro lugar', async () => {
    mockFetch((path) =>
      path.endsWith('/registration')
        ? { status: 409, body: { error: 'registration-changed' } }
        : { body: { accounts: [account] } },
    );
    render(<AccountsPage session={session} />);
    await openDialog();
    fireEvent.change(screen.getByLabelText('Conselho'), { target: { value: 'COREN' } });
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('UF'), { target: { value: 'MG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(/mudou enquanto você editava/)).toBeTruthy();
  });

  it('os Logs mostram antes e depois', () => {
    const event = {
      id: 'a-1',
      at: '2026-12-29T10:00:00Z',
      kind: 'access',
      type: 'registration_changed',
      actor: { name: 'Rita', username: 'rita' },
      target: { username: 'ana.lima' },
      resident: null,
      detail: { from: null, to: 'COREN 123456 MG' },
      changes: {},
    } as LogEventView;
    expect(describeLog(event)).toEqual({
      title: 'Registro profissional alterado',
      lines: ['sem registro → COREN 123456 MG'],
    });
  });
});
