// Reordenar campos (010, FR-018): funções puras; a tela só liga isto ao teclado, aos botões e ao dedo.

/** Move o item de `from` para `to`; fora dos limites, nada muda. */
export function move<T>(list: ReadonlyArray<T>, from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Posição de destino ao soltar a alça na altura `y`: antes do primeiro item cuja metade de cima
 * ainda está abaixo do ponteiro; depois do último, se não houver.
 */
export function dropIndex(
  rects: ReadonlyArray<{ top: number; height: number }>,
  y: number,
  from: number,
): number {
  let target = rects.findIndex((rect) => y < rect.top + rect.height / 2);
  if (target < 0) return rects.length - 1;
  if (target > from) target -= 1;
  return target;
}
