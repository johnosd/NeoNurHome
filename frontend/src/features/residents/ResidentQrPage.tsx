// QR do residente (006), fiel ao wireframe #qr com D2: sem o bloco de simulação; com
// "Imprimir etiqueta" (só QR + nome do residente + nome da casa) e "Baixar QR".

import { useEffect, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { ResidentsApiError, residentsApi } from './api';
import { ResidentHeader } from './ResidentProfilePage';
import type { ResidentView } from './types';

function LineIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function ResidentQrPage({
  residentId,
  institutionName,
  go,
}: {
  residentId: string;
  institutionName: string;
  go: (path: string) => void;
}) {
  const [resident, setResident] = useState<ResidentView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    residentsApi
      .get(residentId)
      .then(({ resident: view }) => alive && setResident(view))
      .catch((failure) => {
        if (!alive) return;
        setError(
          failure instanceof ResidentsApiError && failure.code === 'not-found'
            ? 'not-found'
            : 'Não foi possível abrir o QR.',
        );
      });
    return () => {
      alive = false;
    };
  }, [residentId]);

  if (error === 'not-found') {
    return (
      <>
        <h1 tabIndex={-1}>Residente não encontrado</h1>
        <AppLink to="/app/residentes" go={go} className="button button-primary">
          Buscar na lista de residentes
        </AppLink>
      </>
    );
  }
  if (error) return <p className="form-alert" role="alert">{error}</p>;
  if (!resident) return <p role="status">Carregando o QR…</p>;

  const image = residentsApi.qrUrl(resident.id);
  return (
    <div className="rs-page">
      <div className="rs-noprint">
        <ResidentHeader resident={resident} go={go} />
        <header className="rs-heading">
          <div>
            <h1 tabIndex={-1}>QR do residente</h1>
            <p className="access-lead">Leia com a câmera do celular para abrir a ficha deste residente.</p>
          </div>
          <AppLink to={`/app/residentes/${resident.id}`} go={go} className="button button-outline">
            ← Voltar ao perfil
          </AppLink>
        </header>
        <section className="rs-qr-panel">
          <div className="rs-qr-display">
            <span className="rs-eyebrow">Destino do código</span>
            <h2>{resident.name}</h2>
            <div className="rs-qr-frame">
              <img src={image} alt={`QR code para o perfil de ${resident.name}`} width="280" height="280" />
            </div>
          </div>
          <div className="rs-qr-explanation">
            <h2>Acesso pelo QR</h2>
            <ol className="rs-qr-steps">
              <li>
                <span className="rs-step-n" aria-hidden="true">1</span>
                <div>
                  <strong>Leitura do código</strong>
                  <p className="hint">O código aponta para o perfil deste residente.</p>
                </div>
              </li>
              <li>
                <span className="rs-step-n" aria-hidden="true">2</span>
                <div>
                  <strong>Login da equipe</strong>
                  <p className="hint">Se não houver sessão ativa, a tela de login é exibida.</p>
                </div>
              </li>
              <li>
                <span className="rs-step-n" aria-hidden="true">3</span>
                <div>
                  <strong>Retorno ao residente</strong>
                  <p className="hint">Após o login, o perfil de {resident.name} é aberto.</p>
                </div>
              </li>
            </ol>
            <div className="rs-heading-actions">
              <button type="button" className="button button-primary" onClick={() => window.print()}>
                <LineIcon d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" />
                Imprimir etiqueta
              </button>
              <a className="button button-outline" href={image} download="qr-residente.png">
                <LineIcon d="M12 3v12m-5-5 5 5 5-5M4 20h16" />
                Baixar QR
              </a>
            </div>
          </div>
        </section>
      </div>
      <div className="rs-label">
        <img src={image} alt="" />
        <strong>{resident.name}</strong>
        <span>{institutionName}</span>
      </div>
    </div>
  );
}
