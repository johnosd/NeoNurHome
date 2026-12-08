// Celular = largura até 767,98 px (008, R-004). Sem `matchMedia` (jsdom) vale o PC, o que mantém
// os testes e contratos da 006/007 como estão.

import { useMediaQuery } from '../access/useMediaQuery';

/** Precisa conter `max-width`: é assim que o contrato da 008 simula o celular. */
export const MOBILE_QUERY = '(max-width: 767.98px)';

/** Acompanha a largura ao vivo (lista, perfil e edição trocam de desenho ao girar). */
export function useMobile(): boolean {
  return useMediaQuery(MOBILE_QUERY);
}
