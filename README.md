# Casa de Repouso Belotti · NeoNurHome

Landing institucional e área da equipe em React/TypeScript/Vite, servidas por FastAPI. Frontend compilado e API compartilham uma imagem; o runtime não usa Node. O acesso da equipe (feature 004) usa PostgreSQL e é opcional na partida: sem `DATABASE_URL` a landing funciona como sempre. A área da equipe já tem residentes com foto, anexos e QR (006–008), menu e Logs (009), catálogo de cuidados (010), associação de cuidados ao residente (011) a Rotina do plantão (012–013) o painel de rotinas da Visão geral (014), as variáveis de cuidado (015), a medicação do residente (017) e os materiais (018); fotos e anexos ficam em buckets privados (ADR-011).

A **produção** está publicada em `https://casaderepousobelotti.com.br` (desde 06/12/2026; conteúdo atual aprovado pelo solicitante e publicado em 07/12/2026, commit `51fe00d`): landing e acesso da equipe (001–005). A **prévia** (`neonurhome-preview` e a execução local) segue como ambiente de validação, com `noindex` e contas e dados fictícios; em 23/12/2026 ela serve `80a8b44` (CI `51216435290`), com as features 006 a 015, 017 e 018, o perfil do residente no PC e as migrações `0002` a `0009`, que a produção ainda não tem. A aprovação do conteúdo pelo solicitante e a publicação não equivalem ao **aceite comercial do cliente**, que continua registrado à parte. “Acesso da equipe”, no rodapé, leva à entrada por usuário e senha (contas cadastradas pelo gestor); sem banco configurado ela informa que o acesso ainda não está disponível.

Conteúdo atualizado em 06/12/2026: textos curtos baseados no material da Belotti, três fotos dos ambientes e responsáveis identificados (Douglas Alexandre e Daiane Belotti). A foto coletiva foi dispensada pelo cliente; a foto de Daiane foi ligada ao card em 06/12/2026. Conferência institucional e publicação continuam separadas. Em 07/12/2026 (feature 005): novos textos dos serviços (moradia permanente, moradia temporária e Day Use), "Sobre" reescrito, horário 7:00–19:00, subtítulo do topo removido e tela de entrada em duas colunas. Esse conteúdo foi aprovado pelo solicitante e publicado em produção na mesma data, com o novo registro de aceite `content/approvals/conferencia-2026-12-07.md` ([ADR-007](.sdd/adr/ADR-007-publicacao-landing-previa-por-link.md), emenda de 07/12/2026).

## Executar localmente

Pré-requisitos: Node 22.12+ na linha 22 (ver `frontend/package.json`), Python 3.14 e uv 0.11.29. Docker somente para testar a imagem.

Na raiz, PowerShell:

```powershell
npm.cmd --prefix frontend ci
uv venv --python 3.14 .venv
uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock
npm.cmd --prefix frontend run build
$env:APP_STAGE='preview'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Abrir `http://127.0.0.1:8000`. Para hot reload, usar `--reload` no backend e `npm.cmd --prefix frontend run dev` em outro terminal; abrir `http://127.0.0.1:5173`. O proxy `/api` usa a porta 8000. Em Linux, usar `npm` e `.venv/bin/python`.

Para carregar o `.env` local, use `uv run --env-file .env .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000`. O arquivo não é carregado automaticamente pelo comando Python acima. Consulte o [guia de ambiente e credenciais](.docs/onboarding/ambiente-desenvolvimento.md) e o [modelo sem segredos](.env.example). A landing funciona sem banco. Firebase Authentication não é usado (ADR-010); fotos e anexos dos residentes usam o Firebase Storage / Cloud Storage (ADR-011, no lugar do R2) na nuvem e uma pasta local no desenvolvimento (ver "Residentes").

## Verificações

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 004-acesso-equipe   # repetir para 002, 003, 006 a 015 e 017 a 020 (005 não tem trava)
New-Item -ItemType Directory -Path .test-tmp -Force | Out-Null
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/readme-run
.\.venv\Scripts\python.exe -m ruff check backend scripts/deploy scripts/dev
.\.venv\Scripts\python.exe -m ruff format --check backend scripts/deploy scripts/dev
npm.cmd --prefix frontend run build
Set-Location frontend
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Use nome novo em `--basetemp` em execuções repetidas no Windows. Não editar contratos/fixtures travados. E2E usa Chromium local em 390/768/1440 px, inclusive zoom de texto de 200%, teclado e vídeo sintético. A navegação de teste para WhatsApp é interceptada; isso não comprova titularidade ou envio real.

## SEO e conversão (feature 003)

- **Preparado, não ativado.** O conteúdo tem `measurement: null`, sem IDs de GA4/Google Ads. O domínio já mostra a produção (desde 06/12/2026); a prévia continua com `noindex`.
- **CTAs:** botão de WhatsApp no cabeçalho, no topo e flutuante (mensagem pronta em `contact.whatsappMessage`); telefone clicável. O botão "Conversar pelo WhatsApp" da seção de contato e o H1 seguem os contratos da 001.
- **Medição ([ADR-008](.sdd/adr/ADR-008-medicao-conversao-consentimento-landing.md)):** só em produção com `site.measurement` e só após o "Aceitar" do visitante; um clique no WhatsApp gera um `whatsapp_click` (GA4) e uma conversão (Ads). A CSP só ganha domínios do Google nesse caso (`backend/app/csp.py`). A página `/privacidade` exige texto aprovado pela casa.
- **SEO no servidor:** `backend/app/seo.py` injeta no HTML o conteúdo principal, canônico, Open Graph, favicon e JSON-LD `LocalBusiness` (só produção). `robots.txt` e `sitemap.xml` são servidos pelo app; a prévia bloqueia tudo.
- **Verificação:** `cd frontend; npm.cmd run test:e2e:production` roda a produção **sintética** (porta 8766, IDs fictícios). Validação no Google real (Rich Results, Search Console, GA4) é pós-publicação: [quickstart](.sdd/specs/003-landing-seo-conversao/quickstart.md).
## Acesso da equipe (feature 004, [ADR-010](.sdd/adr/ADR-010-autenticao-prpria-por-usurio-senha.md))

Entrada por **usuário e senha** de contas criadas previamente pelo gestor, com autenticação própria no FastAPI e PostgreSQL (sem Firebase nem Google). Páginas `/entrar` e `/app/**`; API em `/api/access/*` ([contrato](.sdd/specs/004-acesso-equipe/contracts/access-api.md)). Sessão opaca no cookie `__session` (`HttpOnly`, `SameSite=Lax`; o único cookie que o Firebase Hosting repassa), expiração por 30 min de inatividade e 12 h no total, bloqueio de 5 falhas por 15 min, CSRF por `Origin` em lista (`ACCESS_ALLOWED_ORIGINS`), registro de acessos só de anexar. Código em `backend/app/access/` e `frontend/src/features/access/`.

Banco local descartável e primeiro gestor (dados **fictícios**; contas reais só depois do passo operacional em nuvem, com backup e restauração ensaiados):

```powershell
docker compose -f docker-compose.dev.yml up -d db          # PostgreSQL 17 em 127.0.0.1:55432
$env:PYTHONPATH='backend'
$env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'
.\.venv\Scripts\python.exe -m app.db.migrate                # aplica as migrações (nunca na partida do servidor)
.\.venv\Scripts\python.exe -m app.access.bootstrap create-manager --username dr.gestor --name "Gestor de Teste"   # senha pedida sem eco
$env:ACCESS_COOKIE_SECURE='false'; $env:ACCESS_ALLOWED_ORIGINS='http://127.0.0.1:8000'; $env:APP_STAGE='preview'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --loop app.loop:selector_loop_factory
```

No Windows, `--loop app.loop:selector_loop_factory` é obrigatório com `DATABASE_URL` (o psycopg assíncrono não roda no loop padrão); em Linux não é preciso. Variáveis `ACCESS_*` e `TEST_DATABASE_URL` estão em [.env.example](.env.example).

Testes extras: `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'` habilita a conformidade do store, as migrações e o bootstrap com PostgreSQL real (sem a variável eles são **ignorados com motivo**, e isso não conta como aprovação); `cd frontend; npm.cmd run test:e2e:access` roda o E2E de acesso (portas 8767 e 8768, banco `neonur_e2e`, contas fictícias). Contratos: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 004-acesso-equipe`.

**Estado em nuvem (atualizado em 07/12/2026):** a 004 foi entregue sem criar nada na nuvem; depois, com autorização do usuário, em 06/12/2026 foram criados o Cloud SQL `neonurhome-db` (Enterprise, `db-f1-micro`), os bancos `neonurhome` e `neonurhome_preview`, os segredos, a produção com mínimo 1 instância e o login real do gestor `admin` pelo domínio; o ensaio de restauração do banco foi feito. **Continuam pendentes:** contas reais da equipe, instância do banco maior (sem SLA no `db-f1-micro`), custo real medido, backup de arquivos (ADR-011) e revisão da senha mínima de 6 antes de dados reais de residentes ([quickstart §5](.sdd/specs/004-acesso-equipe/quickstart.md), [infra/README.md](infra/README.md)). `provision.ps1 -Step sql` mostra os comandos em dry-run por padrão e `release.sh` recusa publicar com banco e mínimo 0.

## Residentes (feature 006)

Cadastro completo do residente (5 seções do wireframe, só o nome obrigatório), foto, lista com busca, perfil, QR com etiqueta e retorno após o login, anexos privados (fotos da entrada, documentos e contratos, até 20 por seção), arquivar/reativar, histórico com valor anterior e **visibilidade por perfil**: o gestor oculta campos para enfermeiro e cuidador, que os veem como `***********` (o valor nunca sai do servidor). Gestor e enfermeiro cadastram e editam; o cuidador só consulta. Páginas `/app/residentes/**` e `/app/equipe/visibilidade`; API em `/api/residents/*` ([contrato](.sdd/specs/006-residentes-cadastro-qr/contracts/residents-api.md)). Código em `backend/app/residents/` e `frontend/src/features/residents/`.

- **Produção desligada:** o módulo só liga em produção com `RESIDENTS_ENABLED=true`, depois do backup de arquivos (ADR-011), do banco maior e da revisão da senha mínima. Até lá, só dados **fictícios** na prévia.
- **Migração `0002_residents`:** o servidor recusa partir com esquema antigo, **mesmo com o módulo desligado**. Aplicar no banco da prévia antes de qualquer push para `main` e no da produção antes de qualquer promoção (com autorização). Estado em 07/12/2026: aplicada na prévia, onde a 006 está publicada com dados fictícios; **não** aplicada na produção.
- **Arquivos:** `FILES_STORAGE=local` + `FILES_LOCAL_DIR` (fora de `frontend/dist`) no desenvolvimento e no E2E; `FILES_STORAGE=gcs` + `FILES_BUCKET` na nuvem (`provision.ps1 -Step preview-files`, dry-run sem `-Execute`).
- **QR:** aponta para a **primeira** origem de `ACCESS_ALLOWED_ORIGINS`; em produção ela deve ser o domínio oficial.
- **Testes:** `TEST_DATABASE_URL` habilita a conformidade do store com PostgreSQL; `cd frontend; npm.cmd run test:e2e:access` inclui `residents.spec.ts` (use `$env:E2E_ACCESS_PORT='8777'` se a porta 8767 estiver ocupada). Contratos: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 006-residentes-cadastro-qr`.

### Busca de endereço pelo CEP (feature 007)

Ao completar o CEP no endereço do residente ou de um responsável, o cadastro preenche logradouro, bairro, cidade e UF. O que veio do CEP fica bloqueado na tela (inclusive em cadastro salvo com CEP), até a pessoa tocar em "Corrigir endereço"; número e complemento são sempre livres. A busca nunca impede salvar: CEP inexistente ou serviço fora do ar viram um aviso e o preenchimento é manual. Só quem pode editar o endereço consulta ([contrato](.sdd/specs/007-busca-cep/contracts/cep-api.md)).

- **Provedor:** [ViaCEP](https://viacep.com.br) (gratuito, sem cadastro e sem garantia de disponibilidade), consultado **pelo servidor**. Sai do sistema somente o CEP; ele não vai para log nem para a URL da nossa API. Antes de dados reais, o aviso de privacidade precisa citar essa consulta.
- **`CEP_BASE_URL`:** opcional; padrão `https://viacep.com.br/ws`. `http://` só para `127.0.0.1`/`localhost`. Os testes usam um serviço falso (`scripts/dev/fake-cep.py`) e nunca o real.
- **Reserva paga (prevista, não contratada):** escrever em `backend/app/residents/` uma classe com `async lookup(cep) -> CepAddress | None` (`None` = CEP inexistente; `CepProviderError` = falha) e acrescentá-la depois do ViaCEP em `_cep` (`runtime.py`). A reserva só é chamada quando o anterior falha ou passa de 3 s. A chave vem do Secret Manager, nunca do repositório; nenhuma tela muda.

### Residentes no celular e percentual de preenchimento (feature 008)

Abaixo de 768 px de largura:
- **Lista:** busca numa linha, abas "Ativos (n)"/"Arquivados (n)", lista ou cards (a escolha fica guardada só no aparelho, em `localStorage`) e o botão redondo ＋ para quem pode cadastrar.
- **Cadastro novo:** passo a passo de 14 perguntas, com só o nome obrigatório. O residente é criado ao avançar do nome, e cada resposta seguinte é salva sozinha ao avançar.
- **Edição:** as mesmas seções em sanfona, com um único "Salvar".

No PC, a lista e o cadastro continuam como antes.

**Em todas as larguras:**
- A tela do residente começa por um cartão com foto, nome e QR. No topo ficam só "‹ Residentes", "Editar" e o menu ⋯ (histórico; arquivar, que pede confirmação, ou reativar).
- O percentual de preenchimento mostra o que falta, e cada seção tem o seu "Editar" (`/app/residentes/{id}/editar?secao=<seção>`).
- A lista mostra a etiqueta "Cadastro incompleto · n%".

O percentual é calculado no servidor (`backend/app/residents/completion.py`) sobre 25 itens que contam. "Cadastro incompleto" significa que falta algum dos 10 essenciais. Os itens que o perfil não vê entram só como quantidade, nunca pelo nome ou valor ([contrato](.sdd/specs/008-residentes-celular/contracts/residents-api-008.md)).

A feature não tem migração nem recurso de nuvem novo. Foi publicada na prévia em 08/12/2026 (commit `abcb39c`) e ainda não está na produção. O wireframe de referência foi atualizado para a V7 (`.docs/design-system/wireframes/`, com capturas em `capturas-v7/`).

**Testes:**
- O E2E `residents-mobile.spec.ts` cobre 390 px.
- Os testes de desenho do PC da 006/007 rodam a partir de 768 px.
- Contratos: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 008-residentes-celular`.

## Tela inicial, menu e Logs (feature 009)

A área da equipe (`/app/**`) tem uma moldura única ([protótipo aprovado](.docs/prototipos/tela-inicial/)):

- **PC e tablet (a partir de 768 px):** barra lateral (só ícones até 1199 px) com Visão geral, Residentes, Cuidados, Medicação, Materiais, Relatórios (Medicação acinzentada; Relatórios abre para gestor e enfermeiro e fica acinzentado para o cuidador; com os relatórios desligados, o item é "Histórico", acinzentado; Cuidados abre o catálogo quando o módulo está ligado; Materiais abre para gestor e enfermeiro quando os materiais estão ligados e fica acinzentado para o cuidador) e, para o gestor, Configurações; no rodapé, "Ver página institucional" e "Sair". No topo, o contexto da tela e o chip do perfil ("Alterar senha" e "Sair").
- **Celular:** topo compacto, barra inferior Painel · Residentes · Mais e a folha "Mais" (com o módulo de cuidados ligado, a barra vira Painel · Rotina · Mais e "Residentes" passa para a folha; ver a 012). A barra some no cadastro novo, na edição e na troca de senha.
- **Visão geral (`/app`):** cadastrar e localizar residentes e o total de ativos, sem nenhum dado de residente. Com o módulo de cuidados ligado (014), a tela vira o painel "Rotinas" (Feitas, Abertas, Em atraso e Não realizadas, um gráfico por hora, filtro Hoje | Ontem, atualização a cada minuto; só contagens, vindas de `GET /api/care/routine/summary`) e o "Localizar residente" sai dela (a busca fica em Residentes).
- **Configurações:** Contas (`/app/equipe`), Perfis de acesso (`/app/equipe/visibilidade`) e Logs (`/app/logs`). `/app/acessos` leva a Logs filtrado por acessos.
- **Logs:** `GET /api/logs` ([contrato](.sdd/specs/009-tela-inicial-menu/contracts/logs-api.md)), só para o gestor e só leitura: junta o registro de acessos e o histórico de todos os residentes, com filtros e 50 eventos por página. Código em `backend/app/logs/`.

Com o módulo de residentes desligado (produção), "Residentes" e "Perfis de acesso" somem do menu, a Visão geral mostra só um aviso e Logs traz só os acessos. A feature não tem migração, dependência nem recurso de nuvem novo. Foi publicada na prévia em 08/12/2026 (commit `496bb4d`) e ainda não está na produção. O wireframe de referência está na V8 (`.docs/design-system/wireframes/`, capturas em `capturas-v8/`), que mantém o painel anterior como "Painel com cuidados (futuro)". A V8 vale só para as telas alteradas; as dos módulos ainda não desenvolvidos continuam como antes.

**Testes:** `shell.spec.ts` em `test:e2e:access` (390/768/1440, e 320/1024 com texto a 200%). Contratos: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 009-tela-inicial-menu`.

## Catálogo de cuidados (feature 010)

O menu **Cuidados** abre direto o catálogo de modelos de cuidado (`/app/cuidados/catalogo`; desde a 011 sem a barra de abas, e cada modelo mostra "usado por N residentes") ([protótipos aprovados](.docs/prototipos/catalogo-cuidados-lista/), wireframe de referência `wireframes-casa-belotti-v9.html`):

- **Modelos prontos:** 10 modelos (Sinais vitais, Glicemia, Controle diário etc.), gravados uma vez por banco no primeiro acesso, de autoria "Sistema". As faixas são exemplos a validar com a equipe.
- **Lista:** linhas expansíveis (fechada, só o título), busca sem acento, Disponíveis/Indisponíveis e paginação de 10, 30 ou 50 por página. Gestor e enfermeiro criam, editam, duplicam, desativam, reativam e excluem; o cuidador só consulta (o servidor recusa o resto).
- **Editor:** 8 tipos de resposta, faixa de referência informativa, alternativas, grupos, prévia que nunca grava e reordenar por arrastar ou Subir/Descer. Cada salvamento com mudança cria uma versão e guarda a anterior; o histórico mostra o que mudou.
- **Auditoria:** Configurações › Logs ganha o filtro "Cuidados" (só o gestor).
- **Módulo:** `CARE_ENABLED` liga e desliga (ligado na prévia, desligado na produção por padrão). Exige a migração `0003_care` (`python -m app.db.migrate`); a partida recusa banco desatualizado mesmo com o módulo desligado. Está publicada só na prévia (09/12/2026, commit `9b29d9d`); a produção ainda não tem a `0002` nem a `0003`.

**Testes:** contratos `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 010-catalogo-cuidados` (5 pytest), `care-*.test.ts(x)` no Vitest e `care.spec.ts`, `care-catalog.spec.ts` e `care-editor.spec.ts` em `test:e2e:access`.

### Cuidados do residente (feature 011)

O perfil do residente ganha as abas **Cadastro | Cuidados** (abre em Cadastro; [protótipos aprovados](.docs/prototipos/cuidados-residente/)):

- **Associar:** gestor e enfermeiro escolhem um modelo disponível que o residente ainda não tem (um por residente, sem lote), com início, término opcional, observações e de 1 a 10 **agendamentos**: todos os dias, dias da semana, dias do mês (29 a 31 valem no último dia em mês curto) ou data única, cada um com até 12 horários exatos.
- **Conferir:** resumo em frase, próximos 5 horários (fuso de São Paulo) e aviso quando dois agendamentos caem no mesmo horário (conta uma vez).
- **Ciclo de vida:** editar (vale daqui para frente), pausar com retomada opcional, retomar, encerrar, reabrir, excluir. A associação fica na versão do modelo em que foi feita; "Atualizar para a versão N" é uma ação explícita.
- **Quem faz:** todos os perfis veem; o cuidador não altera (o servidor recusa antes de ler o pedido). Residente arquivado: só leitura.
- **Catálogo e Logs:** "usado por N residentes", exclusão de modelo usado recusada (orienta desativar) e os eventos `assignment_*` em Configurações › Logs, com o residente.
- **Banco:** migração `0004_care_assignments` (`python -m app.db.migrate`); a partida recusa banco sem ela. Publicada só na prévia (09/12/2026, commit `30c9404`); a produção ainda não tem a `0002`, a `0003` nem a `0004`.

**Testes:** contratos `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 011-associacao-cuidados` (5 pytest), `test_care_schedule.py` e `care-schedule.test.ts` com a mesma fixture `backend/tests/fixtures/schedule_cases_011.json`, conformidade fake × PostgreSQL, `care-assignments.test.tsx` e `care-assignments.spec.ts` em `test:e2e:access`.

### Rotina (feature 012)

Item **Rotina** no menu e na barra do celular (só com o módulo de cuidados ligado; o cuidador que entra pelo login cai direto nela; no celular a barra fica Painel · Rotina · Mais, e "Residentes" passa para a folha "Mais") ([protótipo aprovado](.docs/prototipos/rotina/)):

- **Dia por horário:** as tarefas nascem das associações da 011 sem job agendado (geração na primeira leitura ou mudança; só ontem e hoje são recuperados, os dias anteriores ficam "Rotina não gerada"). Data, filtros por residente e situação, contadores e previsão dos próximos dias só para leitura.
- **Atendimento:** Iniciar reserva o horário **só enquanto o popup está aberto** (desde 10/12/2026): fechar de qualquer jeito (X, Esc, clicar fora) ou sair da página libera na hora, e o rascunho fica só na memória da página; a expiração de 15 min sem atividade continua para quem perde a conexão. Concluir grava o formulário do modelo com o alerta de faixa ao lado do campo; Não realizado com motivo; Corrigir com histórico; registro até o fim do dia seguinte ("registrado depois"). O popup mostra as observações da associação.
- **Celular (abaixo de 768 px):** tela própria ("Rotina do dia"): data em linha, resumo em cartão, filtros numa folha, linhas compactas por Manhã/Tarde/Noite com horário, situação, cuidado, residente e foto; tocar abre as ações da linha. O atendimento vira uma folha que sobe de baixo ([protótipos](.docs/prototipos/rotina-celular-v2/)). No PC, situação, alerta e "Pontual" são bolinhas com ícone e dica.
- **Mudanças:** editar, pausar, encerrar ou excluir uma associação, ou arquivar o residente, mexe só nas pendentes futuras.
- **Pausa geral** (só o gestor) e **atividade pontual** (todos: agora ou mais tarde, do catálogo ou Atividade livre).
- **Registros** de cada residente na aba Cuidados do perfil e os eventos `task_*`/`routine_*` em Configurações › Logs.
- **Banco:** migração `0005_care_tasks`; a partida recusa banco sem ela. Aplicada no banco da prévia em 10/12/2026 (com autorização); a produção ainda não tem a `0002` a `0005`.

**Variáveis de cuidado (feature 015):** catálogo central (Temperatura, Pressão sistólica, Glicemia…) que os formulários de cuidado reutilizam. O gestor cria, edita, desativa e liga campos livres a variáveis; o enfermeiro escolhe; o cuidador não vê. Nome, unidade, faixa e alternativas vêm sempre da variável, sem criar versão do cuidado. Ao concluir ou corrigir um atendimento, cada valor vira uma linha em `care_observations`; para consultas, use a visão SQL `care_observation_series` (exemplos em `.sdd/specs/015-variaveis-cuidado/logic/observations.md` §5). Nenhuma tela nem rota mostra observações nesta etapa: os relatórios são a etapa 2. Migração `0007_care_variables` (a partida recusa banco sem ela; aplicada no banco da prévia em 11/12/2026, com autorização; a produção ainda não tem a `0002` a `0007`). Protótipo aprovado: `.docs/prototipos/variaveis-cuidado/`. Contratos: `check-contract-tests.ps1 -Slug 015-variaveis-cuidado` (5 pytest).

**Medicação (feature 017):** aba "Medicamentos" no perfil do residente, ao lado de Cadastro e Cuidados, visível aos três perfis (só gestor e enfermeiro cadastram). Uma lista de medicamentos em uso (horário fixo ou "se necessário"), receitas opcionais com foto ou PDF (criadas pelo botão "Nova receita" do cadastro do medicamento), troca de dose (encerra o antigo na véspera e cria o novo), encerrar e ligar ou desligar o agendamento na Rotina. Cada horário vira uma dose na Rotina ("Administrou? Sim/Não", observação obrigatória no "Não"); a via decide quem registra (cuidador: oral e tópica por padrão, `MEDICATION_CAREGIVER_ROUTES`); o "se necessário" se registra pela aba; a correção vale até o fim do dia seguinte. Há ainda a grade do mês por residente, as doses no painel da Visão geral e o filtro "Tipo" na Rotina. O sistema registra o que a casa informa: não calcula, recomenda nem alerta. Ligado na prévia e desligado em produção (`MEDICATION_ENABLED`). Migração `0008_medication` (a partida recusa banco sem ela; aplicada na prévia em 12/12/2026, com autorização; a produção ainda não tem a `0002` a `0008`). Protótipo aprovado: `.docs/prototipos/medicacao/`. Contratos: `check-contract-tests.ps1 -Slug 017-medicacao-residente` (5 pytest); E2E `medication.spec.ts`.

**Materiais (feature 018):** fraldas e outros materiais usados com cada residente, com o custo da casa. Menu "Materiais" (gestor e enfermeiro): "Cadastro" (nome, código opcional para um ERP, categoria, unidade, preço; reajuste com histórico; disponível ou não) e "Fechamento do mês" (por residente e material, manhã, tarde e noite, em quantidade e valor pelo preço do dia de cada uso, com filtros e dia a dia; é consulta, não fecha o mês). No perfil do residente, o botão "Registrar material" (já com o material da última troca) e a aba "Materiais" com os usos do mês; a Rotina tem o mesmo atalho com a escolha do residente. O cuidador registra e corrige os próprios usos até o fim do dia seguinte e nunca vê preço nem valor. Tudo fica nos Logs (tipo "Materiais"). Ligado na prévia e desligado em produção (`SUPPLIES_ENABLED`). Migração `0009_supplies` (a partida recusa banco sem ela). Protótipo aprovado: `.docs/prototipos/insumos/`. Contratos: `check-contract-tests.ps1 -Slug 018-insumos-fechamento-mensal` (5 pytest); E2E `supplies.spec.ts`.

**Relatório do residente (feature 019):** aba "Relatório" no perfil e menu "Relatórios" (gestor e enfermeiro). Período de até 93 dias (Hoje, Ontem, 7 dias, Este mês, Mês passado ou um plantão), blocos à escolha (destaques, medições, cuidados, medicamentos e materiais), prévia na tela e o mesmo conteúdo em PDF A4, gerado na hora e não guardado. Sem valores em reais nem dados da ficha. Cada PDF fica nos Logs. Ligado na prévia e desligado em produção (`REPORTS_ENABLED`). Migração `0011_reports` (a partida recusa banco sem ela). Protótipo aprovado (dados fictícios): `.docs/prototipos/relatorio-residente/`. Contratos: `check-contract-tests.ps1 -Slug 019-historico-pdf-residente` (5 pytest); E2E `reports.spec.ts`.

**Complementos de registro (feature 020):** dose aplicada em medicamento de dose variável e motivo ao marcar dose não dada; número de prontuário automático; registro profissional (COREN e outros) nas contas; avaliação de enfermagem datada no perfil do residente, com comparação com a anterior; plantões da casa (Configurações, só o gestor), que agrupam a Rotina. Publicada na prévia em 29/12/2026, com a migração `0010`; produção não.

**Perfil e lista de residentes no PC (ajuste de 22/12/2026):** com abas, o cartão do residente ocupa a largura toda e traz atalhos só de ícone (editar, associar cuidado, cadastrar medicamento, registrar material; só os que o perfil pode e dos módulos ligados). O cadastro mostra as seções empilhadas e o histórico de alterações é paginado (10, 30 ou 50). A foto é enquadrada antes de enviar. A lista no PC tem modo Lista (tabela) ou Cards, com a escolha guardada no aparelho (padrão: cards no PC, lista no celular). No celular, cada tela tem uma única bolinha "+" para criar. Protótipo: `.docs/prototipos/perfil-residente-pc/`.

**Observação por horário (feature 013):** no popup do atendimento, gestor e enfermeiro editam ou adicionam uma observação que vale só para aquele horário e substitui a da associação ali (antes de concluir, hoje e ontem). O cuidador só lê. Cada mudança fica nos Logs com o texto anterior e o novo, e o registro concluído guarda a orientação que valia. Migração `0006_care_task_notes` (a partida recusa banco sem ela; aplicada no banco da prévia em 10/12/2026, com autorização; a produção ainda não tem a `0002` a `0006`). Protótipo aprovado: `.docs/prototipos/rotina-compacta/`. Contratos: `check-contract-tests.ps1 -Slug 013-observacao-por-horario` (5 pytest); conformidade e rotas em `test_care_task_notes.py`.

**Testes:** contratos `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 012-rotina-cuidados` (5 pytest), `test_care_record.py` e `care-record.test.ts` com a fixture `backend/tests/fixtures/record_cases_012.json`, conformidade fake × PostgreSQL (`test_care_task_store_conformance.py`, `test_care_routine_pause.py`, `test_care_adhoc.py`), `care-routine.test.tsx` e `care-routine.spec.ts` em `test:e2e:access`.

## O que falta para a entrega contratada

Detalhado em [`.planning/backlog.md`](.planning/backlog.md) → "Próximas entregas" (último retrato do roadmap: [`.docs/roadmap-2026-12-22.md`](.docs/roadmap-2026-12-22.md)):

1. **Fechar o relatório do residente (feature 019):** convergida em 30/12/2026; falta publicar na prévia as últimas correções, cronometrar num celular real e ter a aprovação do cliente antes da produção.
2. **Prontidão para dados reais e produção:** backup diário de fotos e arquivos com restauração ensaiada, banco maior, revisão da senha mínima, contas reais e as migrações `0002` a `0011` na produção, com os módulos ligados (`RESIDENTS_ENABLED`, `CARE_ENABLED`, `MEDICATION_ENABLED`, `SUPPLIES_ENABLED`, `REPORTS_ENABLED`). Cada passo na nuvem só com autorização.
3. **Confirmações com o cliente:** valor dos materiais como custo interno da casa (018) e modelo do PDF (019).
4. **Validações manuais em aparelho real:** medições por uma pessoa da 017 (T051) e da 018 (SC-001) e as conferências pendentes de 008, 009 e 012.

A feature 016 (horários de acesso por usuário) está adiada por decisão do usuário.

## Imagem única

```powershell
docker build -t neonurhome:001-landing .
docker run --rm -p 127.0.0.1:18881:8080 -e APP_STAGE=preview neonurhome:001-landing
```

Em outro terminal: `python scripts/smoke-image.py http://127.0.0.1:18881` (a porta 18880 está ocupada por outro contêiner nesta máquina). A imagem usa UID 10001, respeita `PORT` e instala apenas dependências de runtime com `uv pip sync --require-hashes`. O binário uv é montado somente durante o build. Imagens base e uv são fixados por digest. O deploy na nuvem é tratado na seção abaixo.

## Deploy no Cloud Run (feature 002)

- **Prévia:** cada push em `main` que passa no CI publica **a mesma imagem testada** no serviço `neonurhome-preview` (projeto `app-casa-repouso`, São Paulo), identificada por digest, e a verifica com `scripts/deploy/verify_release.py`. O link não é divulgado, não exige login e responde com `X-Robots-Tag: noindex` ([ADR-007](.sdd/adr/ADR-007-publicacao-landing-previa-por-link.md)). A versão servida aparece em `/api/public/version`.
- **Produção:** o workflow manual **Release** (`action=promote`, `target=production`) promove o digest servido pela prévia. Ele roda o gate dentro da imagem (`python -m app.release_gate`), implanta sem tráfego, verifica e só então troca o tráfego. Sem perfil de produção com aceite vinculado (`site-sha256`), a promoção é recusada antes de qualquer implantação. `action=rollback` volta à revisão anterior. `target=rehearsal` ensaia em um serviço temporário.
- **Provisionamento:** `scripts/deploy/provision.ps1 -Step <apis|registry|identities|federation|preview-service|budget> [-DryRun]`, idempotente, com projeto e região explícitos. Cada etapa só roda com autorização. O GitHub autentica por federação de identidade, sem chaves.
- **Domínio:** `casaderepousobelotti.com.br` (o www redireciona) entra pelo Firebase Hosting, que encaminha tudo ao serviço de produção `neonurhome`; o mapeamento direto do Cloud Run não existe em São Paulo ([ADR-009](.sdd/adr/ADR-009-dominio-proprio-via-firebase-hosting.md)). `provision.ps1 -Step domain` mostra os registros DNS e o estado do certificado. `-Step hosting` aponta o domínio para a produção depois da primeira promoção. **Desde 06/12/2026 o domínio mostra a produção** (o desvio temporário R-015, que apontava para a prévia, acabou); a prévia segue no endereço `run.app` do serviço `neonurhome-preview`.
- **Limites:** no Cloud Run, `/healthz` é reservado pelo frontend do Google; a verificação remota usa `/api/public/version`. A produção usa mínimo 1 instância (acesso da equipe, ADR-007) e já está publicada (06/12/2026, imagem promovida da prévia, conteúdo aprovado, banco `neonurhome` no Cloud SQL); a prévia usa mínimo 0. O alerta de orçamento (R$ 15, R$ 75 e R$ 150, etapa `budget`) foi criado em 06/12/2026 com a conta do cliente e só avisa, não corta a cobrança ([infra/README.md](infra/README.md)). Detalhes em [.sdd/specs/002-deploy-landing](.sdd/specs/002-deploy-landing/quickstart.md).

## Configuração e publicação

`APP_STAGE` aceita `preview` (padrão) ou `production`. `PUBLIC_SITE_CONFIG` seleciona o JSON; `STATIC_DIR` seleciona o build. A API expõe somente campos públicos em `/api/public/site`; arquivos internos e aprovação ficam fora dos mounts públicos. O conteúdo é lido uma vez no startup; alterações exigem reinício/nova versão candidata.

Produção incompleta recusa o startup. O perfil de exemplo é reprovado por padrão. Siga [a conferência de conteúdo](content/approvals/README.md) e execute `npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json` somente após preparar os materiais reais. Aprovação automática de estrutura não comprova aceite humano. Operação remota depende de contas do cliente, orçamento e autorização separados.

## Infraestrutura de nuvem

A infraestrutura do projeto do cliente (Cloud Run, Artifact Registry, identidades, federação do GitHub, Cloud SQL e segredos) é descrita em código: [`infra/up.ps1`](infra/up.ps1) sobe tudo do zero na ordem certa (dry-run por padrão; `-Execute` cria, com autorização e a conta do cliente) e [`infra/README.md`](infra/README.md) é o roteiro, com custos, passos manuais e o registro do que já foi criado.

## Referências

- [Feature, plano e tarefas](.sdd/specs/001-landing-institucional/spec.md), [quickstart](.sdd/specs/001-landing-institucional/quickstart.md) e [evidências](.sdd/specs/001-landing-institucional/evidence.md).
- [ADRs](.sdd/adr/), [arquitetura](.docs/arquitetura/arquitetura-referencia.md), [design system](.docs/design-system/design-system-belotti-responsivo.html) e [guia do repositório](AGENTS.md).
- `scripts/prepare-brand-assets.py` reproduz fontes/logos otimizados a partir do kit local; veja `assets-provenance.json` na pasta da feature e licenças em `frontend/public/fonts/OFL.txt`.
