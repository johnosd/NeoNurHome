import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeReturnPath } from '../../src/features/access/returnPath';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import { ResidentQrPage } from '../../src/features/residents/ResidentQrPage';
import type { ResidentView } from '../../src/features/residents/types';
import { mockFetch } from './access-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ID = '6f1c2d3e-0000-4000-8000-00000000a001';

function resident(overrides: Partial<ResidentView> = {}): ResidentView {
  return {
    id: ID,
    version: 1,
    archived: false,
    name: 'Maria da Silva',
    photo: null,
    data: { name: 'Maria da Silva', room: '12', cpf: '52998224725', birthDate: '1938-03-12' },
    hidden: [],
    files: { admissionPhotos: [] },
    qrUrl: `https://app.test/app/residentes/${ID}`,
    createdAt: '2026-12-07T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-07T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions: { canEdit: false, canArchive: false, canViewHistory: false },
    ...overrides,
  };
}

describe('retorno após o login (FR-022, nas duas implementações com test_residents_qr.py)', () => {
  it.each([`/app/residentes/${ID}`, `/app/residentes/${ID}/qr`, `/app/residentes/${ID}/editar`])(
    '%j é retorno aceito',
    (path) => {
      expect(safeReturnPath(path)).toBe(path);
    },
  );
});

describe('página do QR (FR-021, D2)', () => {
  it('cuidador imprime e baixa; etiqueta só com QR, nome e casa', async () => {
    mockFetch(() => ({ body: { resident: resident() } }));
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const { container } = render(
      <ResidentQrPage residentId={ID} institutionName="Casa de Repouso Belotti" go={() => undefined} />,
    );
    expect(await screen.findByRole('heading', { name: 'QR do residente' })).toBeTruthy();
    const qr = screen.getByRole('img', { name: 'QR code para o perfil de Maria da Silva' });
    expect(qr.getAttribute('src')).toContain(`/api/residents/${ID}/qr.png`);

    fireEvent.click(screen.getByRole('button', { name: 'Imprimir etiqueta' }));
    expect(print).toHaveBeenCalledTimes(1);

    const download = screen.getByRole('link', { name: 'Baixar QR' });
    expect(download.getAttribute('download')).toBe('qr-residente.png');
    expect(download.getAttribute('href')).toContain(`/api/residents/${ID}/qr.png`);

    const label = container.querySelector('.rs-label') as HTMLElement;
    expect(label.textContent).toBe('Maria da SilvaCasa de Repouso Belotti');
    expect(within(label).getByRole('presentation').getAttribute('src')).toContain('/qr.png');
    expect(container.textContent).not.toContain('52998224725');
    expect(screen.queryByText(/Simula/i)).toBeNull();
    expect(screen.getByRole('link', { name: /Voltar ao perfil/ }).getAttribute('href')).toBe(
      `/app/residentes/${ID}`,
    );
  });

  it('residente inexistente: mensagem e caminho para a lista, sem dados (FR-024)', async () => {
    mockFetch(() => ({ status: 404, body: { error: 'not-found' } }));
    render(<ResidentQrPage residentId="nao-existe" institutionName="Casa" go={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Residente não encontrado' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Buscar na lista de residentes' })).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Imprimir etiqueta' })).toBeNull();
  });

  it('arquivado aberto pelo QR: perfil indica o arquivamento (T019)', async () => {
    mockFetch(() => ({ body: { resident: resident({ archived: true }) } }));
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    expect(await screen.findByText('Este residente está arquivado.')).toBeTruthy();
    expect(screen.getAllByText('Arquivado').length).toBeGreaterThan(0);
  });

  it('falha de rede mostra alerta sem QR', async () => {
    mockFetch(() => ({ status: 503, body: { error: 'access-unavailable' } }));
    render(<ResidentQrPage residentId={ID} institutionName="Casa" go={() => undefined} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Não foi possível abrir o QR.');
    expect(screen.queryByRole('img')).toBeNull();
  });
});
