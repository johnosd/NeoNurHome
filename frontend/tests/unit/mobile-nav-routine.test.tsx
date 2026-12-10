// 012 (R-016): com o módulo de cuidados, a barra do celular é Painel · Rotina · Mais e
// "Residentes" fica na folha "Mais". Sem o módulo, a barra continua a da 009.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileNav } from '../../src/features/access/MobileNav';
import type { Session } from '../../src/features/access/types';
import { GESTOR } from './access-helpers';

afterEach(cleanup);

const session = GESTOR as Session;

function nav(path: string, careOn: boolean, go = vi.fn()) {
  render(
    <MobileNav
      session={session}
      path={path}
      go={go}
      residentsOn
      careOn={careOn}
      onSignOut={() => undefined}
      leaving={false}
    />,
  );
  return { go, bar: screen.getByRole('navigation', { name: 'Navegação no celular' }) };
}

const labels = (bar: HTMLElement) =>
  Array.from(bar.children).map((item) => item.textContent?.trim());

describe('barra do celular com a Rotina', () => {
  it('módulo ligado: Painel · Rotina · Mais', () => {
    const { bar } = nav('/app', true);
    expect(labels(bar)).toEqual(['Painel', 'Rotina', 'Mais']);
  });

  it('módulo desligado: a barra da 009 (Painel · Residentes · Mais)', () => {
    const { bar } = nav('/app', false);
    expect(labels(bar)).toEqual(['Painel', 'Residentes', 'Mais']);
  });

  it('"Residentes" fica na folha, antes dos módulos, e leva à lista', () => {
    const { go } = nav('/app', true);
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    const sheet = screen.getByRole('dialog', { name: 'Mais opções' });
    const tiles = within(sheet).getAllByRole('list')[0];
    expect(within(tiles).getAllByRole('listitem')[0].textContent).toContain('Residentes');
    fireEvent.click(within(sheet).getByRole('link', { name: 'Residentes' }));
    expect(go).toHaveBeenCalledWith('/app/residentes');
    expect(screen.queryByRole('dialog', { name: 'Mais opções' })).toBeNull();
  });

  it('numa tela de residentes, "Mais" fica marcado; na Rotina, a Rotina', () => {
    const first = nav('/app/residentes/abc', true);
    expect(within(first.bar).getByRole('button', { name: 'Mais' }).getAttribute('aria-current')).toBe(
      'page',
    );
    cleanup();
    const second = nav('/app/rotina', true);
    expect(within(second.bar).getByRole('link', { name: 'Rotina' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(second.bar).getByRole('button', { name: 'Mais' }).getAttribute('aria-current')).toBeNull();
  });
});
