// Avaliações de enfermagem no fim da aba Cadastro (020, prints 05a e 05e).

import { useEffect, useState } from 'react';
import { AppIcon, APP_ICON } from '../../access/icons';
import { AppLink } from '../../access/AppLink';
import { assessmentsApi, type List } from './api';
import { changes, formatDay } from './compare';
import { UNITS } from './schema';
import '../../../styles/complementos.css';

/** `null` = carregando, oculto para o perfil ou recurso desligado: a seção não aparece. */
export function useAssessments(residentId: string, wanted: boolean): List | null {
  const [list, setList] = useState<List | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    assessmentsApi.list(residentId).then(
      (found) => {
        if (alive && Array.isArray(found?.assessments)) setList(found);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [residentId, wanted]);
  return wanted ? list : null;
}

export const by = (who: { name: string; registration?: string }) =>
  who.registration ? `${who.name} · ${who.registration}` : who.name;

export function AssessmentSection({
  residentId,
  list,
  go,
  mobile,
}: {
  residentId: string;
  list: List;
  go: (path: string) => void;
  mobile: boolean;
}) {
  const base = `/app/residentes/${residentId}/avaliacoes`;
  const { assessments } = list;
  return (
    <section className="rs-psec cr-evsec" aria-labelledby="cr-evsec-title">
      <div className="cr-evhead">
        <h2 id="cr-evsec-title">
          Avaliações de enfermagem <span className="cr-count">{assessments.length}</span>
        </h2>
        {list.permissions.canCreate && !mobile && (
          <AppLink to={`${base}/nova`} go={go} className="button button-primary">
            <AppIcon d={APP_ICON.plus} /> Nova avaliação
          </AppLink>
        )}
      </div>
      <div className="cr-evbody">
      <p className="hint">
        Exame físico, medidas, dependência por atividade e medicações informadas na entrada. A mais
        antiga é a admissão.
      </p>
      {assessments.length === 0 && <p className="rs-empty">Nenhuma avaliação registrada.</p>}
      <ul className="cr-evl">
        {assessments.map((item, index) => {
          const older = assessments[index + 1];
          const changed = older ? changes(older.data, item.data, UNITS).length : 0;
          return (
            <li key={item.id}>
              <AppLink to={`${base}/${item.id}`} go={go}>
                <span className="cr-l1">
                  <span>{formatDay(item.assessedOn)}</span>
                  <span className={`cr-kind is-${item.kind}`}>
                    {item.kind === 'admission' ? 'Admissão' : 'Reavaliação'}
                  </span>
                  {item.version > 1 && <span className="cr-kind is-fixed">corrigida</span>}
                </span>
                <span className="cr-l2">
                  {by(item.by)}
                  {changed > 0 &&
                    ` · ${changed === 1 ? '1 campo mudou' : `${changed} campos mudaram`} desde a anterior`}
                </span>
                <span className="cr-go">Ver ›</span>
              </AppLink>
            </li>
          );
        })}
      </ul>
      {!list.author && (
        <p className="hint">Só enfermagem e gestor registram e corrigem avaliações.</p>
      )}
      </div>
    </section>
  );
}
