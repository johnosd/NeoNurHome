// Aba "Medicamentos" do perfil do residente (017, US1), fiel aos prints 01 a 04, 08 e 09 do
// protótipo aprovado `.docs/prototipos/medicacao/`. O servidor decide etiquetas, grupo, situação e
// permissões (D-008); a tela só agrupa e traduz. O cuidador vê tudo, sem ações de cadastro (FR-003).

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { houseNow } from '../care/assignments/schedule';
import { takeFlash } from '../care/flash';
import { useMobile } from '../residents/mobile';
import { medicationApi } from './api';
import { NURSE_ONLY_TEXT } from './DoseSheet';
import { EndDialog } from './EndDialog';
import { ago, brDate, brMoment, brShort, formLabel, routeLabel, summaryLine, title, when } from './format';
import { HistoryDialog } from './HistoryDialog';
import { Icon, formIcon } from './icons';
import { DOSE_STATUS_LABELS } from './labels';
import { PrescriptionDialog } from './PrescriptionDialog';
import { PrescriptionViewer } from './PrescriptionViewer';
import { PrnDialog } from './PrnDialog';
import { RoutineToggleDialog } from './RoutineToggleDialog';
import type { MedicationTab as TabData, MedicationView, PrescriptionView } from './types';
import '../../styles/care.css';
import '../../styles/medication.css';

type Dialog =
  | { kind: 'editRx'; rx: PrescriptionView }
  | { kind: 'viewRx'; rx: PrescriptionView }
  | { kind: 'end'; med: MedicationView }
  | { kind: 'history'; med: MedicationView }
  | { kind: 'routine'; med: MedicationView }
  | { kind: 'prn'; med: MedicationView };

/** O substituído que ainda vale (troca agendada) fica junto dos ativos, não dos encerrados. */
const shownGroup = (med: MedicationView): MedicationView['group'] =>
  med.inUseUntil ? (med.kind === 'prn' ? 'prn' : 'scheduled') : med.group;

export function MedicationTab({
  residentId,
  go,
  onCount,
  onOwnFab,
  photo = null,
  room = null,
}: {
  residentId: string;
  go: (path: string) => void;
  onCount?: (count: number) => void;
  /** Diz ao perfil se a aba tem a própria bolinha "+" no celular (uma bolinha por tela). */
  onOwnFab?: (has: boolean) => void;
  /** Do perfil (006), já com a visibilidade aplicada: só para o popup do "se necessário". */
  photo?: string | null;
  room?: string | null;
}) {
  const [data, setData] = useState<TabData | null>(null);
  const [failed, setFailed] = useState(false);
  // Aviso deixado pelo editor ("medicamento cadastrado", "dose trocada"), lido uma vez.
  const [notice, setNotice] = useState<string | null>(() => takeFlash());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const mobile = useMobile(); // um DOM por largura: botões no topo (PC) ou bolinhas flutuantes (celular)

  const load = useCallback(async () => {
    try {
      const next = await medicationApi.tab(residentId);
      setData(next);
      setFailed(false);
      onCount?.(next.medications.filter((m) => shownGroup(m) !== 'ended').length);
      onOwnFab?.(next.permissions.canEdit);
    } catch {
      setFailed(true);
    }
  }, [residentId, onCount, onOwnFab]);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed && !data) {
    return (
      <div className="care-notice is-error md-failed" role="alert">
        <p>Não foi possível carregar os medicamentos.</p>
        <button type="button" className="care-btn is-small" onClick={() => void load()}>
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!data) return <p role="status">Carregando os medicamentos…</p>;

  const { canEdit } = data.permissions;
  const byGroup = (group: MedicationView['group']) =>
    data.medications.filter((m) => shownGroup(m) === group);
  // Uma lista só, sem os cabeçalhos "Com horário" e "Se necessário" (pedido de 2026-12-21):
  // os de horário fixo primeiro, na ordem do servidor, e a etiqueta "Se necessário" no item.
  const active = [...byGroup('scheduled'), ...byGroup('prn')];
  const ended = byGroup('ended');
  const related = new Map(data.medications.map((m) => [m.id, m]));
  const prescriptions = new Map(data.prescriptions.map((p) => [p.id, p]));
  const base = `/app/residentes/${residentId}/medicamentos`;

  const close = (message?: string) => {
    setDialog(null);
    if (message) setNotice(message);
    void load();
  };

  const item = (med: MedicationView) => (
    <li key={med.id}>
      <MedItem
        med={med}
        canEdit={canEdit}
        archived={data.resident.archived}
        related={related}
        prescription={med.prescriptionId ? prescriptions.get(med.prescriptionId) : undefined}
        base={base}
        go={go}
        onDialog={setDialog}
      />
    </li>
  );

  return (
    <section className="md care-rsec md-panel" aria-labelledby="md-title">
      <div className="md-phead">
        <div>
          <h2 id="md-title">Medicamentos</h2>
          <p>Medicamentos, doses e horários informados pela casa.</p>
        </div>
        {canEdit && !mobile && (
          <div className="md-phead-acts">
            <AppLink to={`${base}/novo`} go={go} className="care-btn is-primary">
              <Icon name="plus" />
              Cadastrar medicamento
            </AppLink>
          </div>
        )}
      </div>
      {notice && (
        <p className="care-notice" role="status">
          {notice}
        </p>
      )}
      {data.resident.archived && (
        <p className="care-notice" role="status">
          Residente arquivado: os medicamentos ficam só para consulta.
        </p>
      )}

      <div className="md-today" role="status">
        <span>
          <Icon name="cal" small /> <strong>Hoje</strong>
        </span>
        <span>
          {data.today.recorded} de {data.today.total} doses registradas
        </span>
        {data.today.late > 0 && <span className="md-pill is-err">{data.today.late} em atraso</span>}
        <AppLink to={`${base}/grade`} go={go} className="md-gridlink">
          <Icon name="grid" small />
          Grade do mês
        </AppLink>
      </div>

      <h3 className="care-sr">Medicamentos em uso ({active.length})</h3>
      {active.length ? (
        <ul className="md-list">{active.map(item)}</ul>
      ) : (
        <p className="md-empty">Nenhum medicamento em uso.</p>
      )}

      <h3 className="md-sech">Receitas ({data.prescriptions.length})</h3>
      {data.prescriptions.length ? (
        <ul className="md-rxl">
          {data.prescriptions.map((rx) => (
            <li key={rx.id} className="md-rx">
              <span className="md-thumb" aria-hidden="true" />
              <span className="md-rx-text">
                <strong>{rx.doctor}</strong>
                <span>
                  {rx.crm ? `${rx.crm} · ` : ''}emitida em {brDate(rx.issuedOn)}
                </span>
                <span>
                  {rx.inUse} {rx.inUse === 1 ? 'medicamento em uso' : 'medicamentos em uso'}
                </span>
                <span className="md-tags">
                  <Validity rx={rx} />
                </span>
              </span>
              <button
                type="button"
                className="care-btn is-small"
                onClick={() => setDialog({ kind: 'viewRx', rx })}
              >
                Ver <span className="care-sr">receita de {rx.doctor}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="md-empty">
          Nenhuma receita anexada. A receita é opcional{canEdit ? ' e se adiciona ao cadastrar um medicamento' : ''}.
        </p>
      )}

      {ended.length > 0 && (
        <>
          <h3 className="md-ended-h">Encerrados e substituídos ({ended.length})</h3>
          <ul className="md-list">{ended.map(item)}</ul>
        </>
      )}

      {canEdit && mobile && (
        <AppLink to={`${base}/novo`} go={go} label="Cadastrar medicamento" className="md-fab">
          <Icon name="plus" />
        </AppLink>
      )}

      {dialog?.kind === 'editRx' && (
        <PrescriptionDialog residentId={residentId} current={dialog.rx} onClose={close} />
      )}
      {dialog?.kind === 'viewRx' && (
        <PrescriptionViewer
          rx={dialog.rx}
          medications={data.medications.filter((m) => m.prescriptionId === dialog.rx.id)}
          canEdit={canEdit}
          onEdit={() => setDialog({ kind: 'editRx', rx: dialog.rx })}
          onClose={close}
        />
      )}
      {dialog?.kind === 'end' && <EndDialog med={dialog.med} onClose={close} />}
      {dialog?.kind === 'history' && (
        <HistoryDialog
          med={dialog.med}
          prescriptions={data.prescriptions}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'routine' && <RoutineToggleDialog med={dialog.med} onClose={close} />}
      {dialog?.kind === 'prn' && (
        <PrnDialog
          med={dialog.med}
          resident={{ name: data.resident.name, photo, room }}
          onClose={() => setDialog(null)}
          onSaved={close}
        />
      )}
    </section>
  );
}

export function Validity({ rx }: { rx: PrescriptionView }) {
  const { state, days } = rx.validity;
  if (state === 'expired') {
    return (
      <span className="md-pill is-err">
        <Icon name="alert" small />
        Vencida em {brShort(rx.validUntil)}
      </span>
    );
  }
  if (state === 'expiring') {
    return (
      <span className="md-pill is-warn">
        <Icon name="clock" small />
        {days === 0 ? 'Vence hoje' : `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`}
      </span>
    );
  }
  if (state === 'valid') return <span className="md-pill is-ended">Válida até {brDate(rx.validUntil)}</span>;
  return <span className="md-pill is-ended">Sem validade informada</span>;
}

/** "Vale até hoje" / "Vale até 13/12" no substituído ainda em uso. */
function UntilPill({ until }: { until: string }) {
  return (
    <span className="md-pill is-warn">
      <Icon name="clock" small />
      {until === houseNow().slice(0, 10) ? 'Vale até hoje' : `Vale até ${brShort(until)}`}
    </span>
  );
}

function Tags({ med }: { med: MedicationView }) {
  if (med.inUseUntil) {
    return (
      <>
        <UntilPill until={med.inUseUntil} />
        {med.tags.includes('nurseOnly') && (
          <span className="md-pill is-future">
            <Icon name="lock" small />
            Só enfermagem
          </span>
        )}
        {med.kind === 'scheduled' && !med.inRoutine && (
          <span className="md-pill is-ended">
            <Icon name="cal" small />
            Fora da Rotina
          </span>
        )}
      </>
    );
  }
  if (med.group === 'ended') {
    return <span className="md-pill is-ended">{med.status === 'replaced' ? 'Substituído' : 'Encerrado'}</span>;
  }
  return (
    <>
      {med.tags.includes('prn') && <span className="md-pill is-info">Se necessário</span>}
      {med.tags.includes('outOfRoutine') && (
        <span className="md-pill is-ended">
          <Icon name="cal" small />
          Fora da Rotina
        </span>
      )}
      {med.tags.includes('startsOn') && <span className="md-pill is-future">Começa em {brShort(med.startsOn)}</span>}
      {med.tags.includes('nurseOnly') && (
        <span className="md-pill is-future">
          <Icon name="lock" small />
          Só enfermagem
        </span>
      )}
      {med.tags.includes('noPrescription') && <span className="md-pill is-warn">Sem receita anexada</span>}
    </>
  );
}

/** Abre e leva ao item ligado (troca de dose: "Substitui" e "Substituído por"). */
function reveal(id: string | undefined) {
  if (!id) return;
  const target = document.querySelector<HTMLDetailsElement>(`details[data-md="${id}"]`);
  if (!target) return;
  target.open = true;
  target.scrollIntoView?.({ block: 'start' });
  target.querySelector<HTMLElement>('summary')?.focus();
}

const SLOT_CLASS: Record<string, string> = { done: 'is-done', late: 'is-late', skipped: 'is-no' };

function MedItem({
  med,
  canEdit,
  archived,
  related,
  prescription,
  base,
  go,
  onDialog,
}: {
  med: MedicationView;
  canEdit: boolean;
  archived: boolean;
  related: Map<string, MedicationView>;
  prescription: PrescriptionView | undefined;
  base: string;
  go: (path: string) => void;
  onDialog: (dialog: Dialog) => void;
}) {
  const inUse = Boolean(med.inUseUntil);
  const closed = med.group === 'ended' && !inUse;
  const nurse = med.tags.includes('nurseOnly');
  const replaces = med.replaces ? related.get(med.replaces.id) : undefined;
  const replacedBy = med.replacedBy ? related.get(med.replacedBy.id) : undefined;
  const editable = canEdit && !closed && !inUse; // o substituído não se edita nem se troca
  const summary = closed
    ? `${med.dose} · até ${brDate(med.endsOn)}`
    : summaryLine(med);
  return (
    <details className="md-item" data-md={med.id} data-ended={closed || undefined}>
      <summary>
        <span className="md-mic">
          <Icon name={formIcon(med.form)} />
        </span>
        <span className="md-nm">
          <strong>{title(med)}</strong>
          <Tags med={med} />
        </span>
        <span className="md-sum">{summary}</span>
        <span className="md-chev">
          <Icon name="down" />
        </span>
      </summary>
      <div className="md-body">
        <dl className="md-kv">
          <div>
            <dt>Dose</dt>
            <dd>{med.dose}</dd>
          </div>
          <div>
            <dt>Via</dt>
            <dd>
              {routeLabel(med.route)}
              {nurse ? ' · registro só por enfermagem ou gestor' : ''}
            </dd>
          </div>
          <div>
            <dt>Forma</dt>
            <dd>{formLabel(med.form)}</dd>
          </div>
          <div>
            <dt>Quando</dt>
            <dd>{med.kind === 'prn' ? med.prnWhen : med.summary}</dd>
          </div>
          {med.kind === 'prn' && med.prnLimit && (
            <div>
              <dt>Intervalo (informado)</dt>
              <dd>{med.prnLimit}</dd>
            </div>
          )}
          <div>
            <dt>Desde</dt>
            <dd>
              {brDate(med.startsOn)}
              {med.endsOn ? ` até ${brDate(med.endsOn)}` : ', sem término'}
            </dd>
          </div>
          <div>
            <dt>Receita</dt>
            <dd>
              {prescription ? (
                <button
                  type="button"
                  className="md-link"
                  onClick={() => onDialog({ kind: 'viewRx', rx: prescription })}
                >
                  {prescription.doctor} · {brShort(prescription.issuedOn)}
                </button>
              ) : (
                <>
                  Nenhuma anexada
                  {editable && (
                    <>
                      {' · '}
                      <AppLink to={`${base}/${med.id}`} go={go} className="md-link">
                        Ligar a uma receita
                      </AppLink>
                    </>
                  )}
                </>
              )}
            </dd>
          </div>
          {med.guidance && (
            <div className="md-kv-wide">
              <dt>Orientações</dt>
              <dd>{med.guidance}</dd>
            </div>
          )}
        </dl>

        {med.replaces && (
          <p className="md-chain">
            <Icon name="swap" small /> Substitui{' '}
            <button type="button" className="md-link" onClick={() => reveal(med.replaces?.id)}>{title(replaces ?? med.replaces)}</button> desde{' '}
            {brDate(med.startsOn)}.
          </p>
        )}

        {med.kind === 'prn' && !closed && (
          <div className="md-box">
            <p>
              <strong>Última dose:</strong>{' '}
              {med.lastDose
                ? `${when(med.lastDose.at)} por ${med.lastDose.by.name} (${ago(med.lastDose.at)}).${med.lastDose.note ? ` ${med.lastDose.note}` : ''}`
                : 'nenhuma registrada.'}
            </p>
            <p className="md-hint">
              Doses de hoje: {med.dosesToday ?? 0}. O intervalo é só informativo: o sistema não bloqueia nem
              calcula.
            </p>
            {!archived && med.startsOn <= houseNow().slice(0, 10) && (
              <div>
                {!nurse || canEdit ? (
                  <button
                    type="button"
                    className="care-btn is-primary is-small"
                    onClick={() => onDialog({ kind: 'prn', med })}
                  >
                    <Icon name="plus" />
                    Registrar dose
                  </button>
                ) : (
                  <p className="md-rowlock">
                    <Icon name="lock" small />
                    {NURSE_ONLY_TEXT}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {med.kind === 'scheduled' && !closed && !med.inRoutine && (
          <div className="md-box">
            <p>
              <strong>Agendamento desativado.</strong> Os horários ficam só para consulta: não aparecem na
              Rotina e não geram checagem.
            </p>
            {med.routineOff && (
              <p className="md-hint">
                Desativado por {med.routineOff.by.name} em {brMoment(med.routineOff.at)}.
              </p>
            )}
            {editable && (
              <div>
                <button type="button" className="care-btn is-small" onClick={() => onDialog({ kind: 'routine', med })}>
                  <Icon name="cal" />
                  Ativar agendamento
                </button>
              </div>
            )}
          </div>
        )}

        {med.today && med.today.length > 0 && !closed && (
          <div>
            <h4 className="md-sech is-inline">Hoje</h4>
            <ul className="md-slots">
              {med.today.map((slot) => (
                <li key={slot.taskId} className={SLOT_CLASS[slot.status] ?? ''}>
                  <b>{slot.time}</b> · {DOSE_STATUS_LABELS[slot.status] ?? slot.status}
                </li>
              ))}
            </ul>
          </div>
        )}

        {med.replacedBy && (
          <p className="md-chain">
            <Icon name="swap" small />{' '}
            {inUse
              ? `Continua valendo até ${brDate(med.inUseUntil)}. A partir de ${brDate(med.replacedBy.startsOn)}, vale`
              : `Substituído em ${brDate(med.replacedBy.startsOn)} por`}{' '}
            <button type="button" className="md-link" onClick={() => reveal(med.replacedBy?.id)}>{title(replacedBy ?? med.replacedBy)}</button>.
            {med.endReason ? ` ${med.endReason}` : ''}
          </p>
        )}
        {closed && !med.replacedBy && med.endReason && <p className="md-chain">Motivo: {med.endReason}</p>}

        <p className="md-hint">
          {closed ? 'Encerrado' : 'Cadastrado'} por {closed ? med.updatedBy.name : med.createdBy.name} em{' '}
          {brMoment(closed ? med.updatedAt : med.createdAt)}
        </p>

        <div className="md-acts">
          {editable ? (
            <>
              <AppLink to={`${base}/${med.id}`} go={go} className="care-btn is-small">
                <Icon name="edit" />
                Editar
              </AppLink>
              <AppLink to={`${base}/${med.id}/trocar`} go={go} className="care-btn is-small">
                <Icon name="swap" />
                Trocar dose
              </AppLink>
              <ItemMenu
                label={`Mais ações de ${title(med)}`}
                items={[
                  { label: 'Histórico', run: () => onDialog({ kind: 'history', med }) },
                  ...(med.kind === 'scheduled'
                    ? [
                        {
                          label: med.inRoutine ? 'Desativar agendamento' : 'Ativar agendamento',
                          run: () => onDialog({ kind: 'routine', med }),
                        },
                      ]
                    : []),
                  { label: 'Encerrar medicamento', danger: true, run: () => onDialog({ kind: 'end', med }) },
                ]}
              />
            </>
          ) : (
            <>
              <button type="button" className="care-btn is-small" onClick={() => onDialog({ kind: 'history', med })}>
                <Icon name="history" />
                Histórico
              </button>
              {inUse && canEdit && (
                <button
                  type="button"
                  className="care-btn is-small is-danger"
                  onClick={() => onDialog({ kind: 'end', med })}
                >
                  Encerrar medicamento
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </details>
  );
}

/** Menu ⋯ do item: abre com o botão, fecha com Esc ou fora dele e devolve o foco. */
export function ItemMenu({
  label,
  items,
}: {
  label: string;
  items: { label: string; danger?: boolean; run: () => void }[];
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
    <div className="md-menu-wrap">
      <button
        ref={button}
        type="button"
        className="care-iconbtn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div
          ref={menu}
          className="md-menu"
          role="menu"
          aria-label={label}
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
          {items.map((entry) => (
            <button
              key={entry.label}
              type="button"
              role="menuitem"
              className={entry.danger ? 'is-danger' : undefined}
              onClick={() => {
                close();
                entry.run();
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
