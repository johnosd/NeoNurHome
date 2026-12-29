// Leitura de uma avaliação com o que mudou e o histórico de versões (020, prints 05d e 05e2).

import { useEffect, useState } from 'react';
import { AppLink } from '../../access/AppLink';
import { handleUnauthenticated } from '../../access/useSession';
import { residentsApi } from '../api';
import { formatDateTime } from '../format';
import type { ResidentView } from '../types';
import { assessmentsApi, type Detail, takeNotice } from './api';
import { by } from './AssessmentSection';
import { changes, formatDay, rowText } from './compare';
import { ROWS, SECTIONS, UNITS } from './schema';
import '../../../styles/complementos.css';

export function AssessmentViewPage({
  residentId,
  assessmentId,
  go,
}: {
  residentId: string;
  assessmentId: string;
  go: (path: string) => void;
}) {
  const [loaded, setLoaded] = useState<{ resident: ResidentView; found: Detail } | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice] = useState(takeNotice);
  const profile = `/app/residentes/${residentId}`;

  useEffect(() => {
    let alive = true;
    Promise.all([residentsApi.get(residentId), assessmentsApi.get(residentId, assessmentId)]).then(
      ([{ resident }, { assessment }]) => {
        if (alive) setLoaded({ resident, found: assessment });
      },
      (failure) => {
        if (alive && !handleUnauthenticated(failure)) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [residentId, assessmentId]);

  if (!loaded) {
    return (
      <div className="rs-page">
        <AppLink to={profile} go={go} className="rs-pback">
          ‹ Voltar ao perfil
        </AppLink>
        <h1 tabIndex={-1}>Avaliação de enfermagem</h1>
        {failed ? (
          <p className="form-alert" role="alert">
            Não foi possível abrir a avaliação.
          </p>
        ) : (
          <p role="status">Carregando…</p>
        )}
      </div>
    );
  }
  const { resident, found } = loaded;
  const kind = found.kind === 'admission' ? 'Admissão' : 'Reavaliação';
  const previous = found.previous;
  const short = previous ? formatDay(previous.assessedOn).slice(0, 5) : '';
  const diffs = previous ? changes(previous.data, found.data, UNITS) : [];

  return (
    <div className="rs-page cr-ev">
      <AppLink to={profile} go={go} className="rs-pback">
        ‹ {resident.name.split(' ').slice(0, 2).join(' ')}
      </AppLink>
      <div className="cr-viewhead">
        <div>
          <h1 tabIndex={-1}>
            {kind} de {formatDay(found.assessedOn)}
          </h1>
          <p className="cr-who">
            {resident.name}
            {resident.recordNumber ? <b> · Prontuário {resident.recordNumber}</b> : null}
          </p>
        </div>
        {found.permissions.canCorrect && (
          <AppLink
            to={`${profile}/avaliacoes/${found.id}/corrigir`}
            go={go}
            className="button button-primary"
          >
            Corrigir
          </AppLink>
        )}
      </div>
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
      <section className="cr-evid" aria-label="Identificação da avaliação">
        <div className="cr-kvs">
          <div>
            <small>Tipo</small>
            <span className={`cr-kind is-${found.kind}`}>{kind}</span>
          </div>
          <div>
            <small>Registrada por</small>
            <b>{by(found.by)}</b>
            <small>em {formatDateTime(found.at)}</small>
          </div>
          {found.version > 1 && (
            <div>
              <small>Última correção</small>
              <b>{by(found.updatedBy)}</b>
              <small>em {formatDateTime(found.updatedAt)}</small>
            </div>
          )}
        </div>
        {previous && (
          <p className="hint">
            A marca “mudou” compara com a avaliação anterior, de {formatDay(previous.assessedOn)}.
          </p>
        )}
      </section>
      {Object.entries(ROWS).map(([section, rows]) => {
        const count = diffs.filter((change) => change.section === section).length;
        return (
          <details key={section} className="cr-evg is-read" open>
            <summary>
              <h2>{SECTIONS[section].title}</h2>
              {count > 0 && (
                <span className="cr-tag">{count === 1 ? '1 mudou' : `${count} mudaram`}</span>
              )}
            </summary>
            <dl className="cr-evrows">
              {rows.map((row) => {
                const now = rowText(section, row, found.data, UNITS);
                const was = previous ? rowText(section, row, previous.data, UNITS) : '';
                return (
                  <div className="cr-evr" key={row.keys[0]}>
                    <dt className="cr-rl">
                      {row.label}
                      {row.help && <small>{row.help}</small>}
                    </dt>
                    <dd className="cr-rc">
                      <span className={now ? undefined : 'cr-none'}>{now || 'Não avaliado'}</span>
                      {previous && now !== was && (
                        <span className="cr-prev is-changed">
                          <span className="cr-tag">mudou</span>
                          <span>
                            antes ({short}): <b>{was || 'não avaliado'}</b>
                          </span>
                        </span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </details>
        );
      })}
      <section className="cr-evid" aria-labelledby="cr-hist">
        <h2 id="cr-hist">Histórico desta avaliação</h2>
        <ul className="cr-hist">
          {[...found.versions].reverse().map((version) => {
            const older = found.versions[version.version - 2];
            return (
              <li key={version.version}>
                <time>{formatDateTime(version.at)}</time>
                <span>
                  <b>
                    {older ? 'Corrigida' : 'Registrada'} por {version.by.name}
                  </b>
                  {version.by.registration ? ` · ${version.by.registration}` : ''}.
                  {version.reason ? ` Motivo: “${version.reason}”.` : ''}
                </span>
                {older && older.assessedOn !== version.assessedOn && (
                  <span className="hint">
                    Data: antes {formatDay(older.assessedOn)}, depois{' '}
                    {formatDay(version.assessedOn)}.
                  </span>
                )}
                {older &&
                  changes(older.data, version.data, UNITS).map((change) => (
                    <span className="hint" key={`${change.section}-${change.label}`}>
                      {change.label}: antes {change.before || 'não avaliado'}, depois{' '}
                      {change.after || 'não avaliado'}.
                    </span>
                  ))}
              </li>
            );
          })}
        </ul>
        <p className="hint">
          As versões anteriores ficam guardadas e também aparecem em Configurações › Logs.
        </p>
      </section>
    </div>
  );
}
