import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, NetworkError } from './api';
import { ConfigTabs } from './ConfigTabs';
import {
  draftOf,
  type Registration,
  type RegistrationErrors,
  RegistrationFields,
  registrationErrors,
  registrationLabel,
  registrationOf,
} from './RegistrationDialog';
import { ROLES, roleLabel } from './labels';
import { DEFAULT_PAGE_SIZE, PageSizeSelect, Pager } from './Pager';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './PasswordPage';
import type { AccountView, Role, Session } from './types';
import { handleUnauthenticated } from './useSession';
import { useMobile } from '../residents/mobile';
import { APP_ICON, AppIcon } from './icons';
import { useMediaQuery } from './useMediaQuery';

type Panel =
  | { kind: 'create' }
  | { kind: 'reset'; account: AccountView }
  | { kind: 'role'; account: AccountView }
  | { kind: 'registration'; account: AccountView }
  | { kind: 'deactivate'; account: AccountView }
  | { kind: 'activate'; account: AccountView };

const ERRORS: Record<string, string> = {
  'invalid-username':
    'Usuário inválido. Use letras minúsculas sem acento, números, ponto, hífen e sublinhado (3 a 32).',
  'username-taken': 'Já existe uma conta com esse usuário.',
  'invalid-name': 'Informe o nome completo (2 a 120 caracteres).',
  'invalid-role': 'Perfil inválido.',
  'password-too-short': `A senha temporária precisa ter ao menos ${MIN_PASSWORD_LENGTH} caracteres.`,
  'password-too-long': `A senha temporária pode ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`,
  'password-username': 'A senha temporária não pode ser igual ao usuário.',
  'password-sequence': 'Evite sequências e repetições, como 12345678.',
  'password-common': 'Essa senha é muito comum. Tente uma frase curta.',
  'last-manager':
    'Esta é a única conta de gestor ativa. Crie ou promova outro gestor antes.',
  'cannot-change-own-role': 'Você não pode alterar o seu próprio perfil.',
  'registration-changed':
    'O registro desta conta mudou enquanto você editava. Cancele e abra de novo para conferir.',
  'not-found': 'Conta não encontrada. A lista foi atualizada.',
  forbidden: 'Seu perfil não tem permissão para esta ação.',
  'password-change-required': 'Troque a sua senha antes de continuar.',
  'access-unavailable': 'O acesso da equipe está indisponível. Tente mais tarde.',
};

function messageFor(failure: unknown): string {
  if (failure instanceof ApiError) {
    return ERRORS[failure.code] ?? 'Não foi possível concluir a ação. Tente de novo.';
  }
  if (failure instanceof NetworkError) {
    return 'Não foi possível falar com o servidor. Confira a internet e tente de novo.';
  }
  return 'Não foi possível concluir a ação. Tente de novo.';
}

export type StateFilter = 'all' | 'active' | 'locked' | 'inactive' | 'pending';

const STATE_OPTIONS: Array<[StateFilter, string]> = [
  ['all', 'Todos os estados'],
  ['active', 'Ativas'],
  ['locked', 'Bloqueadas'],
  ['inactive', 'Desativadas'],
  ['pending', 'Troca de senha pendente'],
];

function matchesState(account: AccountView, filter: StateFilter): boolean {
  switch (filter) {
    case 'active':
      return account.active && !account.locked;
    case 'locked':
      return account.active && account.locked;
    case 'inactive':
      return !account.active;
    case 'pending':
      return account.active && account.mustChangePassword;
    default:
      return true;
  }
}

function stateLabel(account: AccountView): string {
  if (!account.active) return 'Desativada';
  if (account.locked && account.lockedUntil) {
    const time = new Date(account.lockedUntil).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `Bloqueada até ${time}`;
  }
  return 'Ativa';
}

export function AccountsPage({
  session,
  go,
  residentsOn = true,
  careOn = false,
}: {
  session: Session;
  go?: (path: string) => void;
  residentsOn?: boolean;
  careOn?: boolean;
}) {
  const [accounts, setAccounts] = useState<AccountView[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(0);
  const wide = useMediaQuery('(min-width: 1000px)');
  // Celular: "Nova conta" é a bolinha "+" acima da barra inferior (padrão do projeto, 2026-12-22).
  const mobile = useMobile();
  const trigger = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    try {
      const { accounts: list } = await api.accounts();
      setAccounts(list);
      setLoadError(null);
    } catch (failure) {
      if (handleUnauthenticated(failure)) return;
      setLoadError(messageFor(failure));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = (accounts ?? []).filter((account) => matchesState(account, stateFilter));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const first = currentPage * pageSize;
  const visible = filtered.slice(first, first + pageSize);

  const activeManagers = (accounts ?? []).filter(
    (account) => account.role === 'gestor' && account.active,
  );

  function open(next: Panel, from: HTMLElement | null) {
    trigger.current = from;
    setNotice(null);
    setActionError(null);
    setPanel(next);
  }
  function close() {
    setPanel(null);
    queueMicrotask(() => trigger.current?.focus());
  }
  async function done(message: string) {
    setActionError(null);
    setNotice(message);
    setPanel(null);
    await load();
  }

  return (
    <>
      <h1 tabIndex={-1}>Contas</h1>
      {go && <ConfigTabs current="/app/equipe" go={go} residentsOn={residentsOn} careOn={careOn} />}
      {mobile ? (
        <button
          type="button"
          className="acc-fab"
          aria-label="Nova conta"
          title="Nova conta"
          onClick={(event) => open({ kind: 'create' }, event.currentTarget)}
        >
          <AppIcon d={APP_ICON.plus} />
        </button>
      ) : (
        <div className="app-actions">
          <button
            type="button"
            className="button button-primary"
            onClick={(event) => open({ kind: 'create' }, event.currentTarget)}
          >
            + Nova conta
          </button>
        </div>
      )}
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
      {actionError && (
        <div className="form-alert" role="alert">
          {actionError}
        </div>
      )}
      {panel && (
        <ActionPanel
          key={panel.kind === 'create' ? 'create' : `${panel.kind}-${panel.account.id}`}
          registrationsOn={(accounts ?? []).some((account) => account.registration !== undefined)}
          panel={panel}
          onCancel={close}
          onDone={done}
          onStale={load}
        />
      )}
      {loadError && (
        <div className="status-page">
          <p role="alert" className="form-alert">
            {loadError}
          </p>
          <button type="button" className="button button-outline" onClick={() => void load()}>
            Tentar novamente
          </button>
        </div>
      )}
      {!loadError && accounts === null && <p role="status">Carregando contas…</p>}
      {accounts && accounts.length === 0 && <p>Nenhuma conta cadastrada.</p>}
      {accounts && accounts.length > 0 && (
        <>
          <div className="list-toolbar">
            <div className="field">
              <label htmlFor="accounts-state">Estado</label>
              <select
                id="accounts-state"
                value={stateFilter}
                onChange={(event) => {
                  setStateFilter(event.target.value as StateFilter);
                  setPage(0);
                }}
              >
                {STATE_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <PageSizeSelect
              value={pageSize}
              onChange={(size) => {
                setPageSize(size);
                setPage(0);
              }}
            />
          </div>
          {filtered.length === 0 ? (
            <p>Nenhuma conta com esse estado.</p>
          ) : (
            <AccountList
              accounts={visible}
              wide={wide}
              session={session}
              lastManagerId={activeManagers.length === 1 ? activeManagers[0].id : null}
              onAction={open}
              onUnlock={async (account, from) => {
                trigger.current = from;
                try {
                  await api.unlock(account.id);
                  await done(`${account.name} foi desbloqueada.`);
                } catch (failure) {
                  if (handleUnauthenticated(failure)) return;
                  setNotice(null);
                  setActionError(messageFor(failure));
                  if (failure instanceof ApiError && failure.code === 'not-found') {
                    await load();
                  }
                }
              }}
            />
          )}
          {filtered.length > 0 && (
            <Pager
              label="Paginação da equipe"
              summary={`Página ${currentPage + 1} de ${pages} · ${first + 1} a ${first + visible.length} de ${filtered.length}`}
              canPrevious={currentPage > 0}
              canNext={currentPage < pages - 1}
              onPrevious={() => setPage(currentPage - 1)}
              onNext={() => setPage(currentPage + 1)}
            />
          )}
        </>
      )}
    </>
  );
}

function AccountList({
  accounts,
  wide,
  session,
  lastManagerId,
  onAction,
  onUnlock,
}: {
  accounts: AccountView[];
  wide: boolean;
  session: Session;
  lastManagerId: string | null;
  onAction: (panel: Panel, from: HTMLElement | null) => void;
  onUnlock: (account: AccountView, from: HTMLElement | null) => void;
}) {
  const actions = (account: AccountView) => (
    <ActionsMenu
      account={account}
      own={account.username === session.username}
      isLastManager={account.id === lastManagerId}
      onAction={onAction}
      onUnlock={onUnlock}
    />
  );
  if (wide) {
    // Com a barra lateral (009) e o texto ampliado, a tabela rola no próprio quadro.
    return (
      <div className="table-scroll">
        <table className="accounts-table">
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Usuário</th>
              <th scope="col">Perfil</th>
              <th scope="col">Estado</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.id}>
                <th scope="row">
                  {account.name}
                  {account.registration && (
                    <span className="cr-regline">{account.registration.label}</span>
                  )}
                </th>
                <td>{account.username}</td>
                <td>{roleLabel[account.role]}</td>
                <td>
                  {stateLabel(account)}
                  {account.mustChangePassword && account.active && (
                    <span className="badge"> Troca de senha pendente</span>
                  )}
                </td>
                <td>{actions(account)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <ul className="accounts-list">
      {accounts.map((account) => (
        <li key={account.id} className="account-card">
          <h2>{account.name}</h2>
          {account.registration && <p className="cr-regline">{account.registration.label}</p>}
          <p className="account-meta">
            {account.username} · {roleLabel[account.role]}
          </p>
          <p>
            <span className={account.active && !account.locked ? 'badge' : 'badge badge-warn'}>
              {stateLabel(account)}
            </span>
            {account.mustChangePassword && account.active && (
              <span className="badge"> Troca de senha pendente</span>
            )}
          </p>
          {actions(account)}
        </li>
      ))}
    </ul>
  );
}

function ActionsMenu({
  account,
  own,
  isLastManager,
  onAction,
  onUnlock,
}: {
  account: AccountView;
  own: boolean;
  isLastManager: boolean;
  onAction: (panel: Panel, from: HTMLElement | null) => void;
  onUnlock: (account: AccountView, from: HTMLElement | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const id = `menu-${account.id}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function choose(run: () => void) {
    setOpen(false);
    run();
  }
  return (
    <div className="account-menu">
      <button
        ref={button}
        type="button"
        className="button button-outline"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Ações de ${account.name}`}
        onClick={() => setOpen(!open)}
      >
        Ações ▾
      </button>
      {open && (
        <div id={id} className="account-menu-items">
          <button
            type="button"
            onClick={() => choose(() => onAction({ kind: 'reset', account }, button.current))}
          >
            Redefinir senha
          </button>
          {!own && (
            <button
              type="button"
              onClick={() => choose(() => onAction({ kind: 'role', account }, button.current))}
            >
              Alterar perfil
            </button>
          )}
          {account.registration !== undefined && (
            <button
              type="button"
              onClick={() =>
                choose(() => onAction({ kind: 'registration', account }, button.current))
              }
            >
              Registro profissional
            </button>
          )}
          {account.locked && account.active && (
            <button type="button" onClick={() => choose(() => onUnlock(account, button.current))}>
              Desbloquear
            </button>
          )}
          {account.active && !isLastManager && (
            <button
              type="button"
              onClick={() => choose(() => onAction({ kind: 'deactivate', account }, button.current))}
            >
              Desativar
            </button>
          )}
          {!account.active && (
            <button
              type="button"
              onClick={() => choose(() => onAction({ kind: 'activate', account }, button.current))}
            >
              Reativar
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ActionPanel({
  panel,
  onCancel,
  onDone,
  onStale,
  registrationsOn,
}: {
  registrationsOn: boolean;
  panel: Panel;
  onCancel: () => void;
  onDone: (message: string) => Promise<void>;
  onStale: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>(
    panel.kind === 'role' ? panel.account.role : 'cuidador',
  );
  const [password, setPassword] = useState('');
  const [draft, setDraft] = useState(() =>
    draftOf(panel.kind === 'registration' ? panel.account.registration : null),
  );
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  const editDraft = (next: typeof draft) => {
    setDraft(next);
    setFieldErrors({});
    setError(null);
  };

  const target = panel.kind === 'create' ? null : panel.account;
  const first = target ? target.name.split(' ')[0] : '';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (
      (panel.kind === 'create' || panel.kind === 'reset') &&
      password.length < MIN_PASSWORD_LENGTH
    ) {
      setError(ERRORS['password-too-short']);
      return;
    }
    if (panel.kind === 'create' || panel.kind === 'registration') {
      const problems = registrationErrors(draft);
      setFieldErrors(problems);
      if (Object.keys(problems).length > 0) {
        setError('Não foi possível salvar. Confira os campos marcados.');
        return;
      }
    }
    setSending(true);
    setError(null);
    try {
      if (panel.kind === 'create') {
        await api.createAccount({
          username,
          name,
          role,
          temporaryPassword: password,
          ...(registrationOf(draft) ? { registration: registrationOf(draft) ?? undefined } : {}),
        });
        await onDone(`Conta criada para ${name.trim()}. A pessoa precisa trocar a senha no primeiro acesso.`);
      } else if (panel.kind === 'reset') {
        await api.resetPassword(panel.account.id, password);
        await onDone(`Senha de ${panel.account.name} redefinida. Ela precisará trocá-la ao entrar.`);
      } else if (panel.kind === 'registration') {
        await api.setRegistration(panel.account.id, registrationOf(draft), seenLabel());
        await onDone(`Registro profissional de ${panel.account.name} salvo.`);
      } else if (panel.kind === 'role') {
        await api.setRole(panel.account.id, role);
        await onDone(`Perfil de ${panel.account.name} alterado para ${roleLabel[role]}.`);
      } else if (panel.kind === 'deactivate') {
        await api.deactivate(panel.account.id);
        await onDone(`${panel.account.name} foi desativada.`);
      } else {
        await api.activate(panel.account.id);
        await onDone(`${panel.account.name} foi reativada e precisará trocar a senha ao entrar.`);
      }
    } catch (failure) {
      setSending(false);
      if (handleUnauthenticated(failure)) return;
      if (failure instanceof ApiError && ['not-found', 'registration-changed'].includes(failure.code)) {
        await onStale();
      }
      setError(messageFor(failure));
    }
  }

  async function removeRegistration() {
    if (sending || panel.kind !== 'registration') return;
    setSending(true);
    try {
      await api.setRegistration(panel.account.id, null, seenLabel());
      await onDone(`Registro profissional de ${panel.account.name} removido.`);
    } catch (failure) {
      setSending(false);
      if (handleUnauthenticated(failure)) return;
      if (failure instanceof ApiError && failure.code === 'registration-changed') await onStale();
      setError(messageFor(failure));
    }
  }

  function seenLabel(): string | null {
    return panel.kind === 'registration' ? (panel.account.registration?.label ?? null) : null;
  }

  const titles = {
    create: 'Nova conta',
    reset: `Redefinir senha de ${target?.name ?? ''}`,
    role: `Alterar perfil de ${target?.name ?? ''}`,
    registration: `Registro profissional de ${target?.name ?? ''}`,
    deactivate: `Desativar ${target?.name ?? ''}`,
    activate: `Reativar ${target?.name ?? ''}`,
  } as const;

  return (
    <form className="panel access-form" onSubmit={submit} noValidate aria-labelledby="panel-title">
      <h2 id="panel-title" ref={heading} tabIndex={-1}>
        {titles[panel.kind]}
      </h2>
      {panel.kind === 'create' && (
        <>
          <div className="field">
            <label htmlFor="account-name">Nome completo</label>
            <input
              id="account-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="account-username">Usuário</label>
            <input
              id="account-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="account-username-hint"
              required
            />
            <p className="hint" id="account-username-hint">
              Letras sem acento, números, ponto, hífen e sublinhado; 3 a 32 caracteres.
            </p>
          </div>
        </>
      )}
      {(panel.kind === 'create' || panel.kind === 'role') && (
        <div className="field">
          <label htmlFor="account-role">Perfil</label>
          <select
            id="account-role"
            value={role}
            onChange={(event) => setRole(event.target.value as Role)}
          >
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {roleLabel[value]}
              </option>
            ))}
          </select>
        </div>
      )}
      {(panel.kind === 'create' || panel.kind === 'reset') && (
        <div className="field">
          <label htmlFor="account-password">
            Senha temporária (mín. {MIN_PASSWORD_LENGTH})
          </label>
          <input
            id="account-password"
            type="text"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="account-password-hint"
            required
          />
          <p className="hint" id="account-password-hint">
            Entregue a senha temporária à pessoa por conta própria. Ela será obrigada a trocar no
            primeiro acesso.
          </p>
        </div>
      )}
      {panel.kind === 'create' && registrationsOn && (
        <fieldset className="cr-regset">
          <legend>Registro profissional (opcional)</legend>
          <RegistrationFields draft={draft} errors={fieldErrors} onChange={editDraft} />
        </fieldset>
      )}
      {panel.kind === 'registration' && (
        <>
          <p className="hint">
            Opcional, para qualquer perfil. Aparece junto do nome nos registros que a pessoa fizer
            daqui em diante e nos relatórios. O sistema não confere o número no conselho.
          </p>
          <RegistrationFields draft={draft} errors={fieldErrors} onChange={editDraft} />
          {!error && registrationOf(draft) && Object.keys(registrationErrors(draft)).length === 0 && (
            <p className="cr-preview">
              Vai aparecer como:{' '}
              <b>
                {panel.account.name} · {registrationLabel(registrationOf(draft) as Registration)}
              </b>
            </p>
          )}
        </>
      )}
      {panel.kind === 'deactivate' && <p>{first} não poderá mais entrar. Confirmar?</p>}
      {panel.kind === 'activate' && (
        <p>{first} poderá entrar de novo e terá de trocar a senha no primeiro acesso. Confirmar?</p>
      )}
      {error && (
        <div ref={alert} className="form-alert" role="alert" tabIndex={-1}>
          {error}
        </div>
      )}
      <div className="panel-actions">
        <button
          type="submit"
          className={`button ${panel.kind === 'deactivate' ? 'button-danger' : 'button-primary'}`}
          disabled={sending}
        >
          {sending ? 'Salvando…' : panel.kind === 'create' ? 'Criar conta' : 'Confirmar'}
        </button>
        <button type="button" className="button button-outline" onClick={onCancel}>
          Cancelar
        </button>
        {panel.kind === 'registration' && panel.account.registration && (
          <button
            type="button"
            className="button button-outline cr-remove"
            disabled={sending}
            onClick={() => void removeRegistration()}
          >
            Remover registro
          </button>
        )}
      </div>
    </form>
  );
}
