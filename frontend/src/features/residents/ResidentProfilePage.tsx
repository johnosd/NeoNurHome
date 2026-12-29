// Perfil do residente (006), fiel ao wireframe #resident com D3, D4 (cuidador sem editar), D6
// (arquivar/reativar), D7 (histórico), D8, D10, D11 e D12. 008 (US4/US5): começa pelo cartão com
// foto, nome e QR, topo com "‹ Residentes", "Editar" e menu ⋯, bloco do percentual (D5) e seções
// recolhíveis com "Editar" cada (protótipos 3 e 4 aprovados).

import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { DEFAULT_PAGE_SIZE, Pager, PageSizeSelect } from '../access/Pager';
import { assignmentsApi } from '../care/assignments/api';
import { assignmentNewPath, ResidentCareSection } from '../care/assignments/ResidentCareSection';
import { CARE_ICON } from '../care/icons';
import { medicationApi } from '../medication/api';
import { MedicationTab } from '../medication/MedicationTab';
import { APP_ICON, AppIcon } from '../access/icons';
import { ReportPanel } from '../reports/ReportPanel';
import { ResidentSuppliesTab } from '../supplies/ResidentSuppliesTab';
import { UseDialog } from '../supplies/UseDialog';
import '../../styles/supplies.css';
import { DocumentCards, HiddenFiles, PhotoList, RemoveDialog } from './attachments';
import { ResidentsApiError, newRequestId, residentsApi } from './api';
import { AssessmentSection, useAssessments } from './assessment/AssessmentSection';
import { HIDDEN_MASK, ITEMS, itemOf, type SectionKey } from './catalog';
import { CompletionSummary, editPath } from './CompletionSummary';
import { useMobile } from './mobile';
import {
  ageFrom,
  formatPhone,
  formatDate,
  formatDateTime,
  initials,
} from './format';
import type { FileView, HistoryEvent, ResidentView } from './types';
import {
  addressText,
  CATEGORY_LABEL,
  display,
  fieldLabel,
  NOT_INFORMED,
  valueText,
} from './values';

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
  careOn = false,
  medicationOn = false,
  suppliesOn = false,
  reportsOn = false,
}: {
  residentId: string;
  go: (path: string) => void;
  /** 011: com o módulo de cuidados ligado, o perfil ganha as abas Cadastro | Cuidados. */
  careOn?: boolean;
  /** 017: com a medicação ligada, uma terceira aba "Medicamentos" (`?aba=medicamentos`). */
  medicationOn?: boolean;
  /** 018: com os materiais ligados, a ação rápida "Registrar material" e a aba "Materiais". */
  suppliesOn?: boolean;
  /** 019: aba "Relatório" (?aba=relatorio); o chamador só liga para gestor e enfermeiro. */
  reportsOn?: boolean;
}) {
  const tabs: ProfileTab[] = [
    'cadastro',
    ...(careOn ? (['cuidados'] as const) : []),
    ...(careOn && medicationOn ? (['medicamentos'] as const) : []),
    ...(suppliesOn ? (['materiais'] as const) : []),
    ...(reportsOn ? (['relatorio'] as const) : []),
  ];
  // Sem nenhum módulo além do cadastro, o perfil é o da 008, sem abas.
  const tabbed = tabs.length > 1;
  // 011 (abas aprovadas): abre em Cadastro; `?aba=cuidados` (volta do editor) abre em Cuidados.
  const [tab, setTab] = useState<ProfileTab>(() => {
    const asked = new URLSearchParams(window.location.search).get('aba');
    if (asked === 'cuidados' && careOn) return 'cuidados';
    if (asked === 'medicamentos' && careOn && medicationOn) return 'medicamentos';
    if (asked === 'materiais' && suppliesOn) return 'materiais';
    if (asked === 'relatorio' && reportsOn) return 'relatorio';
    return 'cadastro';
  });
  const [careCount, setCareCount] = useState<number | null>(null);
  const [medCount, setMedCount] = useState<number | null>(null);
  // Atalhos do cartão (PC): só quem pode editar vê os de criar; descobre-se ao contar as abas.
  const [careCanEdit, setCareCanEdit] = useState(false);
  const [medCanEdit, setMedCanEdit] = useState(false);
  const [historyWanted, setHistoryWanted] = useState(false);
  // 018: a janela "Registrar material" e o pedido de releitura da aba depois de gravar.
  const [recording, setRecording] = useState(false);
  const [suppliesRefresh, setSuppliesRefresh] = useState(0);
  const recordOpener = useRef<HTMLElement | null>(null);
  // Celular: uma bolinha "+" por tela (pedido de 2026-12-22, protótipo `botao-flutuante`). As abas
  // Cuidados e Medicamentos dizem se têm a própria bolinha; enquanto não dizem, nenhuma aparece.
  const mobile = useMobile();
  const [ownFab, setOwnFab] = useState<{ cuidados: boolean | null; medicamentos: boolean | null }>({
    cuidados: null,
    medicamentos: null,
  });
  const careOwnFab = useCallback((has: boolean) => setOwnFab((old) => ({ ...old, cuidados: has })), []);
  const medOwnFab = useCallback((has: boolean) => setOwnFab((old) => ({ ...old, medicamentos: has })), []);
  const tabRefs = useRef<Record<ProfileTab, HTMLButtonElement | null>>({
    cadastro: null,
    cuidados: null,
    medicamentos: null,
    materiais: null,
    relatorio: null,
  });
  const [resident, setResident] = useState<ResidentView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<FileView | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ events: HistoryEvent[]; next: number | null } | null>(null);
  // Histórico paginado: só a página mostrada é lida. `cursors[i]` é o `before` da página i.
  const [historySize, setHistorySize] = useState(DEFAULT_PAGE_SIZE);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyBusy, setHistoryBusy] = useState(false);
  const cursors = useRef<(number | null)[]>([null]);
  const [openSections, setOpenSections] = useState<Set<SectionKey>>(() => new Set(['personal']));
  const historyBox = useRef<HTMLDetailsElement>(null);
  const historyAsked = useRef(false);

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

  useEffect(() => {
    // Contador da aba Cuidados mesmo com a aba Cadastro aberta; a lista da aba atualiza depois.
    if (!careOn) return;
    let alive = true;
    assignmentsApi
      .list(residentId)
      .then((data) => {
        if (!alive) return;
        setCareCount(data.assignments.filter((item) => item.status !== 'ended').length);
        setCareCanEdit(data.permissions.canEdit);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [careOn, residentId]);

  useEffect(() => {
    // 017: contador da aba Medicamentos (os que não estão encerrados nem substituídos).
    if (!medicationOn) return;
    let alive = true;
    medicationApi
      .tab(residentId)
      .then((data) => {
        if (!alive) return;
        setMedCount(data.medications.filter((item) => item.group !== 'ended').length);
        setMedCanEdit(data.permissions.canEdit);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [medicationOn, residentId]);

  useEffect(() => {
    // "Histórico de alterações" pedido na aba Cuidados: abre depois que a aba Cadastro aparece.
    if (!historyWanted || tab !== 'cadastro') return;
    const box = historyBox.current;
    if (!box) return;
    setHistoryWanted(false);
    box.open = true; // o onToggle da caixa carrega a primeira página
    box.scrollIntoView?.({ block: 'start' });
    box.querySelector('summary')?.focus();
  }, [historyWanted, tab]);

  function openRecording(opener: HTMLElement) {
    recordOpener.current = opener;
    setRecording(true);
  }

  function selectTab(next: ProfileTab, focus = false) {
    setTab(next);
    const { pathname } = window.location;
    window.history.replaceState(null, '', next === 'cadastro' ? pathname : `${pathname}?aba=${next}`);
    if (focus) tabRefs.current[next]?.focus();
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    selectTab(tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length], true);
  }

  // 020: a seção some quando o item está oculto para o perfil ou o recurso está desligado.
  const assessments = useAssessments(
    residentId,
    resident !== null && !resident.hidden.includes('nursingAssessment'),
  );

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
    if (
      !resident.archived &&
      !window.confirm(
        `Arquivar ${resident.name}? O residente sai da lista de ativos; o cadastro continua em Arquivados e pode ser reativado.`,
      )
    ) {
      return;
    }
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
      resetHistory();
      if (historyBox.current?.open) firstHistory();
    } catch {
      setNotice('Não foi possível remover o arquivo. Tente de novo.');
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  }

  /** Lê a página `page` do histórico (0 é a mais recente) com `size` eventos. */
  async function loadHistory(page: number, size = historySize) {
    setHistoryBusy(true);
    try {
      const result = await residentsApi.history(resident?.id ?? residentId, cursors.current[page], size);
      if (result.next) cursors.current[page + 1] = result.next;
      setHistory({ events: result.events, next: result.next });
      setHistoryPage(page);
    } catch {
      setNotice('Não foi possível carregar o histórico.');
    } finally {
      setHistoryBusy(false);
    }
  }

  /** Volta o histórico à primeira página (a lista mudou: anexo removido, outro tamanho de página). */
  function resetHistory() {
    cursors.current = [null];
    setHistory(null);
    setHistoryPage(0);
    historyAsked.current = false;
  }

  /** Primeira página do histórico, uma vez só (abrir pelo menu também dispara o `toggle`). */
  function firstHistory() {
    if (historyAsked.current) return;
    historyAsked.current = true;
    void loadHistory(0);
  }

  /** "Histórico de alterações" do menu ⋯: abre o bloco no fim da tela e leva até ele. */
  function openHistory() {
    if (tabbed && tab !== 'cadastro') {
      // O histórico do cadastro fica na aba Cadastro: troca de aba e abre depois de mostrar.
      selectTab('cadastro');
      setHistoryWanted(true);
      return;
    }
    const box = historyBox.current;
    if (!box) return;
    box.open = true;
    firstHistory();
    box.scrollIntoView?.({ block: 'start' });
    box.querySelector('summary')?.focus();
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

  const visible = (item: string) => !hidden.has(item);
  const preferred = visible('preferredName') ? String(data.preferredName ?? '').trim() : '';
  const facts = [
    visible('birthDate') && age != null ? `${age} anos` : '',
    visible('room') && data.room ? `Acomodação ${String(data.room)}` : '',
    visible('dependency') && data.dependency && data.dependency !== NOT_INFORMED ? String(data.dependency) : '',
  ].filter(Boolean);
  const editSection = (key: SectionKey) => `/app/residentes/${resident.id}/editar?secao=${key}`;
  const section = (key: SectionKey, title: string, body: ReactNode) => (
    <ProfileSection
      key={key}
      id={key}
      title={title}
      open={openSections.has(key)}
      onToggle={() =>
        setOpenSections((current) => {
          const next = new Set(current);
          if (next.has(key)) next.delete(key);
          else next.add(key);
          return next;
        })
      }
      edit={
        canEdit ? (
          <AppLink to={editSection(key)} go={go} className="rs-psec-edit">
            Editar <span className="visually-hidden">{title}</span>
          </AppLink>
        ) : null
      }
    >
      {body}
    </ProfileSection>
  );

  // Atalhos do cartão (só no PC; no celular ficam a bolinha "+" e o menu ⋯). Só entram as ações que
  // este perfil pode fazer agora e dos módulos ligados.
  const shortcut = (key: string, label: string, d: string, to: string) => (
    <AppLink key={key} to={to} go={go} label={label} className="rs-id-icon">
      <span title={label}>
        <AppIcon d={d} />
      </span>
    </AppLink>
  );
  const shortcuts: ReactNode[] = [];
  if (!mobile) {
    if (canEdit) shortcuts.push(shortcut('edit', 'Editar cadastro', CARE_ICON.edit, editPath(resident)));
    if (!resident.archived && careOn && careCanEdit) {
      shortcuts.push(shortcut('care', 'Associar cuidado', APP_ICON.clipboard, assignmentNewPath(resident.id)));
    }
    if (!resident.archived && careOn && medicationOn && medCanEdit) {
      shortcuts.push(
        shortcut('medication', 'Cadastrar medicamento', APP_ICON.pill, `/app/residentes/${resident.id}/medicamentos/novo`),
      );
    }
    if (!resident.archived && suppliesOn) {
      shortcuts.push(
        <button
          key="supplies"
          type="button"
          className="rs-id-icon"
          aria-label="Registrar material"
          title="Registrar material"
          onClick={(event) => openRecording(event.currentTarget)}
        >
          <span>
            <AppIcon d={APP_ICON.droplet} />
          </span>
        </button>,
      );
    }
  }

  const menuItems: { label: string; danger?: boolean; run: () => void }[] = [];
  if (resident.permissions.canViewHistory) {
    menuItems.push({ label: 'Histórico de alterações', run: openHistory });
  }
  if (resident.permissions.canArchive) {
    menuItems.push({
      label: resident.archived ? 'Reativar residente' : 'Arquivar residente',
      danger: !resident.archived,
      run: () => void toggleArchive(),
    });
  }

  const newAssessment =
    mobile && (!tabbed || tab === 'cadastro') && assessments?.permissions.canCreate === true;

  const completionBlock = resident.completion ? (
    <CompletionSummary
      completion={resident.completion}
      action={
        canEdit && resident.completion.incomplete ? (
          <AppLink to={editPath(resident)} go={go} className="button button-outline rs-fill-action">
            Completar cadastro
          </AppLink>
        ) : undefined
      }
    />
  ) : null;
  const cadastroBlock = (
    <div className="rs-cadastro">
      <div className="rs-psections">
        {section(
          'personal',
          'Dados pessoais e endereço',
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
          </dl>,
        )}

        {section(
          'health',
          'Saúde e dependência',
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
          </dl>,
        )}

        {section(
          'contacts',
          `Responsáveis (${contacts.length})`,
          <>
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
          </>,
        )}

        {section(
          'admission',
          'Admissão e contrato',
          <>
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
            {fileSection('admissionContracts', 'Contratos de admissão', 'Nenhum contrato anexado.')}
          </>,
        )}

        {section(
          'files',
          'Pertences e anexos',
          <>
            <section className="rs-files-section" aria-labelledby="rs-files-inventory">
              <h3 id="rs-files-inventory">
                Inventário de pertences ({hidden.has('inventory') ? '—' : inventory.length})
              </h3>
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
            </section>
            {fileSection('admissionPhotos', 'Fotos da entrada', 'Nenhuma foto da entrada adicionada.')}
            {fileSection('documents', 'Documentos digitalizados', 'Nenhum documento adicionado.')}
          </>,
        )}
      </div>

      {assessments && (
        <AssessmentSection residentId={resident.id} list={assessments} go={go} mobile={mobile} />
      )}

      {resident.permissions.canViewHistory && (
        <details
          ref={historyBox}
          className="rs-sec rs-history-box"
          onToggle={(event) => {
            if ((event.target as HTMLDetailsElement).open) firstHistory();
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
          {history && (history.events.length > 0 || historyPage > 0) && (
            <div className="rs-history-pager">
              <PageSizeSelect
                value={historySize}
                onChange={(size) => {
                  setHistorySize(size);
                  resetHistory();
                  historyAsked.current = true;
                  void loadHistory(0, size);
                }}
              />
              <Pager
                label="Páginas do histórico"
                summary={
                  history.events.length
                    ? `Página ${historyPage + 1} · eventos ${historyPage * historySize + 1} a ${historyPage * historySize + history.events.length}`
                    : `Página ${historyPage + 1}`
                }
                canPrevious={historyPage > 0}
                canNext={history.next !== null}
                busy={historyBusy}
                onPrevious={() => void loadHistory(historyPage - 1)}
                onNext={() => void loadHistory(historyPage + 1)}
              />
            </div>
          )}
        </details>
      )}
    </div>
  );

  return (
    <div className="rs-page rs-profile">
      <div className="rs-pbar">
        <AppLink to="/app/residentes" go={go} className="rs-pback">
          ‹ Residentes
        </AppLink>
        <span className="rs-pbar-space" />
        {canEdit && (!tabbed || tab === 'cadastro') && (
          <AppLink to={editPath(resident)} go={go} className="button button-outline">
            Editar
          </AppLink>
        )}
        {menuItems.length > 0 && <ActionsMenu items={menuItems} busy={busy} />}
      </div>
      {resident.archived && (
        <p className="rs-archived-bar" role="status">
          Este residente está arquivado.
        </p>
      )}
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}

      <div className={`rs-ptop${tabbed ? ' is-solo' : ''}`}>
        <section className={`rs-id${shortcuts.length > 0 ? ' has-quick' : ''}`} aria-label="Identificação">
          <div className="rs-id-photo">
            {resident.photo ? (
              <img src={resident.photo} alt={`Foto de ${resident.name}`} />
            ) : (
              <span aria-hidden="true">{initials(resident.name)}</span>
            )}
          </div>
          <div className="rs-id-name">
            <h1 tabIndex={-1}>{resident.name}</h1>
            {preferred && <p className="rs-id-pref">“{preferred}”</p>}
          </div>
          {shortcuts.length > 0 && (
            <div className="rs-id-quick">
              <small>Atalhos</small>
              <div className="rs-id-quick-row">{shortcuts}</div>
            </div>
          )}
          <AppLink to={`/app/residentes/${resident.id}/qr`} go={go} className="rs-id-qr">
            <img src={residentsApi.qrUrl(resident.id)} alt="" />
            <span>
              Ver QR <span className="visually-hidden">de {resident.name}</span>
            </span>
          </AppLink>
          {(facts.length > 0 || resident.archived || resident.recordNumber) && (
            <ul className="rs-id-facts">
              {resident.recordNumber && (
                <li className="rs-id-fact is-number">Prontuário {resident.recordNumber}</li>
              )}
              {resident.archived && <li className="rs-id-fact">Arquivado</li>}
              {facts.map((fact) => (
                <li key={fact} className="rs-id-fact">
                  {fact}
                </li>
              ))}
            </ul>
          )}
        </section>
        {!tabbed && completionBlock}
      </div>
      {tabbed && (
        <div className="care-ptabs" role="tablist" aria-label="Seções do residente">
          {tabs.map((key) => (
            <button
              key={key}
              ref={(node) => {
                tabRefs.current[key] = node;
              }}
              type="button"
              role="tab"
              className="care-ptab"
              id={`rs-tab-${key}`}
              aria-selected={tab === key}
              aria-controls={`rs-panel-${key}`}
              tabIndex={tab === key ? 0 : -1}
              onKeyDown={onTabKey}
              onClick={() => selectTab(key)}
            >
              {TAB_LABEL[key]}
              {key === 'cuidados' && careCount !== null && (
                <>
                  <span className="care-ptabs-count" aria-hidden="true">
                    {careCount}
                  </span>
                  <span className="care-sr">, {careCount} ativos</span>
                </>
              )}
              {key === 'medicamentos' && medCount !== null && (
                <>
                  <span className="care-ptabs-count" aria-hidden="true">
                    {medCount}
                  </span>
                  <span className="care-sr">, {medCount} em uso</span>
                </>
              )}
            </button>
          ))}
        </div>
      )}
      {tabbed && tab === 'relatorio' ? (
        <div role="tabpanel" id="rs-panel-relatorio" aria-labelledby="rs-tab-relatorio">
          <ReportPanel residentId={resident.id} residentName={resident.name} />
        </div>
      ) : tabbed && tab === 'materiais' ? (
        <div role="tabpanel" id="rs-panel-materiais" aria-labelledby="rs-tab-materiais">
          <ResidentSuppliesTab
            residentId={resident.id}
            residentName={resident.name}
            photo={resident.photo}
            refresh={suppliesRefresh}
            onRecord={!mobile && !resident.archived ? openRecording : undefined}
          />
        </div>
      ) : tabbed && tab === 'medicamentos' ? (
        <div role="tabpanel" id="rs-panel-medicamentos" aria-labelledby="rs-tab-medicamentos">
          <MedicationTab
            residentId={resident.id}
            go={go}
            onCount={setMedCount}
            onOwnFab={medOwnFab}
            photo={resident.photo}
            room={resident.data.room ? String(resident.data.room) : null}
          />
        </div>
      ) : tabbed && tab === 'cuidados' ? (
        <div role="tabpanel" id="rs-panel-cuidados" aria-labelledby="rs-tab-cuidados">
          <ResidentCareSection
            residentId={resident.id}
            residentName={resident.name}
            archived={resident.archived}
            go={go}
            onCount={setCareCount}
            onOwnFab={careOwnFab}
          />
        </div>
      ) : tabbed ? (
        <div role="tabpanel" id="rs-panel-cadastro" className="rs-cadastro" aria-labelledby="rs-tab-cadastro">
          {completionBlock}
          {cadastroBlock}
        </div>
      ) : (
        cadastroBlock
      )}

      {/* 020: no Cadastro do celular a bolinha de quem avalia é a da avaliação (print 05a). */}
      {newAssessment && (
        <button
          type="button"
          className="acc-fab"
          aria-label="Nova avaliação de enfermagem"
          title="Nova avaliação de enfermagem"
          onClick={() => go(`/app/residentes/${resident.id}/avaliacoes/nova`)}
        >
          <AppIcon d={APP_ICON.plus} />
        </button>
      )}
      {mobile &&
        !newAssessment &&
        suppliesOn &&
        tab !== 'relatorio' &&
        !resident.archived &&
        (tab === 'cuidados' || tab === 'medicamentos' ? ownFab[tab] === false : true) && (
          <button
            type="button"
            className="sp-fab"
            aria-label="Registrar material"
            title="Registrar material"
            onClick={(event) => openRecording(event.currentTarget)}
          >
            <AppIcon d={APP_ICON.plus} />
          </button>
        )}
      {recording && (
        <UseDialog
          residentId={resident.id}
          residentName={resident.name}
          photo={resident.photo}
          onClose={(message) => {
            setRecording(false);
            if (message) {
              setNotice(message);
              setSuppliesRefresh((value) => value + 1);
            }
            const back = recordOpener.current;
            requestAnimationFrame(() => (back?.isConnected ? back : null)?.focus());
          }}
        />
      )}

      <RemoveDialog
        name={removing?.name ?? null}
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
      />
    </div>
  );
}

type ProfileTab = 'cadastro' | 'cuidados' | 'medicamentos' | 'materiais' | 'relatorio';
const TAB_LABEL: Record<ProfileTab, string> = {
  cadastro: 'Cadastro',
  cuidados: 'Cuidados',
  medicamentos: 'Medicamentos',
  materiais: 'Materiais',
  relatorio: 'Relatório',
};

/** Seção do cadastro que abre e fecha, com o "Editar" dela (FR-024). */
function ProfileSection({
  id,
  title,
  open,
  onToggle,
  edit,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  edit: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rs-psec" aria-labelledby={`rs-psec-${id}`}>
      <header>
        <h2>
          <button
            type="button"
            id={`rs-psec-${id}`}
            className="rs-psec-toggle"
            aria-expanded={open}
            aria-controls={`rs-psec-body-${id}`}
            onClick={onToggle}
          >
            <span>{title}</span>
            <span className="rs-psec-arrow" aria-hidden="true">
              ▾
            </span>
          </button>
        </h2>
        {edit}
      </header>
      {open && (
        <div className="rs-psec-body" id={`rs-psec-body-${id}`}>
          {children}
        </div>
      )}
    </section>
  );
}

/** Menu ⋯ do topo (FR-022): abre com o botão, fecha com Esc ou fora dele e devolve o foco. */
function ActionsMenu({
  items,
  busy,
}: {
  items: { label: string; danger?: boolean; run: () => void }[];
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <div className="rs-menu-wrap">
      <button
        ref={button}
        type="button"
        className="button button-outline rs-menu-button"
        aria-label="Mais ações"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          ref={menu}
          className="rs-menu"
          role="menu"
          aria-label="Mais ações"
          tabIndex={-1}
          onKeyDown={(event) => {
            const entries = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
            const at = entries.indexOf(document.activeElement as HTMLElement);
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              entries[(at + step + entries.length) % entries.length]?.focus();
            } else if (event.key === 'Tab') {
              setOpen(false);
            }
          }}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? 'is-danger' : undefined}
              disabled={busy}
              onClick={() => {
                close();
                item.run();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function describe(event: HistoryEvent): ReactNode {
  if (event.type === 'assessment_recorded' || event.type === 'assessment_corrected') {
    const verb = event.type === 'assessment_recorded' ? 'Registrou' : 'Corrigiu';
    const change = event.changes.nursingAssessment;
    if (!change || change === 'hidden') return `${verb} uma avaliação de enfermagem`;
    const after = change.after as { assessedOn?: string } | null;
    return `${verb} a avaliação de enfermagem de ${formatDate(after?.assessedOn) || '—'}`;
  }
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
    const label = fieldLabel(key);
    if (change === 'hidden') return `${label}: ${HIDDEN_MASK}`;
    return `${label}: ${valueText(key, change.before)} → ${valueText(key, change.after)}`;
  });
  return `Alterou ${parts.join('; ')}`;
}
