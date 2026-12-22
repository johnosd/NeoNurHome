// Cadastro novo no celular em passo a passo (008, US1). Regras: logic/wizard.md e wizard.ts;
// desenho: protótipo aprovado .docs/prototipos/residentes-celular/2-cadastro-novo.html (proposta A)
// e o bloco do percentual (4-percentual.html). Contrato: tests/contracts/008-residentes-celular.test.tsx.
//
// Grava ao avançar: o nome cria o residente (POST); cada resposta seguinte vai sozinha (PATCH de uma
// chave, com a versão atual). Uma nova tentativa da mesma gravação usa o mesmo `requestId`.

import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { NetworkError } from '../access/api';
import { AppLink } from '../access/AppShell';
import { LEAVE_MESSAGE, useUnsavedChanges } from '../access/leaveGuard';
import { ResidentsApiError, newRequestId, residentsApi } from './api';
import { SECTIONS, UFS } from './catalog';
import { CompletionSummary, sectionProgress } from './CompletionSummary';
import { CepNotice, Field } from './fields';
import {
  dateLimits,
  fieldMessage,
  maskCpf,
  maskPhone,
  maskPostalCode,
  NAME_RULE_MESSAGE,
} from './format';
import { ICON, LineIcon } from './icons';
import { canFramePhoto, IMAGE_TYPES, imageProblem, shrinkPhoto } from './photo';
import { PhotoFrameDialog } from './PhotoFrameDialog';
import type { Address, ResidentView } from './types';
import { useCepLookup } from './useCepLookup';
import {
  type Answer,
  checkAnswer,
  cleanName,
  displayName,
  EMPTY_ANSWER,
  fillQuestion,
  isChanged,
  mainLabel,
  nextIndex,
  payloadOf,
  previousIndex,
  savedAnswer,
  type Step,
  visibleSteps,
} from './wizard';

/** "Cadastrar outro residente" recomeça do zero (sem reaproveitar estado nenhum). */
export function ResidentWizardPage({ go }: { go: (path: string) => void }) {
  const [round, setRound] = useState(0);
  return <Wizard key={round} go={go} again={() => setRound((n) => n + 1)} />;
}

type Owner = { id: string; name: string; archived: boolean };
type PhotoState = { status: 'idle' } | { status: 'sending' | 'failed'; file: File; requestId: string };

const MANUAL_FIELDS: [string, string][] = [
  ['street', 'Logradouro'],
  ['number', 'Número'],
  ['complement', 'Complemento'],
  ['neighborhood', 'Bairro'],
  ['city', 'Cidade'],
  ['state', 'Estado / UF'],
];

function Wizard({ go, again }: { go: (path: string) => void; again: () => void }) {
  const [hidden, setHidden] = useState<Set<string> | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [resident, setResident] = useState<ResidentView | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer>(EMPTY_ANSWER);
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [owner, setOwner] = useState<Owner | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [manual, setManual] = useState(false);
  const [photo, setPhoto] = useState<PhotoState>({ status: 'idle' });
  const [framing, setFraming] = useState<File | null>(null);
  // O POST do nome mantém o id até dar certo; cada PATCH mantém o id enquanto a resposta for a mesma.
  const createId = useRef(newRequestId());
  const pending = useRef<{ body: string; requestId: string } | null>(null);
  const focusMore = useRef(false);
  const focusStep = useRef(true);

  const steps = useMemo(() => (hidden ? visibleSteps(hidden) : []), [hidden]);
  const step: Step | undefined = steps[index];
  const data = resident?.data ?? {};

  // Itens ocultos do perfil vêm da lista (o servidor recusa item oculto de todo jeito).
  const load = useCallback(() => {
    let alive = true;
    residentsApi
      .list()
      .then((list) => {
        if (!alive) return;
        if (!list.permissions.canCreate) go('/app/residentes');
        else setHidden(new Set(list.hidden));
      })
      .catch(() => {
        if (alive) setLoadError(true);
      });
    return () => {
      alive = false;
    };
  }, [go]);
  useEffect(() => load(), [load]);

  // 007: o endereço pelo CEP, igual ao formulário (um bloco só, o do residente).
  const cep = useCepLookup({
    read: (key) => (key === 'resident' ? answer.address : undefined),
    prefix: () => 'address',
    apply: (_key, next, filled) => {
      if (!filled.length) return;
      setAnswer((current) => ({ ...current, address: next }));
      setError(null);
    },
  });
  const cepStatus = cep.statuses.resident ?? null;
  const lockedAddress = cep.locked('resident', answer.address);
  useEffect(() => {
    if (cepStatus === 'not-found' || cepStatus === 'unavailable') setManual(true);
  }, [cepStatus]);

  const dirty =
    !finished &&
    !!step &&
    (resident ? isChanged(step, answer, data) : step.key === 'name' && !!answer.text.trim());
  useUnsavedChanges(dirty);

  // Ao trocar de passo, o foco vai para o campo (ou para a escolha marcada / a primeira).
  useEffect(() => {
    if (!focusStep.current || !hidden) return;
    focusStep.current = false;
    const target =
      document.querySelector<HTMLElement>('.rs-wz [data-wz-focus]') ??
      document.querySelector<HTMLElement>('.rs-wz input[type="radio"]');
    target?.focus();
  });

  useEffect(() => {
    if (!focusMore.current) return;
    focusMore.current = false;
    document.getElementById('wz-more')?.focus();
  });

  function show(at: number, from: ResidentView['data']) {
    const target = steps[at];
    focusStep.current = true;
    setIndex(at);
    setAnswer(savedAnswer(target, from));
    setError(null);
    setAlert(null);
    setOwner(null);
    setManual(false);
    setPhoto({ status: 'idle' });
    if (target.kind === 'address') cep.reset({ resident: from.address });
  }

  function advance(from: ResidentView['data']) {
    const next = nextIndex(steps, index, from);
    if (next >= steps.length) {
      focusStep.current = true;
      setFinished(true);
      setAlert(null);
      return;
    }
    show(next, from);
  }

  function back() {
    if (index === 0 || busy) return;
    // Decide pelo estado da tela, não pelo aviso de saída: o aviso só se atualiza depois do
    // desenho, e um toque logo após salvar ainda o encontraria ligado.
    if (dirty && !window.confirm(LEAVE_MESSAGE)) return;
    show(previousIndex(steps, index, data), data);
  }

  function failed(problem: unknown, current: ResidentView | null) {
    if (problem instanceof ResidentsApiError) {
      const field = typeof problem.body.field === 'string' ? problem.body.field : null;
      if (problem.code === 'invalid-field' && field) {
        setError(
          field === 'name' || field.endsWith('.name') ? NAME_RULE_MESSAGE : fieldMessage(field),
        );
      } else if (problem.code === 'cpf-taken') {
        setOwner(problem.body.existing as Owner);
        setError('Este CPF já está no cadastro de outro residente.');
      } else if (problem.code === 'resident-changed' && current) {
        const latest = problem.body.resident as ResidentView | undefined;
        if (latest) setResident(latest);
        pending.current = null;
        setAlert(
          'Este cadastro foi alterado por outra pessoa enquanto você preenchia. Sua resposta foi mantida: confira e toque no botão de novo.',
        );
      } else {
        setAlert('Não foi possível salvar esta resposta. Tente de novo.');
      }
    } else if (problem instanceof NetworkError) {
      setAlert('Não foi possível salvar: sem conexão. Sua resposta foi mantida; tente de novo.');
    } else {
      setAlert('Não foi possível salvar esta resposta. Tente de novo.');
    }
  }

  async function save(current: Answer) {
    if (!step || busy || step.kind === 'photo') return;
    setError(null);
    setAlert(null);
    setOwner(null);
    const problem = checkAnswer(step, current, data);
    if (problem) {
      setError(problem);
      return;
    }
    if (resident && !isChanged(step, current, data)) {
      advance(data);
      return;
    }
    setBusy(true);
    try {
      let saved: ResidentView;
      if (!resident) {
        const name = cleanName(current.text);
        ({ resident: saved } = await residentsApi.create(createId.current, { name }));
        // Repetição de um POST que já tinha chegado devolve o nome da primeira vez.
        if (saved.data.name !== name) {
          ({ resident: saved } = await residentsApi.update(saved.id, newRequestId(), saved.version, {
            name,
          }));
        }
      } else {
        const payload = payloadOf(step, current, data);
        const body = JSON.stringify([step.key, payload]);
        if (pending.current?.body !== body) pending.current = { body, requestId: newRequestId() };
        ({ resident: saved } = await residentsApi.update(
          resident.id,
          pending.current.requestId,
          resident.version,
          payload,
        ));
        pending.current = null;
      }
      setResident(saved);
      advance(saved.data);
    } catch (problem) {
      failed(problem, resident);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (step?.kind === 'photo') {
      if (!busy && photo.status !== 'sending') advance(data);
      return;
    }
    void save(answer);
  }

  /** FR-011: a escolha avança sozinha, exceto a que abre um campo ("Quais?", "Qual?"). */
  function choose(option: string) {
    if (!step || busy) return;
    const next = { ...answer, text: option };
    setAnswer(next);
    if (step.more?.option === option) {
      focusMore.current = true;
      return;
    }
    void save(next);
  }

  async function sendPhoto(file: File, requestId: string) {
    if (!resident) return;
    setAlert(null);
    setError(null);
    setPhoto({ status: 'sending', file, requestId });
    try {
      const blob = await shrinkPhoto(file);
      const name = blob === file ? file.name : 'foto-identificacao.jpg';
      await residentsApi.upload(resident.id, 'photo', blob, name, requestId);
      const { resident: fresh } = await residentsApi.get(resident.id);
      setResident(fresh);
      advance(fresh.data);
    } catch {
      setPhoto({ status: 'failed', file, requestId });
      setAlert('Não foi possível enviar a foto. Tente de novo ou pule esta pergunta.');
    }
  }

  function pickPhoto(file: File | undefined) {
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      setError(problem);
      return;
    }
    // Onde o navegador sabe recortar, a foto passa antes pelo quadrado-guia de enquadramento.
    if (canFramePhoto()) setFraming(file);
    else void sendPhoto(file, newRequestId());
  }

  if (loadError) {
    return (
      <div className="rs-wz">
        <div className="form-alert" role="alert">
          Não foi possível abrir o cadastro. Confira a conexão e tente de novo.
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            setLoadError(false);
            load();
          }}
        >
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!hidden || !step) {
    return (
      <div className="rs-wz">
        <p role="status">Carregando…</p>
      </div>
    );
  }

  const top = (
    <div className="rs-wz-top">
      {!finished && index > 0 ? (
        <button
          type="button"
          className="rs-wz-back"
          aria-label="Voltar à pergunta anterior"
          onClick={back}
        >
          <span aria-hidden="true">‹</span>
        </button>
      ) : (
        <span className="rs-wz-back" aria-hidden="true" />
      )}
      <h1 className="rs-wz-title">Novo residente</h1>
      {resident && <span className="rs-wz-saved">✓ Salvo</span>}
      {!finished && (
        <AppLink to="/app/residentes" go={go} className="rs-wz-exit">
          {resident ? 'Sair' : 'Cancelar'}
        </AppLink>
      )}
    </div>
  );

  if (finished && resident) {
    const name = displayName(resident.data) || 'residente';
    return (
      <div className="rs-wz">
        {top}
        <div className="rs-wz-body">
          <div className="rs-wz-done">
            <div className="rs-wz-check" aria-hidden="true">
              ✓
            </div>
            <h2 className="rs-wz-q" tabIndex={-1} data-wz-focus="">
              Cadastro de {name} salvo
            </h2>
          </div>
          {resident.completion && <CompletionSummary completion={resident.completion} />}
          <ul className="rs-wz-sections">
            {SECTIONS.map(([key, title]) => {
              const progress = sectionProgress(key, resident);
              return (
                <li key={key}>
                  <AppLink to={`/app/residentes/${resident.id}/editar?secao=${key}`} go={go}>
                    <span className={`rs-wz-dot is-${progress.state}`} aria-hidden="true" />
                    <span className="rs-wz-sec-name">
                      {title}
                      <small>{progress.text}</small>
                    </span>
                    <span className="rs-wz-chev" aria-hidden="true">
                      ›
                    </span>
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="rs-wz-foot">
          <AppLink to={`/app/residentes/${resident.id}`} go={go} className="button button-primary rs-wz-main">
            Abrir perfil de {name}
          </AppLink>
          <button type="button" className="rs-wz-again" onClick={again}>
            Cadastrar outro residente
          </button>
        </div>
      </div>
    );
  }

  const position = steps.indexOf(step);
  const prospective = resident ? { ...data, ...payloadOf(step, answer, data) } : data;
  const last = nextIndex(steps, index, prospective) >= steps.length;
  const photoSending = photo.status === 'sending';
  const label =
    step.kind === 'photo'
      ? resident?.photo
        ? last
          ? 'Concluir'
          : 'Continuar'
        : 'Pular esta pergunta'
      : mainLabel(step, answer, data, last);
  const skip = label === 'Pular esta pergunta';
  const question = fillQuestion(step.question, resident ? data : { name: answer.text });
  const errorId = error ? 'wz-error' : undefined;
  const helpId = step.help ? 'wz-help' : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;

  let body: ReactNode;
  if (step.kind === 'photo') {
    body = (
      <>
        <h2 className="rs-wz-q">{question}</h2>
        {step.help && (
          <p className="rs-wz-help" id={helpId}>
            {step.help}
          </p>
        )}
        <label className={`rs-wz-photo${resident?.photo ? ' is-done' : ''}`}>
          <input
            type="file"
            className="visually-hidden"
            accept={IMAGE_TYPES.join(',')}
            disabled={photoSending}
            data-wz-focus=""
            aria-describedby={describedBy}
            onChange={(event) => {
              pickPhoto(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <span className="rs-wz-photo-circle" aria-hidden="true">
            {resident?.photo ? (
              <img src={resident.photo} alt="" />
            ) : (
              <LineIcon d={ICON.camera} size={30} />
            )}
          </span>
          <span>
            {photoSending
              ? 'Enviando a foto…'
              : resident?.photo
                ? 'Foto adicionada · toque para trocar'
                : 'Tirar foto ou escolher da galeria'}
          </span>
        </label>
        {photo.status === 'failed' && (
          <button
            type="button"
            className="button button-outline rs-wz-retry"
            onClick={() => void sendPhoto(photo.file, photo.requestId)}
          >
            Tentar enviar de novo
          </button>
        )}
      </>
    );
  } else if (step.kind === 'choice') {
    const options = step.options ?? [];
    body = (
      <fieldset className="rs-wz-choices" aria-describedby={describedBy}>
        <legend>
          <h2 className="rs-wz-q">{question}</h2>
        </legend>
        {step.help && (
          <p className="rs-wz-help" id={helpId}>
            {step.help}
          </p>
        )}
        <div className="rs-wz-options">
          {options.map((option) => (
            <label key={option} className="rs-wz-option">
              <input
                type="radio"
                name={`wz-${step.key}`}
                value={option}
                checked={answer.text === option}
                data-wz-focus={answer.text === option ? '' : undefined}
                onChange={() => choose(option)}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
        {step.more && answer.text === step.more.option && (
          <div className="field rs-wz-more">
            <label htmlFor="wz-more">{step.more.label}</label>
            <input
              id="wz-more"
              value={answer.extra}
              maxLength={step.key === 'allergyStatus' ? 4000 : 120}
              autoComplete="off"
              onChange={(event) => setAnswer({ ...answer, extra: event.target.value })}
            />
          </div>
        )}
      </fieldset>
    );
  } else if (step.kind === 'address') {
    const address = answer.address;
    const setAddress = (next: Address) => setAnswer({ ...answer, address: next });
    const fromCep = lockedAddress.length > 0;
    // CEP não encontrado ou serviço fora: os campos aparecem já com o aviso (e continuam depois).
    const showManual =
      !fromCep &&
      (manual ||
        cepStatus === 'not-found' ||
        cepStatus === 'unavailable' ||
        ['street', 'neighborhood', 'city', 'state'].some((key) => address[key]?.trim()));
    body = (
      <>
        <h2 className="rs-wz-q">
          <label htmlFor="address-postalCode">{question}</label>
        </h2>
        {step.help && (
          <p className="rs-wz-help" id={helpId}>
            {step.help}
          </p>
        )}
        <input
          id="address-postalCode"
          className="rs-wz-input"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="00000-000"
          maxLength={16}
          value={address.postalCode ?? ''}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          data-wz-focus=""
          onChange={(event) => {
            const next = { ...address, postalCode: maskPostalCode(event.target.value) };
            setAddress(next);
            cep.typed({ key: 'resident', target: 'resident' }, next);
          }}
        />
        <CepNotice status={cepStatus} />
        {fromCep && (
          <div className="rs-wz-addr">
            <strong>{address.street || 'Logradouro não informado pelo CEP'}</strong>
            <span>
              {[address.neighborhood, [address.city, address.state].filter(Boolean).join('/')]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <button
              type="button"
              className="rs-wz-link"
              onClick={() => {
                setManual(true);
                cep.unlock('resident');
              }}
            >
              Corrigir endereço
            </button>
          </div>
        )}
        {(fromCep || showManual) && (
          <div className="rs-wz-addr-fields">
            {MANUAL_FIELDS.filter(([key]) => showManual || key === 'number' || key === 'complement').map(
              ([key, text]) => (
                <Field
                  key={key}
                  id={`address-${key}`}
                  label={text}
                  value={address[key] ?? ''}
                  full={key === 'street'}
                  inputMode={key === 'number' ? 'numeric' : undefined}
                  options={key === 'state' ? UFS : undefined}
                  onChange={(value) => setAddress({ ...address, [key]: value })}
                />
              ),
            )}
          </div>
        )}
      </>
    );
  } else {
    const isDate = step.kind === 'date';
    const limits = isDate ? dateLimits()[step.key as 'birthDate' | 'admissionDate'] : undefined;
    body = (
      <>
        <h2 className="rs-wz-q">
          <label htmlFor="wz-answer">{question}</label>
        </h2>
        {step.help && (
          <p className="rs-wz-help" id={helpId}>
            {step.help}
          </p>
        )}
        <input
          id="wz-answer"
          className="rs-wz-input"
          type={isDate ? 'date' : step.key === 'contactPhone' ? 'tel' : 'text'}
          inputMode={step.inputMode}
          min={limits?.min}
          max={limits?.max}
          maxLength={isDate ? undefined : step.key === 'name' || step.key === 'contactName' ? 160 : 120}
          autoComplete="off"
          autoCapitalize={step.key === 'name' || step.key === 'contactName' ? 'words' : undefined}
          placeholder={
            step.key === 'cpf' ? '000.000.000-00' : step.key === 'contactPhone' ? '(00) 00000-0000' : undefined
          }
          value={answer.text}
          aria-required={step.key === 'name' || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          data-wz-focus=""
          onChange={(event) => {
            const value = event.target.value;
            const masked =
              step.key === 'cpf' ? maskCpf(value) : step.key === 'contactPhone' ? maskPhone(value) : value;
            setAnswer({ ...answer, text: masked });
          }}
        />
      </>
    );
  }

  return (
    <form className="rs-wz" onSubmit={submit} noValidate>
      {top}
      <div className="rs-wz-progress" aria-hidden="true">
        <i style={{ width: `${(position / steps.length) * 100}%` }} />
      </div>
      <div className="rs-wz-body">
        <p className="rs-wz-step">
          Pergunta {position + 1} de {steps.length}
        </p>
        {body}
        {error && (
          <p className="field-error rs-wz-error" id="wz-error">
            {error}
          </p>
        )}
        {owner && (
          <p className="rs-wz-owner">
            O CPF é de{' '}
            <AppLink to={`/app/residentes/${owner.id}`} go={go}>
              {owner.name}
            </AppLink>
            {owner.archived ? ' (arquivado)' : ''}.
          </p>
        )}
        {alert && (
          <div className="form-alert" role="alert">
            {alert}
          </div>
        )}
      </div>
      <div className="rs-wz-foot">
        <button
          type="submit"
          className={`button rs-wz-main ${skip ? 'button-outline' : 'button-primary'}`}
          disabled={busy || photoSending || (step.key === 'name' && !answer.text.trim())}
        >
          {label}
        </button>
      </div>
      {framing && (
        <PhotoFrameDialog
          file={framing}
          onCancel={() => setFraming(null)}
          onConfirm={(framed) => {
            setFraming(null);
            void sendPhoto(framed, newRequestId());
          }}
        />
      )}
    </form>
  );
}
