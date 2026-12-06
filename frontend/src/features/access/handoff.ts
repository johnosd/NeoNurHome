// Entrega a senha temporária da tela de entrada para a troca obrigatória, SÓ em memória e SÓ
// durante a mesma carga da página: nada vai a localStorage, sessionStorage, URL ou cookie.
// Uma recarga da página (ou qualquer outro caminho até a troca) esvazia o valor.

let pending: string | null = null;

export function keepTemporaryPassword(password: string): void {
  pending = password;
}

/** Devolve a senha guardada uma única vez e a esquece. */
export function takeTemporaryPassword(): string | null {
  const value = pending;
  pending = null;
  return value;
}
