import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { PublicSiteConfiguration } from '../landing/types';
import { ApiError, api, NetworkError } from './api';
import { keepTemporaryPassword } from './handoff';
import { replaceTo } from './navigation';
import { PasswordInput } from './PasswordInput';
import { safeReturnPath } from './returnPath';
import '../../styles/tokens.css';
import '../../styles/landing.css';
import '../../styles/access.css';

type View = 'checking' | 'form' | 'unavailable';

const GENERIC_ERROR =
  'Não foi possível entrar. Confira usuário e senha ou procure o gestor.';
const COOKIES_ERROR =
  'O navegador não guardou o acesso. Confira se os cookies estão permitidos e tente de novo.';
const NETWORK_ERROR =
  'Não foi possível falar com o servidor. Confira a internet e tente de novo.';
const HELP_TEXT =
  'Para entrar pela primeira vez ou trocar a senha, procure o gestor da casa. Não há cadastro público nem recuperação por e-mail.';

export function LoginPage({
  site,
  onMustChangePassword,
}: {
  site: PublicSiteConfiguration;
  /** Senha temporária: segue para a troca sem recarregar, levando a senha digitada (só em memória). */
  onMustChangePassword?: () => void;
}) {
  const [view, setView] = useState<View>('checking');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const alert = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `Acesso da equipe — ${site.institution.name}`;
    let alive = true;
    api
      .me()
      .then((session) => {
        // Já existe sessão (ex.: aba restaurada): segue direto para o destino.
        if (alive) replaceTo(destination(session.mustChangePassword));
      })
      .catch((failure: unknown) => {
        if (!alive) return;
        if (failure instanceof ApiError && failure.status === 503) {
          setView('unavailable');
        } else {
          setView('form'); // 401 é o caso normal; falha de rede aparece ao tentar entrar
        }
      });
    return () => {
      alive = false;
    };
  }, [site.institution.name]);

  useEffect(() => {
    if (view !== 'checking') heading.current?.focus();
  }, [view]);

  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const session = await api.login(username, password);
      try {
        await api.me(); // confirma que o navegador guardou o cookie de sessão
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 401) {
          setError(COOKIES_ERROR);
          setSending(false);
          return;
        }
        throw failure;
      }
      if (session.mustChangePassword && onMustChangePassword) {
        keepTemporaryPassword(password);
        onMustChangePassword();
        return;
      }
      replaceTo(destination(session.mustChangePassword));
    } catch (failure) {
      setSending(false);
      if (failure instanceof ApiError && failure.status === 503) {
        setView('unavailable');
      } else if (failure instanceof NetworkError) {
        setError(NETWORK_ERROR);
      } else {
        setPassword('');
        setError(GENERIC_ERROR); // mesma frase para qualquer falha, inclusive bloqueio
      }
    }
  }

  return (
    <div className="access-page">
      <div className="login-layout">
        <main id="conteudo" className="login-form-wrap">
          <div className="login-form">
            {view === 'unavailable' ? (
              <>
                <img
                  className="login-brand"
                  src={site.branding.logoLight}
                  alt={site.institution.name}
                />
                <h1 ref={heading} tabIndex={-1}>
                  Acesso da equipe
                </h1>
                <p className="access-lead" role="status">
                  O acesso da equipe ainda não está disponível. Tente mais tarde.
                </p>
                <a className="button button-primary" href="/">
                  Voltar ao site
                </a>
              </>
            ) : (
              <>
                <img
                  className="login-brand"
                  src={site.branding.logoLight}
                  alt={site.institution.name}
                />
                <h1 ref={heading} tabIndex={-1}>
                  Acesso da equipe
                </h1>
                <p className="access-lead">
                  Entre com o usuário que o gestor criou para você.
                </p>
                <form className="access-form" onSubmit={submit} noValidate>
                  <div className="field">
                    <label htmlFor="login-username">Usuário</label>
                    <input
                      id="login-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      disabled={view === 'checking'}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="login-password">Senha</label>
                    <PasswordInput
                      id="login-password"
                      value={password}
                      onChange={setPassword}
                      autoComplete="current-password"
                      toggleName="senha"
                      disabled={view === 'checking'}
                    />
                  </div>
                  {error && (
                    <div
                      ref={alert}
                      className="form-alert"
                      role="alert"
                      tabIndex={-1}
                    >
                      {error}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={sending || view === 'checking'}
                  >
                    {sending ? 'Entrando…' : 'Entrar'}
                  </button>
                </form>
                <a className="login-return" href="/">
                  <span aria-hidden="true">←</span> Voltar à página institucional
                </a>
                <button
                  type="button"
                  className="link-button"
                  aria-expanded={helpOpen}
                  aria-controls={helpOpen ? 'login-help' : undefined}
                  onClick={() => setHelpOpen((open) => !open)}
                >
                  Preciso de ajuda com o acesso
                </button>
                {helpOpen && (
                  <p id="login-help" className="access-help">
                    {HELP_TEXT}
                  </p>
                )}
              </>
            )}
          </div>
        </main>
        <aside className="login-story" aria-label={site.institution.name}>
          <img src="/brand/belotti-simbolo.png" alt="" width="160" height="100" />
          <h2>Por perto, em cada cuidado.</h2>
          <p>
            Uma rotina organizada por residente, com autoria e histórico de cada
            registro.
          </p>
        </aside>
      </div>
    </div>
  );
}

/** 012 (D-010): chegou do login sem `retorno`; `/app` consome a marca uma vez. */
export const ENTRY_MARK = 'neonur.entrada';

function destination(mustChangePassword: boolean): string {
  if (mustChangePassword) return '/app/senha';
  const back = new URLSearchParams(window.location.search).get('retorno');
  if (!back) {
    try {
      window.sessionStorage.setItem(ENTRY_MARK, '1');
    } catch {
      // sem sessionStorage: a entrada abre a Visão geral, como antes
    }
  }
  return safeReturnPath(back);
}
