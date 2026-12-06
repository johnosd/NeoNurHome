// Única porta de navegação do acesso da equipe: facilita trocar nos testes e garante que
// sair ou perder a sessão recarregue a página (limpa todo o estado em memória, FR-018).

export function goTo(path: string): void {
  window.location.assign(path);
}

export function replaceTo(path: string): void {
  window.location.replace(path);
}

export function loginUrl(returnTo?: string): string {
  return returnTo
    ? `/entrar?retorno=${encodeURIComponent(returnTo)}`
    : '/entrar';
}
