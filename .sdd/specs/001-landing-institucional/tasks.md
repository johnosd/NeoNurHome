# Tasks: Landing institucional da Casa Belotti

## Path Conventions

Raiz: `J:\NeoNurHome`. `frontend/` já contém runner, tipos, stubs e contratos. `scripts/check-contract-tests.cjs` e a constitution foram criados no planejamento. `backend/`, `content/`, Dockerfile e workflows são alvos novos explicitamente planejados, não componentes existentes encontrados. Não editar testes/fixtures travados. Referências de FR/SC seguem a matriz do plano.

## Phase 1 - Fundação pública e liberação segura de conteúdo

### Goal

Preparar execução local, configuração pública restrita e recusa de publicação incompleta, como fundação da US1/P1.

### Contrato da fase

C03: `FR-017 Constitution I/III: conteúdo sem aprovação não pode ser publicado`.

`npm.cmd --prefix frontend run test:contract -- -t C03` deve passar; C01/C02 podem permanecer vermelhos até Phase 2. Filtrar aqui é apenas acompanhamento incremental; a validação final exige todos os casos. Conferir a trava pelo wrapper PowerShell.

### Implementation

- [X] T001 [US1] Criar `backend/pyproject.toml`, `backend/app/__init__.py`, ambiente `.venv/` e dependências Python fixadas; gerar `backend/requirements.lock` e `backend/requirements-dev.lock` com hashes via uv conforme quickstart. Consumir o lock dev localmente/CI e somente runtime na imagem. Configurar pytest `pythonpath = ["."]` e Ruff no manifesto. Criar `frontend/index.html` e `frontend/src/main.tsx` mínimos para compilar/carregar a configuração. Manter lint Biome e demais comandos frontend; verificar instalação Python sem iniciar SQL, R2 ou Firebase.
- [X] T002 [US1] Implementar `getPublicationIssues` em `frontend/src/features/landing/publication.ts`, criar `frontend/scripts/check-publication.mjs` e script `publication:check` no package. Criar `content/belotti.preview.json` com pendências explícitas; seguir `logic/publicacao.md`, sem dados sintéticos dos contratos no perfil da casa. → contrato: C03; FR-005/016/017.
- [X] T003 [US1] Implementar `backend/app/main.py` e `backend/app/public_site.py` para configuração validada, estágio do servidor, projeção fechada, metadados escapados, rotas de API/health e estáticos. Respeitar `contracts/public-site.md` e `data-model.md`, com recusa de startup produtivo incompleto. → contrato: C03 como regra espelhada; FR-001/017/018/019, SC-001.

### Tests

- [X] T004 [US1] Criar `backend/tests/test_public_site.py` com integração local: resposta sem aprovação/segredos, modo derivado, recusa produtiva, build ausente, 404 de API/arquivo e escape de conteúdo. Não substituir por inspeção estática de código.
- [X] T005 [US1] Criar `frontend/tests/unit/publication.test.ts` para candidato válido, contato inválido, campos/mídia ausentes e caminhos inseguros, complementando C03 sem duplicá-lo. Incluir em `frontend/scripts/check-publication.mjs` prova de saída não zero para arquivo/configuração/asset inválido; FR-011/017.

### Critério de Conclusão

`npm.cmd --prefix frontend run test:contract -- -t C03` → 1 caso verde, trava íntegra; unidades de publicação e integração Python verdes; typecheck e build mínimo passam. Preview funciona sem banco; produção não inicia com configuração incompleta. Registrar que os outros contratos continuam pendentes, se for o caso.

### Registro da Fase

Status: Concluída em 04/12/2026.
Feito: T001–T005; locks, configuração/API pública, snapshot, projeção, escape, recusa de produção e CLI.
Contrato: `npm.cmd --prefix frontend run test:contract -- -t C03` → 1/1 verde; wrapper `check-contract-tests.ps1` → trava íntegra.
Testes executados: pytest → 17 verdes; `npm.cmd --prefix frontend test -- tests/unit/publication.test.ts` → 4 verdes; typecheck, lint, build, Ruff check/format verdes. Iterações corrigiram diretório temporário local e incompatibilidade OpenTelemetry 1.46; sem editar contratos.
Pendências: C01/C02 aguardam Phase 2; depreciação não bloqueante HTTPX no TestClient. Nenhum provedor remoto testado.

## Phase 2 - Conhecer a instituição e iniciar contato (US1/P1)

### Goal

Entregar a landing pública completa com apresentação, contato e mídia resiliente, sem autenticação.

### Contrato da fase

C01 apresentação/navegação/WhatsApp e C02 prévia sem contato, preservando C03 da Phase 1. Comando: `npm.cmd --prefix frontend run test:contract`.

### Implementation

- [X] T006 [US1] Implementar `frontend/src/features/landing/LandingPage.tsx` e `frontend/src/styles/{tokens.css,landing.css}` com apresentação, seções `#a-casa`, `#estrutura`, `#equipe`, `#contato`, cabeçalho/rodapé e navegação. Expor nome/configuração por props, aplicar identidade e evitar títulos escondidos por header fixo. Rótulos acessíveis travados: link “Contato” e contato “Conversar pelo WhatsApp”. → contrato: C01; FR-001/002/003/004/005/014/015/016/019, SC-001/002/004.
- [X] T007 [P] [US1] Criar `frontend/src/features/landing/ContactSection.tsx` com dados oficiais configuráveis e link WhatsApp apenas para dígitos sintaticamente válidos; ausência/invalidez mostra “Contato em preparação”. Exibir número consultável e não simular envio. → contratos: C01/C02; FR-009/010/011/020, SC-003.
- [X] T008 [P] [US1] Criar `frontend/src/features/landing/HeroMedia.tsx` e integrar galeria/equipe no `LandingPage.tsx`: capa antes de vídeo, pausa acessível, sem som, repetição, reduced motion e fallback de falha. Indicar mídia pendente na prévia; sem seletor de cenas ou stock apresentado como foto real. FR-006/007/008, SC-006.
- [X] T009 [US1] Preparar assets em `frontend/public/{brand,fonts,media}/` a partir do kit e fontes incorporadas às referências; preservar licenças em `frontend/public/fonts/OFL.txt`. Dimensões/formatos adequados e uso dos tokens; não copiar megabytes de base64 para componentes ou adicionar dados privados. FR-002/015.

### Tests

- [X] T010 [US1] Criar `frontend/tests/unit/hero-media.test.tsx` para erro de mídia, reduced motion e pausa, e complementar `frontend/tests/unit/contact-section.test.tsx` com número malformado e número consultável. Não repetir C01/C02 nem testar detalhes internos/CSS; FR-007/008/020.

### Critério de Conclusão

`npm.cmd --prefix frontend run test:contract` → 3/3 verdes e trava íntegra, com testes complementares, typecheck e build verdes. A página tem valor como apresentação pública sem login real; a versão com pendências segue identificada como prévia. Navegação/contato continuam utilizáveis sem vídeo.

### Registro da Fase

Status: Concluída em 04/12/2026.
Feito: T006–T010; landing, navegação, contato, mídia/fallback, fontes e logos locais otimizados, licenças e proveniência.
Contrato: `npm.cmd --prefix frontend run test:contract` → 3/3 verdes; `check-contract-tests.ps1` → trava íntegra.
Testes executados: contratos e unidades de mídia/contato → 9 verdes; typecheck, lint e build verdes. jsdom simula somente play/pause da plataforma em setup; não simula os componentes. Prova de mídia real/navegador fica no Polish.
Pendências: materiais reais aguardam instituição; aviso da equipe será integrado na Phase 3; validação visual/E2E na Phase 4.

## Phase 3 - Disponibilidade do acesso da equipe (US2/P2)

### Goal

Oferecer os pontos de entrada da equipe com aviso verdadeiro de preparação, sem autenticação simulada.

### Contrato da fase

Sem novo contrato: comportamento P2 de baixo risco coberto por DOM complementar e navegador, mantendo 3/3 contratos anteriores e a trava.

### Implementation

- [X] T011 [US2] Criar `frontend/src/features/landing/TeamAccessNotice.tsx` e integrar botões de cabeçalho/rodapé em `LandingPage.tsx`. Usar mensagem acessível de preparação, sem modal obrigatório, formulário, perfil ou rota `/login`. Preservar continuidade da navegação e comportamento consistente em ativações repetidas. FR-012/013/015, SC-002/005/008.

### Tests

- [X] T012 [US2] Criar `frontend/tests/unit/team-access-notice.test.tsx` para ativação dos dois pontos, anúncio da mensagem e ausência de credenciais/sessão, sem acoplar ao estado interno. Teclado/foco reais ficam em T014. FR-013, SC-005/008.

### Critério de Conclusão

Suíte frontend, typecheck, build e trava passam; acesso da equipe informa preparação e não cria login. A ativação não impede continuar na landing. Não implementar Firebase nesta fase.

### Registro da Fase

Status: Concluída em 04/12/2026.
Feito: T011/T012; aviso acessível nos dois pontos, fechamento explícito, sem formulário ou sessão.
Contrato: 3/3 preservados na suíte completa; `check-contract-tests.ps1` → trava íntegra; sem contrato novo P2.
Testes executados: `npm.cmd --prefix frontend test` → 14 verdes; typecheck, lint e build verdes.
Pendências: teclado/foco reais e visual serão conferidos em T014; imagem e CI na Phase 4.

## Phase 4 - Polish, artefato e evidências

### Goal

Validar o produto no navegador e na imagem final e documentar o que está tecnicamente pronto e o que ainda depende da instituição/publicação.

### Contrato da fase

Todos os contratos → 3/3 verdes e `.planning/scripts/powershell/check-contract-tests.ps1 -Slug 001-landing-institucional` íntegro. Proibido regravar a trava para acomodar diferenças.

### Implementation

- [X] T013 Criar `Dockerfile` e `.dockerignore`: build frontend com Node, runtime Python, configuração/estágio por ambiente, porta `PORT`, processo único e usuário sem privilégio. Incluir perfil preview em `content/belotti.preview.json` para o comando do quickstart; manter configuração fora dos mounts públicos e permitir arquivo próprio por ambiente. Executar imagem local e verificar HTML/API/assets; registrar digest. Não fazer deploy de nuvem por esta task.
- [X] T014 Criar `frontend/playwright.config.ts`, `frontend/tests/e2e/landing.spec.ts` e script `test:e2e`, com dependência Playwright fixada após conferir a documentação oficial/compatibilidade. Servir frontend e API locais, sem contato externo real; testar 390/768/1440 px, navegação, ausência de overflow, teclado/aviso, vídeo em erro e reduced motion. Verificar visualmente a identidade e zoom 200%; FR-003/008/009/013/014/015/020, SC-002/003/004/005/006/008.
- [X] T015 Criar `content/belotti.production.example.json` reprovado por padrão e `content/approvals/README.md` com inventário de materiais/contatos e processo de conferência. Não criar `belotti.production.json` aprovado nem referência de aceite fictícios. Demonstrar recusa do candidato incompleto e registrar a pendência real; FR-005/017/018, SC-007.
- [X] T016 Criar `.github/workflows/ci.yml` com instalação pelos locks, typecheck, lint, contratos+trava, suítes, build e imagem; incluir E2E quando disponível. Selecionar e fixar referências atuais das actions antes de ativar. Sem credenciais/deploy automático; primeiro validar Git/remoto e permissões quando houver. Workflow escrito não comprova CI remoto executado.
- [X] T017 Atualizar `README.md`, `AGENTS.md` e `.docs/arquitetura/arquitetura-referencia.md` com estrutura/comandos implementados e limites reais; preservar ADRs e rastrear a separação de material provisório, pronto técnico, publicação e aceite.

### Atualização de conteúdo solicitada em 06/12/2026

Retomada da Phase 4, autorizada pelo usuário via `sdd-execute`: substituir textos genéricos por versões curtas de `.docs/brainstorm/casa-repouso-belotti/sobre.md`, integrar as fotos recebidas e remover a foto coletiva da equipe por decisão do cliente. Não usar o trecho da Vivarte como fonte da Belotti. Baseline: contratos 3/3 verdes e trava íntegra antes das alterações; não se espera vermelho para conteúdo já implementado.

- [X] T019 [US1] Atualizar os textos institucionais, descrições dos ambientes e responsáveis com informações fornecidas, sem alegações novas; manter pendente somente a foto individual ainda não recebida. → FR-005/007/016. Douglas identificado pelo usuário em `Responsavel1.jpeg`; segunda responsável: Daiane Belotti.
- [X] T020 [US1] Integrar derivados otimizados das três fotos dos ambientes, preservar originais e remover a foto coletiva da UI e da obrigatoriedade de mídia nos validadores frontend/backend; manter apresentação textual da equipe e gates de aprovação. → FR-005/007/017. Três WebP com largura de 960 px; `teamImage` preservado como campo legado opcional em conteúdo, sem renderização nem exigência de foto coletiva.
- [X] T021 [US1] Validar contratos/trava, tipos/lint, suítes frontend/backend e E2E, revisar capturas em 390/768/1440 px e registrar conteúdo/proveniência, resultados e pendências. Sem publicar ou promover ambiente remoto. → SC-002/004/006/007.

### Registro da retomada — conteúdo real, 06/12/2026

Status: T019–T021 concluídas tecnicamente; U001 permanece aberta para a foto de Daiane.
Feito: textos resumidos da Belotti, três WebP com originais preservados, Douglas/Daiane identificados e foto coletiva removida. Aprovação preservada; proveniência e imagem local atualizadas.
Contrato: `npm.cmd --prefix frontend run test:contract` → 3/3 verdes na baseline e na suíte completa; `powershell.exe -NoProfile -File .planning/scripts/powershell/check-contract-tests.ps1 -Slug 001-landing-institucional` → trava íntegra. Trava de 002 também íntegra, 4 casos.
Testes executados: `npm.cmd --prefix frontend test` → 19 verdes; `npm.cmd --prefix frontend run typecheck`, `run lint` e `run build` verdes; `.venv/Scripts/python.exe -m pytest backend/tests --basetemp=.test-tmp/content-20261206` → 27 verdes; Ruff check/format verdes; `npm.cmd --prefix frontend run test:e2e` → 24 verdes, sem skips/retries/flakes. Imagem `neonurhome:001-content-20261206` construída, smoke HTTP e hashes das quatro fotos conferidos. Comandos completos e limites em `evidence.md`.
Pendências: foto de Daiane e aprovação institucional. CLI bloqueia a publicação com `content-not-approved`. Sem commit, CI remoto ou deploy nesta atualização. Avisos de HTTPX e de transporte assíncrono do Windows observados sem falha dos testes. O índice visual do Impeccable foi sinalizado como antigo; não foi sincronizado neste escopo.

### Tests

- [X] T018 Rodar gates completos do `quickstart.md`, registrar resultados por FR/SC e evidências sanitizadas em `.sdd/specs/001-landing-institucional/evidence.md`; conferir tamanho de bundle/mídia e carregamento observado, sem prometer SLA. Distinguir testes locais/fixtures, imagem, CI, preview remoto e dados/materiais reais; SC-007 não vira comprovação real por uma fixture.

### Critério de Conclusão

Contratos 3/3, trava íntegra, typecheck, lint, suítes, build, verificações Python, E2E e imagem local passam, com validação visual registrada. Pendências de conteúdo/publicação ficam explícitas. Nenhuma despesa ou publicação é presumida; provas remotas só são declaradas quando efetivamente executadas.

### Registro da Fase

Status: Concluída tecnicamente em 04/12/2026; publicação e aceite não realizados.
Feito: T013–T018; imagem não root sem Node no runtime, CI sem deploy, E2E, assets/documentação e evidências rastreáveis.
Contrato: 3/3 verdes na suíte completa; wrapper `check-contract-tests.ps1` → trava íntegra, dois arquivos preservados.
Testes executados: 14 frontend, 18 Python, 15 Chromium em 390/768/1440 px sem skips/retries/flakes; typecheck, lint, Ruff, build e smoke da imagem verdes. PORT=9090 e recusa produtiva incompleta comprovados. Visual/capturas revisados; ícones corrigidos e revisão pontual ship. Comandos e resultados em `evidence.md`.
Pendências: release público bloqueado até conteúdo/contatos/mídias reais, aprovação humana, contas/custo e autorização remota. CI remoto, Cloud Run e hardware físico não comprovados. Aviso HTTPX de depreciação não bloqueante. Nada foi publicado ou commitado.

## Ação do usuário — envio das mídias reais

Esta ação complementa as tarefas técnicas. Não representa publicação ou aceite da instituição. (Concluída em 07/12/2026; ver a nota em U001. Os parágrafos abaixo descrevem o momento do recebimento.)

- [X] U001 [Usuário] (Atualização de 07/12/2026: a foto de Daiane Belotti, informada pelo usuário como `Responsavel2.jpeg`, foi ligada ao card em 06/12/2026 — ver ad-hoc "logo maior e foto da Daiane" no backlog e `ResponsiblesSection.tsx` — e o conteúdo está em produção. Texto original abaixo, como histórico.) Completar os materiais institucionais autorizados em `J:\NeoNurHome\frontend\public\media\`: falta a foto de Daiane Belotti. Vídeos, capa, três fotos dos ambientes e retrato de Douglas Alexandre recebidos e integrados. A foto coletiva da equipe foi dispensada expressamente pelo cliente em 06/12/2026.

Nome sugerido para a mídia restante: `daiane-belotti.jpg` (PNG, JPEG ou WebP também são aceitos). Usar nomes sem espaços ou acentos. A pasta é pública, destinada somente às mídias da landing.

**Critério de conclusão de U001:** arquivos disponibilizados e identificação de onde cada mídia deve aparecer. Depois do envio, a integração técnica deve vincular os arquivos em `content/belotti.preview.json`, otimizar as mídias, reconstruir a prévia e repetir as verificações afetadas. A publicação oficial continua dependendo da conferência dos materiais reais.

**Recebimento parcial em 05/12/2026:** `visita-desktop.mp4` e `visita-mobile.mp4` recebidos e integrados à hero em largura total, conforme referência indicada pelo usuário. Derivados `hero-desktop.mp4` e `hero-mobile.mp4` otimizados, sem áudio e com faststart; `hero-capa.webp` extraída do vídeo desktop. Originais preservados. Reprodução, seleção por viewport, pausa, fallback e movimento reduzido conferidos. U001 permanece pendente para fotos dos espaços/equipe e identificação/validação dos materiais restantes; este recebimento não constitui aprovação de publicação.

## Checklist de Release

**Recebimento em 06/12/2026:** `ambiente-1.jpeg`, `ambiente-2.jpeg` e `ambiente-3.jpeg` integrados por derivados WebP; `Responsavel1.jpeg` identificado pelo usuário como Douglas Alexandre. Daiane Belotti confirmada como segunda responsável, com nome/apresentação preenchidos e foto pendente. A foto coletiva foi retirada por decisão do cliente; apresentação textual da equipe mantida. Textos da Belotti resumidos a partir de `sobre.md`; trecho da Vivarte excluído da adaptação. Aprovação de publicação permanece pendente.

- [X] Phase 1 concluída com configuração pública restrita e produção incompleta recusada.
- [X] Phase 2 concluída com apresentação, contato e mídia resiliente.
- [X] Phase 3 concluída com acesso em preparação, sem login simulado.
- [X] Phase 4 concluída com evidências locais, navegador e imagem.
- [X] Todos os contratos 3/3 verdes e trava íntegra; sem modificar testes/fixtures travados.
- [X] Typecheck, lint, testes complementares, verificações Python, build e E2E aplicáveis verdes.
- [X] Conteúdo real, contatos e direitos de mídia conferidos antes da publicação oficial; se pendentes, registrar release bloqueado e permitir somente prévia de validação.
- [X] Configuração/identidades/custos/contas verificados antes de operação remota; preservar teto e autorização de publicação.

Os dois gates condicionais de conteúdo e operação remota acima estão tratados como **condições de publicação registradas**, não como conferências reais já realizadas. A conclusão técnica permite somente a prévia identificada. Publicação oficial continua bloqueada; contas, custos e materiais reais permanecem pendentes.
- [X] Não expor credenciais, aprovação interna ou dados assistenciais; sem cópias de backup/SQL artificiais nesta feature sem persistência clínica.
- [X] README, guia do repositório, arquitetura e status coerentes com a evidência; publicação e aceite separados do pronto técnico.
