import { describe, expect, it } from 'vitest';
import { dropIndex, move } from '../../src/features/care/reorder';

describe('reordenar campos (010, FR-018)', () => {
  it('move para cima, para baixo e ignora posições inválidas', () => {
    expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(move(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(move(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
    expect(move(['a', 'b', 'c'], 0, 3)).toEqual(['a', 'b', 'c']);
    expect(move(['a', 'b', 'c'], -1, 1)).toEqual(['a', 'b', 'c']);
  });

  it('não altera a lista de origem', () => {
    const list = ['a', 'b'];
    move(list, 0, 1);
    expect(list).toEqual(['a', 'b']);
  });

  it('destino do arrasto: metade de cima do item sob o ponteiro', () => {
    const rects = [0, 1, 2, 3].map((i) => ({ top: i * 100, height: 100 }));
    expect(dropIndex(rects, 10, 2)).toBe(0); // acima do primeiro
    expect(dropIndex(rects, 160, 0)).toBe(1); // metade de baixo do segundo: antes do terceiro
    expect(dropIndex(rects, 120, 3)).toBe(1); // metade de cima do segundo: sobe até ele
    expect(dropIndex(rects, 999, 0)).toBe(3); // depois do último
    expect(dropIndex(rects, 250, 2)).toBe(2); // solto onde estava
  });
});
