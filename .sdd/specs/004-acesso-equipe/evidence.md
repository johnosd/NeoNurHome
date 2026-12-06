# Evidências: acesso da equipe por usuário e senha (004)

Data: 06/12/2026. Ambiente: Windows 11, Python 3.14.3, Node 22, PostgreSQL 17.12 em contêiner local, Chromium do Playwright, Docker 29. **Conclusão técnica local não é publicação, nem validação em nuvem, nem aceite do cliente.** Nada foi criado na nuvem, publicado, commitado nem enviado ao GitHub.

## 1. O que foi comprovado

Todos os comandos rodaram a partir de `J:\NeoNurHome` (PowerShell) e foram vistos passando na última execução do checklist (T042).

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Contratos travados 004 | `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_004_acesso_equipe.py --basetemp=.test-tmp/t042-c -q` | **5/5 verdes** (C1 a C5) |
| Integridade das travas | `node scripts/check-contract-tests.cjs --slug <001, 002, 003, 004>` | 001 3/5 · 002 4/5 · 003 5/5 · 004 5/5, todas íntegras |
| Backend **com** PostgreSQL | `$env:TEST_DATABASE_URL=…/neonur_test; .\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/t042-a -q -rs` | **269 passam**, 0 ignorados |
| Backend **sem** PostgreSQL | mesmo comando sem `TEST_DATABASE_URL` | 238 passam, **31 ignorados com motivo** (conformidade do store, migrações, bootstrap e gatilho). Isso **não** conta como aprovação desses casos; eles só valem na execução anterior |
| Lint e formato | `ruff check` e `ruff format --check backend scripts/deploy scripts/dev` | limpos (41 arquivos) |
| Frontend | `npm.cmd --prefix frontend run typecheck`, `run lint`, `test`, `run build` | tipos e lint limpos, **113 testes** em 16 arquivos (inclui os contratos 001 e 003), build ok |
| E2E da landing | `cd frontend; npm.cmd run test:e2e` | **51 passam** (390/768/1440; aviso antigo removido) |
| E2E de acesso | `cd frontend; npm.cmd run test:e2e:access` | **36 passam** (12 cenários × 390/768/1440), 0 falhas, 0 instáveis; resultado em `e2e-results.json` |
| Imagem | `docker build` → `neonurhome:004-final`, ID `sha256:a883e5cbb0a155397485f44d23eeaf665b2ff7d0cdc767fb4b61f9845b88ac8c` | usuário `10001` (não root), sem `uv`, Node, npm nem pytest |
| Smoke da imagem | `python scripts/smoke-image.py http://127.0.0.1:18881 sem-banco` e `com-banco` | aprovado nas duas situações (a segunda com o PostgreSQL local por `host.docker.internal`) |
| Login na imagem | `curl` com conta fictícia | `200` com cookie `__session` `HttpOnly; SameSite=lax; Path=/`; `me` 200; origem alheia 403; logout 204 e `me` 401; logs do contêiner sem URL, senha nem hash |
| Revisão de segurança (T041) | revisão do diff (SQL, sessão, CSRF, autorização, redirecionamento, XSS, dados expostos, criptografia, CI e scripts) | nenhuma vulnerabilidade de alta confiança |
| Scripts de nuvem | `provision.ps1 -Step sql` (padrão e `-DryRun`), `test_release_script.py` | etapa `sql` só mostra comandos sem `-Execute`; `release.sh` recusa banco com mínimo 0 antes de qualquer chamada |

Pontos específicos comprovados (testes entre parênteses):
- **Conformidade do store:** o mesmo conjunto roda contra o fake travado e contra o PostgreSQL real (21 casos), inclusive duas desativações simultâneas (uma vence) e falhas simultâneas sem passar do limite, repetidos sem instabilidade.
- **Migrações:** idempotência, checksum, falha que desfaz o arquivo, execução simultânea aplicando uma vez, partida recusada com esquema desatualizado (9 casos).
- **Registro de acessos:** o gatilho do banco recusa `UPDATE` e `DELETE`; a tela e o HTML não contêm senha, hash nem texto digitado (E2E de registro).
- **Sessão:** expiração por 30 min de inatividade e 12 h no total (C3), "voltar" depois de Sair sem tela interna, troca de conta no mesmo aparelho sem rastro, nada em `localStorage`/`sessionStorage`.
- **Interface:** capturas em `screenshots/` conferidas contra as maquetes B a F; sem rolagem horizontal em 390/768/1440; texto a 200% e teclado na entrada.
- **Sem banco:** `/entrar` mostra "acesso ainda não disponível", `/api/access/*` responde 503 e a landing e o `/healthz` seguem iguais.

## 2. Cobertura dos requisitos

| Resultado mensurável | Evidência |
| --- | --- |
| SC-001 falhas indistinguíveis | C2; E2E `FR-004`; testes de senha (verificador roda também para usuário inexistente) |
| SC-002 nada interno sem sessão | C1; `test_access_pages` (`/app` redireciona sem HTML); `/api/access/*` 401 |
| SC-003 tempo de entrada (30 s no celular, 2 min no primeiro acesso) | **Não medido com pessoas.** Os cenários automatizados de entrada e de primeiro acesso completos levam de 1 a 2 s cada; isso não substitui cronometragem humana |
| SC-004 gestor cria conta em até 2 min | **Não medido com pessoas** (o cenário automatizado de criação leva poucos segundos) |
| SC-005 efeito na próxima ação | C4; `test_access_manage`; E2E de gestão (a sessão cai na ação seguinte) |
| SC-006 Sair e expiração | C1 e C3; E2E de sessão |
| SC-007 registro completo e sem senha | C5; `test_access_audit`; E2E de registro |
| SC-008 recusa a quem não é gestor | C4; `test_access_manage`; E2E |
| SC-009 teclado, três larguras e 200% | E2E de acesso em 390/768/1440 |
| SC-010 landing preservada e custo | contratos 001 a 003 e E2E da landing verdes; custo recorrente: **nenhum recurso criado**; o custo futuro não foi verificado (ver §3) |

## 3. O que NÃO foi comprovado

Atualização de 06/12/2026, depois da criação do banco e da publicação da prévia: o cookie `__session` atravessando o Firebase Hosting, o login real e o CI remoto **passaram a estar comprovados** (§3.1). O que continua sem prova:

- **Preço do Cloud SQL e dos buckets:** não verificado em fonte oficial; só há estimativas de terceiros. O custo real deve ser medido no relatório de faturamento (o alerta de R$ 15, 75 e 150 está ativo).
- **Backup e restauração:** o backup automático do Cloud SQL está configurado (diário, 14 cópias, recuperação pontual de 7 dias), mas a **restauração nunca foi ensaiada** e o backup de arquivos ainda será redefinido (ADR-011).
- **Produção:** foi publicada em 06/12/2026 (ver §3.2). O que continua sem prova é o uso real: nenhuma conta de funcionário além do gestor `admin` foi criada, e o aceite do cliente sobre o acesso da equipe e a cronometragem com pessoas seguem pendentes.
- **Contas reais de funcionários:** nenhuma foi cadastrada nem usada como massa de teste; a prévia só tem a conta fictícia `gestor.demo`.
- **Aceite do cliente** e cronometragem com pessoas (SC-003 e SC-004).
- **Navegadores além do Chromium** e dispositivos físicos; o bfcache foi coberto por teste de unidade, não por aparelho real.
- **`release.yml`:** não repassa `CLOUDSQL_INSTANCE`, `DATABASE_URL_SECRET`, `ACCESS_ALLOWED_ORIGINS` e `MIN_INSTANCES`; é parte da publicação da produção.

### 3.1 Comprovado na nuvem em 06/12/2026 (prévia, conta fictícia)

- **CI remoto:** execução `47702939450` (commit `f398298`): frontend, contratos, migração do banco de teste, backend com PostgreSQL, E2E, smoke da imagem sem e com banco e a publicação da prévia passaram no GitHub.
- **Versão no ar:** `/api/public/version` devolveu o commit `f3982989ca7e80e4629e77ed1c0b083f17f08a0b`, igual ao enviado, e a imagem por digest.
- **Banco real:** Cloud SQL PostgreSQL 17 Enterprise (`db-f1-micro`, São Paulo); `/api/access/me` sem sessão respondeu `401` (e não `503`), ou seja, a prévia alcança o banco pelo soquete do Cloud SQL com o segredo do Secret Manager.
- **Login real:** `gestor.demo` entrou com `200` e `mustChangePassword: true`; `me` com o cookie `200`; logout `204` e `me` `401`; senha errada `401` genérico; origem alheia `403`. Conferido pelo `run.app`, pelo `web.app` e pelo **domínio oficial** `casaderepousobelotti.com.br`.
- **Cookie pelo Firebase Hosting:** o `Set-Cookie: __session` (`HttpOnly`, `Secure`, `SameSite=Lax`) passou pelo Hosting e foi aceito de volta (era o risco R-002 e a pendência da ADR-009).
- **Observação:** um `POST` sem corpo ao `run.app` responde `411` se o cliente não enviar `Content-Length: 0`; o navegador envia, e com o cabeçalho o logout devolveu `204`.

### 3.2 Produção publicada em 06/12/2026

- **Aceite do conteúdo:** registro `content/approvals/conferencia-2026-12-06.md` com `site-sha256` `b48ef108…16f4`. O comprovante é a **declaração do solicitante do projeto** de que o responsável da casa aprovou o conteúdo como está; não há documento externo anexado (decisão do usuário, registrada com essa ressalva).
- **Ensaio de restauração** (`infra/restore-drill.ps1`): backup sob demanda restaurado numa instância temporária; migrações e contas iguais às da origem e eventos iguais ou maiores; instância temporária e backup apagados.
- **Promoção:** workflow Release, execução `47707054259`: gate `ok` (avisos `measurement-disabled` e `access-unconfigured`), serviço `neonurhome` criado, `verify-release` ok, mesma imagem da prévia (`sha256:2ee111a9…5ea73`, commit `b0f8ecf`).
- **Serviço de produção:** mínimo 1 e máximo 2 instâncias, conta `run-prod`, Cloud SQL `neonurhome-db`, segredo `database-url`, cookie `Secure`, origens do domínio oficial, `web.app`, `firebaseapp.com` e `run.app`.
- **No ar:** landing indexável (sem `X-Robots-Tag`), canônico, `robots.txt` com `Allow: /` e sitemap `200`; `/entrar` com `noindex` e `no-store`; `/api/public/site` com `preview: false`; `/api/access/me` sem sessão devolve `401` (banco alcançado); a conta fictícia da prévia **não** existe na produção (bancos separados).
- **Login real em produção:** `admin` entrou (`200`, `mustChangePassword: true`), `me` `200`, logout `204`, `me` `401`; repetido pelo domínio oficial depois de apontá-lo (`login=200 me=200 logout=204`). A senha não foi trocada nesses testes.
- **Domínio:** o Hosting passou a encaminhar `casaderepousobelotti.com.br` ao serviço `neonurhome`; o `www` redireciona (301). O desvio R-015 terminou.

### 3.3 Validação da produção

Em 06/12/2026 o solicitante do projeto declarou a produção **validada** ("Validado"), depois de publicada (§3.2). É uma declaração dele; não há documento externo nem cronometragem com pessoas anexados, então o SC-003 e o SC-004 continuam sem medição. Conclusão técnica, publicação e validação ficam registradas como etapas separadas.

## 4. Desvios e decisões registradas

- **Maquetes aprovadas, com dois desvios pequenos:** o perfil aparece como "Gestor(a)", "Enfermeiro(a)" e "Cuidador(a)" (a maquete misturava "Enfermeira" e "Enfermeiro"); o ☰ do cabeçalho de 390 px não existe: o menu do cabeçalho aparece a partir de 768 px e, no celular, os atalhos de gestor ficam no corpo da página inicial.
- **Contrato de API:** acrescentados `invalid-name`, `password-too-long` e o corpo `422 {"error":"invalid-request"}` (o 422 padrão devolveria a senha digitada).
- **Windows:** o psycopg assíncrono exige `--loop app.loop:selector_loop_factory` com `DATABASE_URL` (R-015); a partida recusa com orientação clara se o loop não servir.
- **Gate de 002:** ganhou o aviso `access-unconfigured` (não bloqueia); o teste não travado `test_cli_prints_warning_codes_and_exits_zero` foi atualizado. Contratos 001, 002 e 003 permaneceram intactos.
- **Revogação ao trocar a própria senha:** as outras sessões da conta são encerradas (decisão do plano, registrada na ADR-010).

## 4.1 Ajustes pedidos depois do aceite técnico (06/12/2026)

- **Olho nos campos de senha** (entrada e troca de senha, três campos): botão com ícone que mostra e oculta o texto; nome acessível "Mostrar/Ocultar senha", "senha atual", "nova senha" e "confirmação da nova senha".
- **Senha atual já preenchida** na troca obrigatória: a senha temporária digitada na entrada segue **só em memória** (`handoff.ts`, sem `localStorage`, `sessionStorage`, URL nem cookie) para a tela de troca, sem recarregar a página; recarregar a página, entrar por outro caminho ou usar "Alterar senha" por vontade própria deixa o campo vazio. Coberto por testes de unidade e por E2E (valor preenchido, nada no armazenamento, nada na URL).
- **Equipe e registro paginados de 10, 30 ou 50** por página, com Anterior e Próxima e resumo ("Página 2 de 3 · 11 a 20 de 25"): a equipe pagina no navegador (a API devolve todas as contas) e ganhou o filtro **Estado** (todos, ativas, bloqueadas, desativadas, troca de senha pendente); o registro pagina por cursor (a API não informa o total, então mostra "Página N" e não "de M") e mantém os filtros de usuário e período. O botão "Carregar mais" da maquete F foi **substituído** pela paginação, a pedido do usuário.
- Não foi criado filtro por tipo de evento no registro: exigiria mudar o `AccessStore` (congelado pelo fake travado). Fica como possibilidade.

## 5. Decisões e riscos em aberto para o usuário

- **Retenção do registro de acessos (R-009):** indefinida. Hoje mantém tudo, sem expurgo; o gatilho impede apagar. Confirmar o prazo (LGPD) antes de dados reais.
- **Senha mínima de 6 caracteres (R-001):** risco aceito pelo usuário; revisar antes de haver dados de residentes.
- **Sem limite por IP (R-005):** o bloqueio por conta pode ser provocado por terceiros que conheçam um usuário (negação de serviço da conta); o gestor desbloqueia.
- **Passo operacional posterior** (só com autorização): `quickstart.md` §5.
