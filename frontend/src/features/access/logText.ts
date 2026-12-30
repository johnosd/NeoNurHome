// Descrição de um evento dos Logs (009), como no protótipo aprovado. Funções puras.

import { dayLabel } from '../care/routine/messages';
import { REASON_LABEL } from '../medication/labels';
import { HIDDEN_MASK, ITEMS } from '../residents/catalog';
import { CATEGORY_LABEL, EMPTY_VALUE, fieldLabel, valueText } from '../residents/values';
import { eventLabel, roleLabel } from './labels';
import type { AuditType, LogEventView, Role } from './types';

const REASONS: Record<string, string> = {
  'bad-password': 'senha incorreta',
  locked: 'conta bloqueada',
  inactive: 'conta desativada',
  bootstrap: 'pelo desenvolvedor',
  'weak-password': 'senha fora da regra: troca exigida',
};

const DOSE_EVENTS = ['dose_recorded', 'dose_corrected', 'prn_recorded'];

const two = (value: number) => String(value).padStart(2, '0');

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  return `${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Quem fez e, no acesso, sobre qual conta (regra do registro de acessos da 004). */
export function who(event: LogEventView): string {
  const actor = event.actor.name ?? event.actor.username;
  const target = event.target?.username;
  if (actor && target) {
    return event.actor.username === target ? actor : `${actor} → ${target}`;
  }
  if (target) return `— → ${target}`;
  return actor ?? '—';
}

function accessLines(event: LogEventView): string[] {
  const { reason, from, to, role } = event.detail;
  // 020: antes e depois do registro profissional (rótulos prontos; `null` = sem registro)
  if (event.type === 'registration_changed') return [`${from ?? 'sem registro'} → ${to ?? 'sem registro'}`];
  if (typeof reason === 'string') return REASONS[reason] ? [REASONS[reason]] : [];
  if (typeof from === 'string' && typeof to === 'string') {
    return [`${roleLabel[from as Role] ?? from} → ${roleLabel[to as Role] ?? to}`];
  }
  if (typeof role === 'string' && roleLabel[role as Role]) return [roleLabel[role as Role]];
  return [];
}

const quoted = (key: string, value: unknown) => {
  const text = valueText(key, value);
  return text === EMPTY_VALUE ? text : `“${text}”`;
};

export interface LogDescription {
  title: string;
  lines: string[];
}

/** Catálogo de cuidados (010) e associações (011): "Criou o cuidado “X”", "Salvou a versão 2 do cuidado “X”"... */
function careTitle(event: LogEventView): string {
  const name = event.template?.name ?? 'sem nome';
  const version = event.template?.version;
  const variable = String(event.detail?.variable ?? 'sem nome');
  switch (event.type) {
    case 'template_created':
      return `Criou o cuidado “${name}”`;
    case 'template_updated':
      return version ? `Salvou a versão ${version} do cuidado “${name}”` : `Salvou o cuidado “${name}”`;
    case 'template_deactivated':
      return `Desativou o cuidado “${name}”`;
    case 'template_activated':
      return `Reativou o cuidado “${name}”`;
    case 'template_deleted':
      return `Excluiu o cuidado “${name}”`;
    // 011: associações no residente (o residente aparece ao lado, com o link do perfil)
    case 'assignment_created':
      return `Associou o cuidado “${name}”`;
    case 'assignment_updated':
      return `Alterou os horários do cuidado “${name}”`;
    case 'assignment_paused':
      return `Pausou o cuidado “${name}”`;
    case 'assignment_resumed':
      return `Retomou o cuidado “${name}”`;
    case 'assignment_ended':
      return `Encerrou o cuidado “${name}”`;
    case 'assignment_reopened':
      return `Reabriu o cuidado “${name}”`;
    case 'assignment_version_updated':
      return version
        ? `Atualizou para a versão ${version} o cuidado “${name}”`
        : `Atualizou a versão do cuidado “${name}”`;
    case 'assignment_deleted':
      return `Excluiu a associação do cuidado “${name}”`;
    // 012: Rotina (o residente aparece ao lado; na Atividade livre o nome é o título)
    case 'task_started':
      return `Iniciou o atendimento “${name}”`;
    case 'task_released':
      return `Liberou a reserva do atendimento “${name}”`;
    case 'task_completed':
      return `Concluiu o atendimento “${name}”`;
    case 'task_skipped':
      return `Registrou como não realizado o atendimento “${name}”`;
    case 'task_skip_undone':
      return `Desfez o não realizado do atendimento “${name}”`;
    case 'task_corrected':
      return `Corrigiu o registro do atendimento “${name}”`;
    case 'task_added':
      return `Incluiu a atividade pontual “${name}”`;
    case 'task_cancelled':
      return `Cancelou a atividade pontual “${name}”`;
    // 013: observação só deste horário (antes e depois nas linhas)
    case 'task_note_changed':
      return `Alterou a observação deste horário do atendimento “${name}”`;
    // 015: variáveis (o nome da variável na época vem no detalhe)
    case 'variable_created':
      return `Criou a variável “${variable}”`;
    case 'variable_updated':
      return `Alterou a variável “${variable}”`;
    case 'variable_deactivated':
      return `Desativou a variável “${variable}”`;
    case 'variable_activated':
      return `Reativou a variável “${variable}”`;
    case 'variable_linked':
      return `Ligou um campo do cuidado “${name}” à variável “${variable}”`;
    // 017: medicação (o nome é o do medicamento, ou "Receita · médico", como estava na hora)
    case 'medication_created':
      return `Cadastrou o medicamento “${name}”`;
    case 'medication_updated':
      return `Alterou o medicamento “${name}”`;
    case 'medication_replaced':
      return `Trocou a dose do medicamento “${name}”`;
    case 'medication_ended':
      return `Encerrou o medicamento “${name}”`;
    case 'medication_routine_on':
      return `Ativou o agendamento de “${name}”`;
    case 'medication_routine_off':
      return `Desativou o agendamento de “${name}”`;
    case 'prescription_added':
      return `Adicionou “${name}”`;
    case 'prescription_updated':
      return `Alterou “${name}”`;
    case 'prescription_deleted':
      return `Excluiu “${name}”`;
    case 'dose_recorded':
      return `Registrou a dose de “${name}”`;
    case 'dose_corrected':
      return `Corrigiu o registro da dose de “${name}”`;
    case 'prn_recorded':
      return `Registrou dose “se necessário” de “${name}”`;
    case 'routine_paused':
      return 'Pausou a Rotina de todos';
    case 'routine_resumed':
      return 'Retomou a Rotina de todos';
    case 'shifts_changed':
      return 'Alterou os plantões';
    default:
      return `Alterou o cuidado “${name}”`;
  }
}

/** Materiais (018): cadastro do material e usos; o residente aparece ao lado, com o link. */
const SUPPLY_TITLE: Record<string, (name: string) => string> = {
  supply_item_created: (name) => `Cadastrou o material “${name}”`,
  supply_item_updated: (name) => `Alterou o material “${name}”`,
  supply_item_deactivated: (name) => `Deixou indisponível o material “${name}”`,
  supply_item_activated: (name) => `Deixou disponível o material “${name}”`,
  supply_item_deleted: (name) => `Excluiu o material “${name}”`,
  supply_used: (name) => `Registrou o uso de “${name}”`,
  supply_use_corrected: (name) => `Corrigiu o uso de “${name}”`,
  supply_use_voided: (name) => `Anulou o uso de “${name}”`,
};

export function describeLog(event: LogEventView): LogDescription {
  if (event.kind === 'reports') {
    // 019: o servidor já manda o período e os blocos em texto.
    const { period, blocks } = event.detail;
    const shown = blocks === 'Todos' ? 'todos' : String(blocks ?? '');
    return { title: 'Gerou o relatório em PDF', lines: [`${String(period ?? '')} · Blocos: ${shown}`] };
  }
  if (event.kind === 'supplies') {
    const name = event.supply?.name ?? 'sem nome';
    const reason = event.detail?.reason;
    return {
      title: SUPPLY_TITLE[event.type]?.(name) ?? `Alterou o material “${name}”`,
      lines: typeof reason === 'string' ? [`Motivo: ${reason}`] : [],
    };
  }
  if (event.kind === 'care') {
    if (event.type === 'task_note_changed') {
      // 013: o texto anterior e o novo; "nenhuma" quando não havia ou foi removida
      const text = (value: unknown) => (typeof value === 'string' ? `“${value}”` : 'nenhuma');
      return {
        title: careTitle(event),
        lines: [
          ...(event.task
            ? [`Atendimento: ${dayLabel(event.task.date)} às ${event.task.time}`]
            : []),
          `Antes: ${text(event.detail?.before)}`,
          `Depois: ${text(event.detail?.after)}`,
        ],
      };
    }
    // 012: o motivo da pausa geral vem no detalhe (sem modelo, R-011)
    const reason = event.detail?.reason;
    if (DOSE_EVENTS.includes(event.type)) {
      // 020: o detalhe da dose é a quantidade aplicada ou o código do motivo
      const line =
        typeof reason !== 'string'
          ? []
          : REASON_LABEL[reason]
            ? [`Não administrado · ${REASON_LABEL[reason]}`]
            : [`Dose aplicada: ${reason}`];
      return { title: careTitle(event), lines: line };
    }
    // 020: o detalhe dos plantões já é "antes → depois", não um motivo.
    const label = event.type === 'shifts_changed' ? '' : 'Motivo: ';
    return { title: careTitle(event), lines: typeof reason === 'string' ? [`${label}${reason}`] : [] };
  }
  if (event.kind === 'access') {
    return { title: eventLabel[event.type as AuditType] ?? event.type, lines: accessLines(event) };
  }
  const changes = Object.entries(event.changes);
  switch (event.type) {
    case 'resident_created':
      return { title: 'Cadastrou residente', lines: [] };
    case 'resident_archived':
      return { title: 'Arquivou residente', lines: [] };
    case 'resident_reactivated':
      return { title: 'Reativou residente', lines: [] };
    case 'assessment_recorded':
    case 'assessment_corrected': {
      const change = event.changes.nursingAssessment;
      const after = change && change !== 'hidden' ? (change.after as { assessedOn?: string }) : null;
      return {
        title: `${event.type === 'assessment_recorded' ? 'Registrou' : 'Corrigiu'} avaliação de enfermagem`,
        lines: after?.assessedOn
          ? [`Avaliação de ${after.assessedOn.split('-').reverse().join('/')}`]
          : [],
      };
    }
    case 'file_added':
    case 'file_removed': {
      const added = event.type === 'file_added';
      const names = changes.map(([key]) => CATEGORY_LABEL[key] ?? key).join(', ');
      return {
        title: `${added ? 'Anexou' : 'Removeu'} em ${names}`,
        lines: changes.map(([, change]) => {
          if (change === 'hidden') return HIDDEN_MASK;
          const file = (added ? change.after : change.before) as { name?: string } | null;
          return file?.name ?? '';
        }),
      };
    }
    case 'visibility_changed': {
      const parts = changes.map(([key, change]) => {
        const [role, item] = key.split('.');
        const sees = change !== 'hidden' && change.after === true;
        return `${roleLabel[role as Role] ?? role} ${sees ? 'passou a ver' : 'deixou de ver'} ${ITEMS[item]?.[1] ?? item}`;
      });
      return { title: `Perfis de acesso: ${parts.join('; ')}`, lines: [] };
    }
    default: {
      const single = changes.length === 1;
      return {
        title: `Alterou ${changes.map(([key]) => fieldLabel(key)).join(', ')}`,
        lines: changes.map(([key, change]) => {
          const values =
            change === 'hidden'
              ? HIDDEN_MASK
              : `${quoted(key, change.before)} → ${quoted(key, change.after)}`;
          return single ? values : `${fieldLabel(key)}: ${values}`;
        }),
      };
    }
  }
}
