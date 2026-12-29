import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicSiteConfiguration } from '../landing/types';
import { AccountsPage } from './AccountsPage';
import { AppLink, AppShell } from './AppShell';
import { takeTemporaryPassword } from './handoff';
import { HomePage } from './HomePage';
import { confirmLeave } from './leaveGuard';
import { LogsPage } from './LogsPage';
import {
  CATALOG_PATH,
  CARE_PATH,
  MATERIALS_ITEMS_PATH,
  MATERIALS_PATH,
  materialsOpen,
  REPORTS_PATH,
  ROUTINE_PATH,
  VARIABLES_PATH,
} from './menu';
import { ENTRY_MARK } from './LoginPage';
import { RoutinePage } from '../care/routine/RoutinePage';
import { ReportsPage } from '../reports/ReportsPage';
import { PasswordPage } from './PasswordPage';
import { AssignmentEditorPage } from '../care/assignments/AssignmentEditorPage';
import { ShiftsPage } from '../care/shifts/ShiftsPage';
import { AssessmentEditorPage } from '../residents/assessment/AssessmentEditorPage';
import { AssessmentViewPage } from '../residents/assessment/AssessmentViewPage';
import { CatalogPage } from '../care/CatalogPage';
import { GridPage } from '../medication/GridPage';
import { MaterialsPage } from '../supplies/MaterialsPage';
import { MedicationEditorPage } from '../medication/MedicationEditorPage';
import { VariablesPage } from '../care/variables/VariablesPage';
import { TemplateEditorPage } from '../care/TemplateEditorPage';
import { TemplateHistoryPage } from '../care/TemplateHistoryPage';
import { ResidentFormPage } from '../residents/ResidentFormPage';
import { ResidentProfilePage } from '../residents/ResidentProfilePage';
import { ResidentQrPage } from '../residents/ResidentQrPage';
import { ResidentsListPage } from '../residents/ResidentsListPage';
import { ResidentWizardPage } from '../residents/ResidentWizardPage';
import { ResidentsApiError, residentsApi } from '../residents/api';
import { useMobile } from '../residents/mobile';
import { VisibilityPage } from '../residents/VisibilityPage';
import { titleFor } from './routes';
import { useSession } from './useSession';
import '../../styles/tokens.css';
import '../../styles/landing.css';
import '../../styles/access.css';
import '../../styles/residents.css';

/** Roteamento por caminho da área interna (`/app/**`); o servidor já exige a sessão. */
export function AccessApp({ site }: { site: PublicSiteConfiguration }) {
  const { state, refresh } = useSession();
  const [path, setPath] = useState(window.location.pathname.replace(/\/+$/, '') || '/app');
  const [notice, setNotice] = useState<string | null>(null);
  // Senha temporária vinda da entrada (só memória): preenche "Senha atual" na troca obrigatória.
  const handed = useRef<string | null | undefined>(undefined);
  if (handed.current === undefined) handed.current = takeTemporaryPassword();

  const go = useCallback((to: string) => {
    window.history.pushState(null, '', to);
    // A tela é escolhida só pelo caminho; `?secao=` (008) fica no endereço para a edição ler.
    setPath(to.split(/[?#]/)[0].replace(/\/+$/, '') || '/app');
  }, []);
  // 008: no celular, o cadastro novo é o passo a passo. A escolha é feita ao abrir a rota: girar o
  // aparelho no meio não troca de tela nem perde a resposta (R-006).
  const mobile = useMobile();
  const wizardChoice = useRef<boolean | null>(null);
  if (path !== '/app/residentes/novo') wizardChoice.current = null;
  else if (wizardChoice.current === null) wizardChoice.current = mobile;

  const shownPath = useRef(path);
  shownPath.current = path;
  useEffect(() => {
    const onPop = () => {
      const next = window.location.pathname.replace(/\/+$/, '') || '/app';
      // Só âncora (ex.: "Ir para o conteúdo") não troca de tela nem descarta nada.
      if (next === shownPath.current) return;
      // Voltar do navegador com alterações não salvas: desistiu, o endereço volta.
      if (!confirmLeave()) window.history.pushState(null, '', shownPath.current);
      else setPath(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const mustChange = state.status === 'ready' && state.session.mustChangePassword;
  useEffect(() => {
    // Senha temporária: nenhuma outra tela até trocá-la (o servidor também bloqueia a API).
    if (mustChange && path !== '/app/senha') {
      window.history.replaceState(null, '', '/app/senha');
      setPath('/app/senha');
    }
  }, [mustChange, path]);

  const manager = state.status === 'ready' && state.session.role === 'gestor';
  useEffect(() => {
    // 009 (FR-004g): o endereço antigo do registro de acessos continua valendo.
    if (manager && !mustChange && path === '/app/acessos') {
      window.history.replaceState(null, '', '/app/logs?tipo=acessos');
      setPath('/app/logs');
    }
  }, [manager, mustChange, path]);

  // 006: residentes desligados (produção sem RESIDENTS_ENABLED) somem do menu e do início.
  const [residentsOn, setResidentsOn] = useState(true);
  // 009 (FR-005): sem residentes, "Perfis de acesso" sai do menu; pelo endereço, vai a Contas.
  useEffect(() => {
    if (manager && !residentsOn && path === '/app/equipe/visibilidade') {
      window.history.replaceState(null, '', '/app/equipe');
      setPath('/app/equipe');
    }
  }, [manager, residentsOn, path]);

  // 010: o módulo só existe quando o servidor o liga; a sessão sem `modules` vale "desligado".
  const careOn = state.status === 'ready' && state.session.modules?.care === true;
  // 017: a medicação vive sobre a Rotina; sem Cuidados ela não existe na tela.
  const medicationOn = careOn && state.status === 'ready' && state.session.modules?.medication === true;
  // 018: os materiais existem quando o servidor os liga; a tela de Materiais é de gestor e enfermeiro.
  const suppliesOn = state.status === 'ready' && state.session.modules?.supplies === true;
  // 019: o relatório é de gestor e enfermeiro e depende dos residentes.
  const reportsOn = state.status === 'ready' && state.session.modules?.reports === true;
  useEffect(() => {
    // `/app/cuidados` abre o catálogo (a primeira aba que existe).
    if (careOn && !mustChange && path === CARE_PATH) {
      window.history.replaceState(null, '', CATALOG_PATH);
      setPath(CATALOG_PATH);
    }
  }, [careOn, mustChange, path]);

  // 012 (D-010): o cuidador que acabou de entrar pelo login vai para a Rotina, uma vez só.
  const role = state.status === 'ready' ? state.session.role : null;
  useEffect(() => {
    if (state.status !== 'ready' || mustChange || path !== '/app') return;
    let marked = false;
    try {
      marked = window.sessionStorage.getItem(ENTRY_MARK) === '1';
      window.sessionStorage.removeItem(ENTRY_MARK);
    } catch {
      marked = false;
    }
    if (marked && careOn && role === 'cuidador') {
      window.history.replaceState(null, '', ROUTINE_PATH);
      setPath(ROUTINE_PATH);
    }
  }, [state.status, mustChange, path, careOn, role]);

  const title = titleFor(path);
  const residentsOff = useCallback(() => setResidentsOn(false), []);
  const ready = state.status === 'ready' && !state.session.mustChangePassword;
  useEffect(() => {
    // Na Visão geral é ela quem consulta (e avisa por `onUnavailable`): evita pedir duas vezes.
    if (!ready || shownPath.current === '/app') return;
    residentsApi.list().catch((error) => {
      if (error instanceof ResidentsApiError && error.code === 'residents-unavailable') {
        setResidentsOn(false);
      }
    });
  }, [ready]);
  useEffect(() => {
    document.title = `${title ?? 'Área da equipe'} — ${site.institution.name}`;
  }, [title, site.institution.name]);

  if (state.status === 'unavailable') {
    return (
      <main className="access-page">
        <div className="container status-page">
          <h1>Acesso da equipe</h1>
          <p role="status">
            O acesso da equipe ainda não está disponível. Tente mais tarde.
          </p>
          <a className="button button-primary" href="/">
            Voltar ao site
          </a>
        </div>
      </main>
    );
  }
  if (state.status === 'offline') {
    return (
      <main className="access-page">
        <div className="container status-page">
          <h1>Sem conexão</h1>
          <p role="status">Não foi possível falar com o servidor.</p>
          <button type="button" className="button button-primary" onClick={refresh}>
            Tentar novamente
          </button>
        </div>
      </main>
    );
  }
  if (state.status !== 'ready') {
    // Espera passageira: sem `main`, o conteúdo principal é o da tela que vem em seguida.
    return (
      <div className="access-page">
        <div className="container status-page">
          <p role="status">Verificando o acesso…</p>
        </div>
      </div>
    );
  }

  const { session } = state;
  let content: React.ReactNode;
  if (path === '/app') {
    content = (
      <HomePage
        profile={session.role}
        go={go}
        notice={notice}
        residents={residentsOn}
        careOn={careOn}
        onUnavailable={residentsOff}
      />
    );
  } else if (path === '/app/senha') {
    content = (
      <PasswordPage
        mandatory={session.mustChangePassword}
        initialCurrent={session.mustChangePassword ? (handed.current ?? '') : ''}
        onCancel={() => go('/app')}
        onChanged={async () => {
          setNotice('Senha alterada com sucesso.');
          await refresh();
          go('/app');
        }}
      />
    );
  } else if (path === '/app/equipe' && session.role === 'gestor') {
    content = (
      <AccountsPage session={session} go={go} residentsOn={residentsOn} careOn={careOn} />
    );
  } else if (path === '/app/equipe/visibilidade' && session.role === 'gestor') {
    content = <VisibilityPage go={go} careOn={careOn} />;
  } else if (path === '/app/equipe/plantoes' && session.role === 'gestor' && careOn) {
    content = <ShiftsPage go={go} residentsOn={residentsOn} />;
  } else if (path === '/app/residentes') {
    content = <ResidentsListPage go={go} onUnavailable={residentsOff} />;
  } else if (path === '/app/residentes/novo') {
    content = wizardChoice.current ? <ResidentWizardPage go={go} /> : <ResidentFormPage go={go} />;
  } else if (/^\/app\/residentes\/[^/]+\/editar$/.test(path)) {
    content = <ResidentFormPage key={path} residentId={path.split('/')[3]} go={go} />;
  } else if (/^\/app\/residentes\/[^/]+\/qr$/.test(path)) {
    content = (
      <ResidentQrPage
        key={path}
        residentId={path.split('/')[3]}
        institutionName={site.institution.name}
        go={go}
      />
    );
  } else if (/^\/app\/residentes\/[^/]+\/avaliacoes\/(nova|[^/]+\/corrigir)$/.test(path)) {
    // 020: nova avaliação (`…/avaliacoes/nova`) ou correção (`…/avaliacoes/<id>/corrigir`).
    const [, , , residentId, , which] = path.split('/');
    content = (
      <AssessmentEditorPage
        key={path}
        residentId={residentId}
        assessmentId={which === 'nova' ? undefined : which}
        go={go}
      />
    );
  } else if (/^\/app\/residentes\/[^/]+\/avaliacoes\/[^/]+$/.test(path)) {
    const [, , , residentId, , which] = path.split('/');
    content = (
      <AssessmentViewPage key={path} residentId={residentId} assessmentId={which} go={go} />
    );
  } else if (careOn && /^\/app\/residentes\/[^/]+\/cuidados\/[^/]+$/.test(path)) {
    // 011: associar (`…/cuidados/novo`) ou editar (`…/cuidados/<id>`) um cuidado do residente.
    const [, , , residentId, , which] = path.split('/');
    content = (
      <AssignmentEditorPage
        key={path}
        residentId={residentId}
        assignmentId={which === 'novo' ? undefined : which}
        go={go}
      />
    );
  } else if (medicationOn && /^\/app\/residentes\/[^/]+\/medicamentos\/grade$/.test(path)) {
    content = <GridPage key={path} residentId={path.split('/')[3]} go={go} />;
  } else if (medicationOn && /^\/app\/residentes\/[^/]+\/medicamentos\/[^/]+(\/trocar)?$/.test(path)) {
    // 017: cadastrar (`…/medicamentos/novo`), editar (`…/<mid>`) ou trocar a dose (`…/<mid>/trocar`).
    const [, , , residentId, , which, action] = path.split('/');
    content = (
      <MedicationEditorPage
        key={path}
        residentId={residentId}
        medicationId={which === 'novo' ? undefined : which}
        mode={which === 'novo' ? 'new' : action === 'trocar' ? 'replace' : 'edit'}
        go={go}
      />
    );
  } else if (/^\/app\/residentes\/[^/]+$/.test(path)) {
    content = (
      <ResidentProfilePage
        key={path}
        residentId={path.split('/')[3]}
        go={go}
        careOn={careOn}
        medicationOn={medicationOn}
        suppliesOn={suppliesOn}
        reportsOn={reportsOn && session.role !== 'cuidador'}
      />
    );
  } else if (reportsOn && path === REPORTS_PATH && session.role !== 'cuidador') {
    content = <ReportsPage key={path} />;
  } else if (careOn && path === ROUTINE_PATH) {
    content = <RoutinePage key={path} go={go} medicationOn={medicationOn} suppliesOn={suppliesOn} />;
  } else if (careOn && path === CARE_PATH) {
    content = null; // o efeito acima leva ao catálogo
  } else if (careOn && path === CATALOG_PATH) {
    content = <CatalogPage key={path} go={go} />;
  } else if (careOn && path === VARIABLES_PATH && session.role !== 'cuidador') {
    content = <VariablesPage key={path} go={go} />;
  } else if (careOn && path === `${CATALOG_PATH}/novo`) {
    const from = new URLSearchParams(window.location.search).get('de');
    content = (
      <TemplateEditorPage
        key={`${path}?${from ?? ''}`}
        mode="new"
        fromId={from}
        canEdit={session.role !== 'cuidador'}
        manager={session.role === 'gestor'}
        go={go}
      />
    );
  } else if (careOn && /^\/app\/cuidados\/catalogo\/[^/]+\/editar$/.test(path)) {
    content = (
      <TemplateEditorPage
        key={path}
        mode="edit"
        id={path.split('/')[4]}
        canEdit={session.role !== 'cuidador'}
        manager={session.role === 'gestor'}
        go={go}
      />
    );
  } else if (careOn && /^\/app\/cuidados\/catalogo\/[^/]+\/historico$/.test(path)) {
    content = <TemplateHistoryPage key={path} id={path.split('/')[4]} go={go} />;
  } else if (
    materialsOpen(session.role, suppliesOn) &&
    (path === MATERIALS_PATH || path === MATERIALS_ITEMS_PATH)
  ) {
    content = (
      <MaterialsPage key={path} view={path === MATERIALS_PATH ? 'closing' : 'items'} go={go} />
    );
  } else if (path === '/app/logs' && session.role === 'gestor') {
    content = (
      <LogsPage
        go={go}
        residentsOn={residentsOn}
        careOn={careOn}
        suppliesOn={suppliesOn}
        reportsOn={reportsOn}
      />
    );
  } else if (path === '/app/acessos' && session.role === 'gestor') {
    content = null; // o efeito acima leva a Logs filtrado por acessos (FR-004g)
  } else {
    content = (
      <>
        <h1 tabIndex={-1}>Página não encontrada</h1>
        <p>Esta tela não existe na área da equipe.</p>
        <AppLink to="/app" go={go} className="button button-primary">
          Ir para o início
        </AppLink>
      </>
    );
  }
  return (
    <AppShell
      site={site}
      session={session}
      path={path}
      go={go}
      limited={session.mustChangePassword}
      residentsOn={residentsOn}
      careOn={careOn}
      suppliesOn={suppliesOn}
      reportsOn={reportsOn}
    >
      {content}
    </AppShell>
  );
}
