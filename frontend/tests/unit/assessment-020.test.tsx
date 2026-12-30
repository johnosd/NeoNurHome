import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssessmentEditorPage } from '../../src/features/residents/assessment/AssessmentEditorPage';
import { AssessmentSection } from '../../src/features/residents/assessment/AssessmentSection';
import { AssessmentViewPage } from '../../src/features/residents/assessment/AssessmentViewPage';
import { changes, toApi } from '../../src/features/residents/assessment/compare';
import { UNITS } from '../../src/features/residents/assessment/schema';
import { mockFetch } from './access-helpers';

// 020 (US3): seção no perfil, registro, comparação e leitura da avaliação.

const resident = { id: 'r1', recordNumber: 17, name: 'Maria Fictícia Souza' };
const by = { name: 'Ana Lima', registration: 'COREN 123456 MG' };
const item = (id: string, assessedOn: string, kind: string, data: object, version = 1) => ({
  id,
  kind,
  assessedOn,
  version,
  by,
  at: '2026-12-02T12:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
  updatedBy: by,
  data,
});
const previous = item(
  'a2',
  '2026-12-02',
  'reassessment',
  { vitals: { weight: '59.1' }, speech: { status: 'Normal' } },
);
const admission = item('a1', '2026-10-01', 'admission', {});
const list = {
  assessments: [previous, admission],
  permissions: { canCreate: true },
  author: by,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function server(extra: (path: string) => object | null = () => null) {
  return mockFetch((path) => {
    const own = extra(path);
    if (own) return own as { body: unknown; status?: number };
    if (path.endsWith('/assessments')) return { body: list };
    return { body: { resident } };
  });
}

describe('020 · regras', () => {
  it('manda ponto decimal, sem vazios, e compara por linha', () => {
    expect(toApi({ vitals: { weight: '72,5', height: ' ' }, notes: '  ', medications: [{}] })).toEqual({
      vitals: { weight: '72.5' },
    });
    expect(
      changes(
        { vitals: { systolic: '120', diastolic: '80' } },
        { vitals: { systolic: '130', diastolic: '80' } },
        UNITS,
      ),
    ).toEqual([
      { section: 'vitals', label: 'Pressão arterial (PA)', before: '120/80 mmHg', after: '130/80 mmHg' },
    ]);
  });
});

describe('020 · seção no perfil', () => {
  it('mostra a mais recente primeiro, o que mudou e "Nova avaliação"', () => {
    render(<AssessmentSection residentId="r1" list={list as never} go={() => undefined} mobile={false} />);
    const links = screen.getAllByRole('link');
    expect(links[0].textContent).toContain('Nova avaliação');
    expect(links[1].textContent).toContain('02/12/2026');
    expect(links[1].textContent).toContain('2 campos mudaram desde a anterior');
    expect(links[2].textContent).toContain('Admissão');
  });

  it('o cuidador não tem o botão', () => {
    const readonly = { assessments: list.assessments, permissions: { canCreate: false } };
    render(<AssessmentSection residentId="r1" list={readonly as never} go={() => undefined} mobile={false} />);
    expect(screen.queryByRole('link', { name: /Nova avaliação/ })).toBeNull();
    expect(screen.getByText(/Só enfermagem e gestor/)).toBeTruthy();
  });
});

describe('020 · registro', () => {
  it('na reavaliação copia só com "Igual à anterior" e marca o que mudou', async () => {
    server();
    render(<AssessmentEditorPage residentId="r1" go={() => undefined} />);
    const weight = (await screen.findByRole('textbox', { name: 'Peso' })) as HTMLInputElement;
    expect(weight.value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Igual à anterior: Sinais vitais e medidas' }));
    expect((screen.getByRole('textbox', { name: 'Peso' }) as HTMLInputElement).value).toBe('59,1');
    expect(screen.getByText('igual')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Peso' }), { target: { value: '58' } });
    expect(screen.getByText('mudou')).toBeTruthy();
  });

  it('propõe o dia da casa mesmo com o aparelho num fuso adiantado', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'UTC';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-30T01:00:00Z')); // 29/12 às 22:00 em São Paulo
    try {
      server();
      render(<AssessmentEditorPage residentId="r1" go={() => undefined} />);
      await screen.findByRole('textbox', { name: 'Peso' });
      const date = document.querySelector('input[type="date"]') as HTMLInputElement;
      expect([date.value, date.max]).toEqual(['2026-12-29', '2026-12-29']);
    } finally {
      vi.useRealTimers();
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });

  it('mostra o erro do servidor no campo e reusa o requestId do mesmo conteúdo', async () => {
    const calls = server();
    calls.fake.mockImplementation(async (input, init) => {
      const path = String(input);
      calls.calls.push({ url: path, init });
      if (init?.method === 'POST') {
        return new Response(
          JSON.stringify({ error: 'invalid-field', field: 'vitals.weight', reason: 'out-of-range' }),
          { status: 400 },
        );
      }
      return new Response(JSON.stringify(path.endsWith('/assessments') ? list : { resident }));
    });
    render(<AssessmentEditorPage residentId="r1" go={() => undefined} />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Peso' }), { target: { value: '999' } });
    const save = screen.getByRole('button', { name: 'Salvar avaliação' });
    fireEvent.click(save);
    expect((await screen.findByRole('alert')).textContent).toBe('Valor fora do intervalo aceito.');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar avaliação' }));
    await screen.findByRole('alert');
    const sent = calls.calls
      .filter((call) => call.init?.method === 'POST')
      .map((call) => JSON.parse(String(call.init?.body)));
    expect(sent[0].data).toEqual({ vitals: { weight: '999' } });
    expect(sent.at(-1).requestId).toBe(sent[0].requestId);
  });
});

describe('020 · leitura', () => {
  it('cuidador lê sem "Corrigir"; o histórico mostra motivo e antes/depois', async () => {
    const detail = {
      ...item('a2', '2026-12-02', 'reassessment', { vitals: { weight: '58.4' } }, 2),
      versions: [
        { version: 1, at: previous.at, by, assessedOn: '2026-12-02', data: { vitals: { weight: '54.8' } } },
        {
          version: 2,
          at: previous.at,
          by,
          assessedOn: '2026-12-02',
          data: { vitals: { weight: '58.4' } },
          reason: 'peso digitado errado',
        },
      ],
      previous: null,
      permissions: { canCorrect: false },
    };
    server((path) => (path.endsWith('/a2') ? { body: { assessment: detail } } : null));
    render(<AssessmentViewPage residentId="r1" assessmentId="a2" go={() => undefined} />);
    const history = await screen.findByRole('region', { name: 'Histórico desta avaliação' });
    expect(within(history).getByText(/peso digitado errado/)).toBeTruthy();
    expect(within(history).getByText('Peso: antes 54,8 kg, depois 58,4 kg.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Corrigir' })).toBeNull();
  });
});
