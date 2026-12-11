import { describe, expect, it } from 'vitest';
import {
  clockOf,
  columnTotal,
  dayReference,
  detailText,
  heightPercent,
  maxColumn,
  nowPosition,
  rotinaLink,
  verdict,
} from '../../src/features/care/panel/panel';

const col = (hour: number, done = 0, open = 0, late = 0, skipped = 0) => ({
  hour,
  done,
  open,
  late,
  skipped,
});
const counts = (late: number) => ({ done: 1, open: 1, late, skipped: 0, cancelled: 0 });

describe('painel de rotinas (014): funções puras', () => {
  it('a maior coluna define a escala comum, com mínimo 1', () => {
    const hours = [col(6, 1, 1), col(7, 4, 2, 1, 1), col(8)];
    expect(columnTotal(hours[1])).toBe(8);
    expect(maxColumn(hours)).toBe(8);
    expect(maxColumn([col(6), col(7)])).toBe(1);
    expect(heightPercent(4, 8)).toBe(50);
  });

  it('posição de "agora": hora e minuto sobre o eixo; fora dele ou sem hora, nenhuma', () => {
    const hours = [col(6), col(7), col(8), col(9)];
    expect(nowPosition('07:30', hours)).toBeCloseTo(37.5);
    expect(nowPosition('06:00', hours)).toBe(0);
    expect(nowPosition('10:00', hours)).toBeNull();
    expect(nowPosition(null, hours)).toBeNull();
    expect(nowPosition('07:30', [])).toBeNull();
  });

  it('veredito: sem tarefas nada; com atraso a contagem; sem atraso "Sem atrasos"', () => {
    expect(verdict({ total: 0, counts: counts(0) })).toEqual({ kind: 'none' });
    expect(verdict({ total: 4, counts: counts(3) })).toEqual({ kind: 'late', text: '3 em atraso' });
    expect(verdict({ total: 4, counts: counts(0) })).toEqual({ kind: 'ok', text: 'Sem atrasos' });
  });

  it('texto da hora, no singular e no plural', () => {
    expect(detailText(col(15, 4, 3, 0, 0))).toBe(
      '15h: 4 feitas, 3 abertas, 0 em atraso, 0 não realizadas',
    );
    expect(detailText(col(9, 1, 1, 1, 1))).toBe(
      '9h: 1 feita, 1 aberta, 1 em atraso, 1 não realizada',
    );
  });

  it('referência do dia e hora de um instante', () => {
    expect(dayReference({ day: 'today', nowAt: '15:20' })).toBe('Hoje · 15:20');
    expect(dayReference({ day: 'yesterday', nowAt: null })).toBe('Ontem · encerrado');
    expect(clockOf('2026-12-07T09:00')).toBe('09:00');
  });

  it('link da Rotina: no dia mostrado, filtrada por Atrasados só quando há atraso', () => {
    expect(rotinaLink({ date: '2026-12-08', counts: counts(2) })).toBe(
      '/app/rotina?data=2026-12-08&mostrar=late',
    );
    expect(rotinaLink({ date: '2026-12-07', counts: counts(0) })).toBe('/app/rotina?data=2026-12-07');
  });
});
