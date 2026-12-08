// Perfil do residente (006), fiel ao wireframe #resident com D1 (só o QR no acesso rápido),
// D3, D4 (cuidador sem editar), D6 (arquivar/reativar), D7 (histórico), D8, D10, D11 e D12.

import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { DocumentCards, HiddenFiles, PhotoList, RemoveDialog } from './attachments';
import { ResidentsApiError, newRequestId, residentsApi } from './api';
import { ADDRESS_FIELDS, HIDDEN_MASK, ITEMS, itemOf } from './catalog';
import { editPath } from './CompletionSummary';
import {
  ageFrom,
  feeToScreen,
  formatCpf,
  formatPhone,
  formatDate,
  formatDateTime,
  formatPostalCode,
  initials,
} from './format';
import type { Address, FileView, HistoryEvent, ResidentView } from './types';

const NOT_INFORMED = 'Não informado';

export function ResidentHeader({
  resident,
  go,
}: {
  resident: Pick<ResidentView, 'name' | 'photo' | 'archived' | 'data'>;
  go: (path: string) => void;
}) {
  const room = resident.data.room;
  return (
    <header className="rs-resident-head">
      <div className="rs-who">
        <div className="rs-avatar rs-avatar-lg">
          {resident.photo ? (
            <img src={resident.photo} alt={`Foto de ${resident.name}`} />
          ) : (
            <span aria-hidden="true">{initials(resident.name)}</span>
          )}
        </div>
        <div>
          <p className="rs-resident-name">{resident.name}</p>
          <span className="hint">
            {resident.archived ? 'Arquivado' : room ? `Acomodação ${String(room)}` : ''}
          </span>
        </div>
      </div>
      <AppLink to="/app/residentes" go={go} className="button button-outline">
        Trocar residente
      </AppLink>
    </header>
  );
}

function addressText(address: Address | undefined): string {
  if (!address) return '';
  const street = [address.street, address.number].filter(Boolean).join(', ');
  const place = [address.neighborhood, [address.city, address.state].filter(Boolean).join('/')]
    .filter(Boolean)
    .join(' · ');
  return [street, address.complement, place, address.postalCode && `CEP ${formatPostalCode(address.postalCode)}`, address.country]
    .filter(Boolean)
    .join(' · ');
}

function display(key: string, value: unknown): string {
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return NOT_INFORMED;
  if (key === 'cpf') return formatCpf(value);
  if (key === 'monthlyFee') return `R$ ${feeToScreen(value)}`;
  if (key.endsWith('Date') || key === 'monthlyFeeStart') return formatDate(value) || String(value);
  if (key === 'address' || key === 'contactAddress') return addressText(value as Address) || NOT_INFORMED;
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Masked() {
  return (
    <>
      <span aria-hidden="true" className="rs-mask">
        {HIDDEN_MASK}
      </span>
      <span className="rs-lock">Oculto para o seu perfil</span>
    </>
  );
}

export function ResidentProfilePage({
  residentId,
  go,
}: {
  residentId: string;
  go: (path: string) => void;
}) {
  const [resident, setResident] = useState<ResidentView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<FileView | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ events: HistoryEvent[]; next: number | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const { resident: view } = await residentsApi.get(residentId);
      setResident(view);
      setError(null);
    } catch (failure) {
      setError(
        failure instanceof ResidentsApiError && failure.code === 'not-found'
          ? 'not-found'
          : 'Não foi possível abrir o residente.',
      );
    }
  }, [residentId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error === 'not-found') {
    return (
      <>
        <h1 tabIndex={-1}>Residente não encontrado</h1>
        <p>O código lido ou o endereço não corresponde a um residente disponível.</p>
        <AppLink to="/app/residentes" go={go} className="button button-primary">
          Buscar na lista de residentes
        </AppLink>
      </>
    );
  }
  if (error) {
    return (
      <p className="form-alert" role="alert">
        {error}
      </p>
    );
  }
  if (!resident) return <p role="status">Carregando o residente…</p>;

  const hidden = new Set(resident.hidden);
  const data = resident.data;
  const { canEdit } = resident.permissions;
  const field = (key: string, label = ITEMS[itemOf(key)]?.[1] ?? key, extra?: ReactNode) => (
    <Item key={key} label={label}>
      {hidden.has(itemOf(key)) ? (
        <Masked />
      ) : (
        <>
          {display(key, data[key])}
          {extra}
        </>
      )}
    </Item>
  );
  const age = ageFrom(data.birthDate);
  const contacts = data.contacts ?? [];
  const inventory = data.inventory ?? [];

  async function toggleArchive() {
    if (!resident || busy) return;
    setBusy(true);
    try {
      const { resident: view } = await residentsApi.setArchived(
        resident.id,
        newRequestId(),
        resident.version,
        !resident.archived,
      );
      setResident(view);
      setNotice(view.archived ? 'Residente arquivado.' : 'Residente reativado.');
    } catch (failure) {
      setNotice(
        failure instanceof ResidentsApiError && failure.code === 'resident-changed'
          ? 'O cadastro foi alterado por outra pessoa. A tela foi atualizada; tente de novo.'
          : 'Não foi possível concluir. Tente de novo.',
      );
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    try {
      await residentsApi.removeFile(removing.url, newRequestId());
      setNotice(`${removing.name} foi removido.`);
      setRemoving(null);
      await load();
      setHistory(null);
    } catch {
      setNotice('Não foi possível remover o arquivo. Tente de novo.');
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  }

  async function loadHistory(before?: number | null) {
    try {
      const page = await residentsApi.history(resident?.id ?? residentId, before);
      setHistory((current) => ({
        events: before && current ? [...current.events, ...page.events] : page.events,
        next: page.next,
      }));
    } catch {
      setNotice('Não foi possível carregar o histórico.');
    }
  }

  const fileSection = (category: 'admissionPhotos' | 'documents' | 'admissionContracts', title: string, empty: string) => {
    const files = resident.files[category];
    return (
      <section className="rs-files-section" aria-labelledby={`rs-files-${category}`}>
        <h3 id={`rs-files-${category}`}>{title}</h3>
        {hidden.has(category) ? (
          <HiddenFiles />
        ) : !files?.length ? (
          <p className="rs-empty">{empty}</p>
        ) : category === 'admissionPhotos' ? (
          <PhotoList files={files} onRemove={canEdit ? setRemoving : undefined} />
        ) : (
          <DocumentCards files={files} onRemove={canEdit ? setRemoving : undefined} />
        )}
      </section>
    );
  };

  return (
    <div className="rs-page">
      {resident.archived && (
        <p className="rs-archived-bar" role="status">
          Este residente está arquivado.
        </p>
      )}
      <ResidentHeader resident={resident} go={go} />
      <header className="rs-heading">
        <div>
          <h1 tabIndex={-1}>Perfil do residente</h1>
          <p className="access-lead">Acesso aos registros e às consultas individuais.</p>
        </div>
        {canEdit && (
          <div className="rs-heading-actions">
            <button type="button" className="button button-outline" onClick={() => void toggleArchive()} disabled={busy}>
              {resident.archived ? 'Reativar residente' : 'Arquivar residente'}
            </button>
            <AppLink to={editPath(resident)} go={go} className="button button-outline">
              Editar cadastro
            </AppLink>
          </div>
        )}
      </header>
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}

      <section aria-labelledby="rs-quick">
        <h2 id="rs-quick">Acesso rápido</h2>
        <p className="hint">Ver, imprimir e baixar o QR.</p>
        <div className="rs-quick">
          <AppLink to={`/app/residentes/${resident.id}/qr`} go={go} className="rs-quick-card">
            <span className="rs-quick-icon" aria-hidden="true">
              ▦
            </span>
            <span>
              <strong>QR do residente</strong>
              <span className="hint">Ver, imprimir e baixar o QR</span>
            </span>
          </AppLink>
        </div>
      </section>

      <section className="rs-register" aria-labelledby="rs-register-title">
        <header className="rs-heading">
          <h2 id="rs-register-title">Cadastro do residente</h2>
          {canEdit && (
            <AppLink to={`/app/residentes/${resident.id}/editar`} go={go} className="button button-outline">
              Editar cadastro
            </AppLink>
          )}
        </header>

        <details className="rs-sec" open>
          <summary>Dados pessoais e endereço</summary>
          <dl className="rs-kv">
            <Item label="Nome completo">{resident.name}</Item>
            {field('preferredName')}
            {field('birthDate', undefined, age != null ? <span className="hint"> ({age} anos)</span> : null)}
            {field('cpf')}
            {field('rg')}
            {field('sex')}
            {field('maritalStatus')}
            {field('nationality')}
            {field('birthplace')}
            {field('profession')}
            {field('address', 'Endereço')}
          </dl>
        </details>

        <details className="rs-sec">
          <summary>Saúde e dependência</summary>
          <dl className="rs-kv">
            {field('dependency')}
            {field('healthStatus')}
            <Item label="Alergias">
              {hidden.has('allergies') ? (
                <Masked />
              ) : data.allergyStatus ? (
                `${String(data.allergyStatus)}${data.allergies ? `: ${String(data.allergies)}` : ''}`
              ) : (
                NOT_INFORMED
              )}
            </Item>
            {field('medicalNotes')}
            {field('diagnosis')}
            {field('previousTreatments')}
            <Item label="Antecedentes clínicos">
              {hidden.has('clinicalHistory') ? (
                <Masked />
              ) : (
                [display('clinicalHistory', data.clinicalHistory), data.clinicalHistoryNotes]
                  .filter((text) => text && text !== NOT_INFORMED)
                  .join(' · ') || NOT_INFORMED
              )}
            </Item>
            {field('surgeries')}
            {field('prostheses')}
            {field('substanceUse')}
            {field('sleep')}
            {field('eatingHabits')}
            {field('swallowingDifficulty')}
            {field('physicalActivity')}
            {field('religiousPractices')}
          </dl>
        </details>

        <details className="rs-sec">
          <summary>Responsáveis ({contacts.length})</summary>
          {contacts.length === 0 && <p className="rs-empty">Nenhum responsável informado.</p>}
          {contacts.map((contact, index) => (
            <dl className="rs-kv rs-kv-block" key={contact.id ?? index}>
              <Item label="Nome do responsável">
                {hidden.has('contactName') ? <Masked /> : (contact.name ?? NOT_INFORMED)}
                {contact.primary && <span className="badge">Contato prioritário</span>}
              </Item>
              <Item label="Parentesco / vínculo">
                {hidden.has('contactRelationship') ? <Masked /> : (contact.relationship ?? NOT_INFORMED)}
              </Item>
              <Item label="CPF">{hidden.has('cpf') ? <Masked /> : display('cpf', contact.cpf)}</Item>
              <Item label="Telefone">
                {hidden.has('contactPhone') ? <Masked /> : contact.phone ? formatPhone(contact.phone) : NOT_INFORMED}
              </Item>
              <Item label="E-mail">
                {hidden.has('contactEmail') ? <Masked /> : (contact.email ?? NOT_INFORMED)}
              </Item>
              <Item label="Endereço">
                {hidden.has('contactAddress') ? <Masked /> : addressText(contact.address) || NOT_INFORMED}
              </Item>
            </dl>
          ))}
        </details>

        <details className="rs-sec">
          <summary>Admissão e contrato</summary>
          <dl className="rs-kv">
            {field('admissionDate')}
            {field('room')}
            {field('monthlyFee')}
            {field('monthlyFeeStart')}
            {field('paymentDay')}
            <Item label="Procedência">
              {hidden.has('origin') ? (
                <Masked />
              ) : data.origin ? (
                `${String(data.origin)}${data.originDetails ? `: ${String(data.originDetails)}` : ''}`
              ) : (
                NOT_INFORMED
              )}
            </Item>
            {field('arrival')}
            <Item label="Responsável pelas informações">
              {hidden.has('informant') ? (
                <Masked />
              ) : data.informant ? (
                `${String(data.informant)}${data.informantName ? `: ${String(data.informantName)}` : ''}`
              ) : (
                NOT_INFORMED
              )}
            </Item>
            {field('admissionReason')}
          </dl>
        </details>

        <details className="rs-sec">
          <summary>Inventário de pertences ({hidden.has('inventory') ? '—' : inventory.length})</summary>
          {hidden.has('inventory') ? (
            <Masked />
          ) : inventory.length === 0 ? (
            <p className="rs-empty">Nenhum pertence registrado.</p>
          ) : (
            <ul className="rs-inventory">
              {inventory.map((item, index) => (
                <li key={item.id ?? index}>
                  <strong>{item.description}</strong> · {item.quantity}
                  {item.condition ? ` · ${item.condition}` : ''}
                  {item.notes ? <span className="hint"> · {item.notes}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </details>

        {fileSection('admissionPhotos', 'Fotos da entrada', 'Nenhuma foto da entrada adicionada.')}
        {fileSection('documents', 'Documentos digitalizados', 'Nenhum documento adicionado.')}
        {fileSection('admissionContracts', 'Contratos de admissão', 'Nenhum contrato anexado.')}

        {resident.permissions.canViewHistory && (
          <details
            className="rs-sec"
            onToggle={(event) => {
              if ((event.target as HTMLDetailsElement).open && !history) void loadHistory();
            }}
          >
            <summary>Histórico de alterações</summary>
            {!history && <p role="status">Carregando o histórico…</p>}
            {history && history.events.length === 0 && <p className="rs-empty">Nenhuma alteração registrada.</p>}
            {history && (
              <ul className="rs-history">
                {history.events.map((event) => (
                  <li key={event.id}>
                    <span className="hint">{formatDateTime(event.at)}</span> · <strong>{event.actor.name}</strong> ·{' '}
                    {describe(event)}
                  </li>
                ))}
              </ul>
            )}
            {history?.next && (
              <button type="button" className="button button-outline" onClick={() => void loadHistory(history.next)}>
                Carregar mais
              </button>
            )}
          </details>
        )}
      </section>

      <RemoveDialog
        name={removing?.name ?? null}
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
      />
    </div>
  );
}

const CATEGORY_LABEL: Record<string, string> = {
  photo: 'Foto de identificação',
  admissionPhotos: 'Fotos da entrada',
  documents: 'Documentos digitalizados',
  admissionContracts: 'Contratos de admissão',
};

function valueText(key: string, value: unknown): string {
  if (value == null || value === '') return '(vazio)';
  if (key === 'contacts' && Array.isArray(value)) {
    return value.map((c) => (c as { name?: string }).name ?? HIDDEN_MASK).join(', ') || '(vazio)';
  }
  if (key === 'inventory' && Array.isArray(value)) {
    return value.map((i) => (i as { description?: string }).description).join(', ');
  }
  if (key === 'address') return addressText(value as Address) || '(vazio)';
  return display(key, value);
}

function describe(event: HistoryEvent): ReactNode {
  if (event.type === 'resident_created') return 'Cadastrou o residente';
  if (event.type === 'resident_archived') return 'Arquivou o residente';
  if (event.type === 'resident_reactivated') return 'Reativou o residente';
  const parts = Object.entries(event.changes).map(([key, change]) => {
    if (event.type === 'file_added' || event.type === 'file_removed') {
      const label = CATEGORY_LABEL[key] ?? key;
      if (change === 'hidden') return `${event.type === 'file_added' ? 'Anexou' : 'Removeu'} em ${label}: ${HIDDEN_MASK}`;
      const target = (event.type === 'file_added' ? change.after : change.before) as { name?: string } | null;
      return `${event.type === 'file_added' ? 'Anexou' : 'Removeu'} em ${label}: ${target?.name ?? ''}`;
    }
    const label =
      key === 'contacts'
        ? 'Responsáveis'
        : key === 'allergyStatus'
          ? 'Alergias'
          : (ITEMS[itemOf(key)]?.[1] ?? ADDRESS_FIELDS.find(([k]) => k === key)?.[1] ?? key);
    if (change === 'hidden') return `${label}: ${HIDDEN_MASK}`;
    return `${label}: ${valueText(key, change.before)} → ${valueText(key, change.after)}`;
  });
  return `Alterou ${parts.join('; ')}`;
}
