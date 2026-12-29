import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { settingsItems } from '../../src/features/access/menu';
import { shiftGroups } from '../../src/features/care/routine/shiftGroups';
import type { TaskRow } from '../../src/features/care/routine/types';
import { messages, parseShifts } from '../../src/features/care/shifts/shifts';

// 020 (US4): espelho da validação, grupos da Rotina e a aba nova.

// Lido do disco, não importado: o build da imagem só enxerga frontend/.
const cases: {
  name: string;
  shifts: Parameters<typeof parseShifts>[0];
  ok?: string[];
  error?: { reason: string; at?: string };
}[] = JSON.parse(
  readFileSync(resolve(__dirname, '../../../backend/tests/fixtures/shift_cases_020.json'), 'utf8'),
);

describe('020 · validação dos plantões (mesmos casos do servidor)', () => {
  for (const item of cases) {
    it(item.name, () => {
      const found = parseShifts(item.shifts);
      if (item.ok) {
        expect('ok' in found && found.ok.map((s) => s.name)).toEqual(item.ok);
      } else {
        const error = item.error as { reason: string; at?: string };
        expect(found).toEqual(
          error.at ? { error: error.reason, at: error.at } : { error: error.reason },
        );
      }
    });
  }

  it('diz o horário e os plantões', () => {
    expect(
      messages([
        { name: 'Diurno', start: '07:00', end: '20:00' },
        { name: 'Noturno', start: '19:00', end: '07:00' },
      ]),
    ).toEqual(['Diurno e Noturno se sobrepõem das 19:00 às 20:00.']);
    expect(
      messages([
        { name: 'Diurno', start: '07:00', end: '18:00' },
        { name: 'Noturno', start: '19:00', end: '07:00' },
      ]),
    ).toEqual(['Das 18:00 às 19:00, nenhum plantão cobre o horário.']);
  });
});

describe('020 · Rotina por plantão', () => {
  const task = (time: string, key: string, day: string) =>
    ({ time, shift: { key, day } }) as TaskRow;

  it('o noturno de ontem vem primeiro', () => {
    const groups = shiftGroups(
      [
        task('02:00', 's2', '2026-12-22'),
        task('08:00', 's1', '2026-12-23'),
        task('20:00', 's2', '2026-12-23'),
      ],
      [
        { key: 's1', name: 'Diurno', start: '07:00', end: '19:00' },
        { key: 's2', name: 'Noturno', start: '19:00', end: '07:00' },
      ],
      '2026-12-23',
    );
    expect(groups.map((g) => `${g.title} · ${g.range}`)).toEqual([
      'Noturno de 22/12 · até 07:00',
      'Diurno · 07:00–19:00',
      'Noturno · 19:00–07:00',
    ]);
  });
});

describe('020 · aba Plantões', () => {
  it('só com Cuidados ligado, antes de Logs', () => {
    expect(settingsItems(true).map((i) => i.label)).not.toContain('Plantões');
    expect(settingsItems(true, true).map((i) => i.label)).toEqual([
      'Contas',
      'Perfis de acesso',
      'Plantões',
      'Logs',
    ]);
  });
});
