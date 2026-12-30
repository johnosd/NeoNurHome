import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ApiError, api, NetworkError } from './api';
import { PasswordInput } from './PasswordInput';
import { handleUnauthenticated } from './useSession';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

const MESSAGES: Record<string, string> = {
  'password-too-short': `A nova senha precisa ter ao menos ${MIN_PASSWORD_LENGTH} caracteres.`,
  'password-too-long': `A nova senha pode ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`,
  // 021: a tela confere só o tamanho; estes motivos vêm do servidor.
  'password-username': 'A senha não pode ser igual ao seu usuário.',
  'password-sequence': 'Evite sequências e repetições, como 12345678.',
  'password-common': 'Essa senha é muito comum. Tente uma frase curta.',
  'password-unchanged': 'Use uma senha diferente da atual.',
  'invalid-credentials': 'Senha atual incorreta.',
};

export function PasswordPage({
  mandatory,
  initialCurrent = '',
  onChanged,
  onCancel,
}: {
  mandatory: boolean;
  /** Senha atual já preenchida (a temporária recém-digitada na entrada). */
  initialCurrent?: string;
  onChanged: () => void;
  onCancel: () => void;
}) {
  const [current, setCurrent] = useState(initialCurrent);
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string; form?: string }>({});
  const [sending, setSending] = useState(false);
  const currentInput = useRef<HTMLInputElement>(null);
  const nextInput = useRef<HTMLInputElement>(null);
  const confirmInput = useRef<HTMLInputElement>(null);
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors.current) currentInput.current?.focus();
    else if (errors.next) nextInput.current?.focus();
    else if (errors.confirm) confirmInput.current?.focus();
    else if (errors.form) alert.current?.focus();
  }, [errors]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const found: typeof errors = {};
    if (next.length < MIN_PASSWORD_LENGTH) found.next = MESSAGES['password-too-short'];
    else if (next.length > MAX_PASSWORD_LENGTH) found.next = MESSAGES['password-too-long'];
    else if (next === current) found.next = MESSAGES['password-unchanged'];
    else if (confirm !== next) found.confirm = 'As senhas não conferem.';
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    setErrors({});
    setSending(true);
    try {
      await api.changePassword(current, next);
      onChanged();
    } catch (failure) {
      setSending(false);
      if (handleUnauthenticated(failure)) return;
      if (failure instanceof ApiError && failure.code === 'invalid-credentials') {
        setErrors({ current: MESSAGES['invalid-credentials'] });
      } else if (failure instanceof ApiError && MESSAGES[failure.code]) {
        setErrors({ next: MESSAGES[failure.code] });
      } else if (failure instanceof NetworkError) {
        setErrors({ form: 'Não foi possível falar com o servidor. Tente de novo.' });
      } else {
        setErrors({ form: 'Não foi possível salvar a senha. Tente de novo.' });
      }
    }
  }

  return (
    <section className="access-card" aria-labelledby="password-title">
      <h1 id="password-title" tabIndex={-1}>
        {mandatory ? 'Defina sua senha' : 'Alterar senha'}
      </h1>
      {mandatory && (
        <p className="access-lead">
          Escolha uma nova senha para continuar.
        </p>
      )}
      <form className="access-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="password-current">Senha atual</label>
          <PasswordInput
            id="password-current"
            inputRef={currentInput}
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
            toggleName="senha atual"
            invalid={Boolean(errors.current)}
            describedBy={errors.current ? 'password-current-error' : undefined}
          />
          {errors.current && (
            <p className="field-error" id="password-current-error">
              {errors.current}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="password-new">
            Nova senha (mín. {MIN_PASSWORD_LENGTH})
          </label>
          <PasswordInput
            id="password-new"
            inputRef={nextInput}
            value={next}
            onChange={setNext}
            autoComplete="new-password"
            toggleName="nova senha"
            invalid={Boolean(errors.next)}
            describedBy={errors.next ? 'password-new-error' : undefined}
          />
          {errors.next && (
            <p className="field-error" id="password-new-error">
              {errors.next}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="password-confirm">Confirmar nova senha</label>
          <PasswordInput
            id="password-confirm"
            inputRef={confirmInput}
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            toggleName="confirmação da nova senha"
            invalid={Boolean(errors.confirm)}
            describedBy={errors.confirm ? 'password-confirm-error' : undefined}
          />
          {errors.confirm && (
            <p className="field-error" id="password-confirm-error">
              {errors.confirm}
            </p>
          )}
        </div>
        {errors.form && (
          <div ref={alert} className="form-alert" role="alert" tabIndex={-1}>
            {errors.form}
          </div>
        )}
        <button type="submit" className="button button-primary" disabled={sending}>
          {sending ? 'Salvando…' : 'Salvar senha'}
        </button>
        {!mandatory && (
          <button type="button" className="button button-outline" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </form>
    </section>
  );
}
