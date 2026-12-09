// Aviso de uma tela para a seguinte (010): "Cuidado salvo" aparece na lista depois do editor.
// Só memória; some depois de lido.

let message: string | null = null;

export function setFlash(text: string): void {
  message = text;
}

export function takeFlash(): string | null {
  const text = message;
  message = null;
  return text;
}
