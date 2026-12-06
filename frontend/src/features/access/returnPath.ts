// Destino de retorno após a entrada: só caminhos internos `/app…`.
// ESPELHO de backend/app/access/returnpath.py: manter as duas regras em sincronia (R-007);
// os mesmos casos de teste existem nos dois lados.

export const DEFAULT_RETURN = '/app';
const MAX_LENGTH = 512;
const ROOT = /^\/app(?:[/?#]|$)/;
const ENCODED_DANGER = /%(?:2e|2f|5c)/i;

export function safeReturnPath(value: string | null | undefined): string {
  if (!value || value.length > MAX_LENGTH || !ROOT.test(value)) {
    return DEFAULT_RETURN;
  }
  if (
    value.includes('//') ||
    value.includes('\\') ||
    value.includes(':') ||
    value.includes('..')
  ) {
    return DEFAULT_RETURN;
  }
  if (ENCODED_DANGER.test(value)) return DEFAULT_RETURN;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || code > 126) return DEFAULT_RETURN; // controle e não ASCII
  }
  return value;
}
