import { type Ref, useState } from 'react';

/** Campo de senha com botão de olho para mostrar ou ocultar o que foi digitado. */
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  toggleName,
  inputRef,
  disabled,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  /** Nome acessível do botão, ex.: "senha" gera "Mostrar senha" e "Ocultar senha". */
  toggleName: string;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password-field">
      <input
        id={id}
        ref={inputRef}
        name={id}
        type={shown ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        required
      />
      <button
        type="button"
        className="password-toggle"
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
      >
        <EyeIcon off={shown} />
        <span className="visually-hidden">
          {shown ? 'Ocultar' : 'Mostrar'} {toggleName}
        </span>
      </button>
    </div>
  );
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}
