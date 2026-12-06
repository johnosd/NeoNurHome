# Implementation Plan: Landing institucional da Casa Belotti

Data: 2026-12-04 · Feature: `001-landing-institucional` · Escopo: planejamento, harness e stubs; aplicativo não implementado.

## Summary

Entregar a landing pública da spec usando React/TypeScript/Vite e FastAPI na mesma imagem, conforme ADR-001. Um arquivo institucional controlado alimenta um endpoint público com campos restritos; o estágio é resolvido no servidor. A aprovação fica fora da resposta pública. Não criar PostgreSQL, autenticação, R2 ou recursos de nuvem nesta feature.

O primeiro incremento apresenta a casa, mídia, contatos e WhatsApp; o segundo acrescenta o aviso de acesso da equipe em preparação. Prévia pode conter pendências identificadas. Publicação oficial depende de materiais reais e aprovação, separadamente da conclusão técnica confirmada pelo usuário.

## Technical Context

| Item | Estado/decisão |
|---|---|
| Repositório | Windows/PowerShell, `J:\NeoNurHome`; sem `.git`, remoto, CI ou aplicação antes deste planejamento |
| Runtime local observado | Node 22.16.0, npm 10.9.2, Python 3.14.3, uv 0.11.29 |
| Frontend preparado | React/React DOM 19.3.1, TypeScript 7.0.2, Vite 8.4.1, plugin React 6.3.1; versões diretas e lock fixados |
| Testes preparados | Vitest 5.1.2, Testing Library 16.3.3, jsdom 28.0.0; 3 contratos DOM/função pura |
| Qualidade frontend | Biome 2.6.10, regras recomendadas e indentação de 2 espaços; `npm.cmd --prefix frontend run lint` |
| Backend a criar | Python 3.14, FastAPI 0.165.1/Uvicorn 0.55.0; pytest 9.2.0/HTTPX 0.29.0/Ruff 0.17.6 como candidatos verificados, ainda não instalados/testados |
| Storage | JSON institucional controlado e assets públicos locais; nenhuma tabela, migração ou credencial de storage |
| API | `GET /api/public/site`, `/healthz`, HTML `/` e mounts estáticos restritos; ver contrato HTTP |
| UI | CSS com tokens existentes, Fraunces/Inter e logos do kit, sem copiar HTML demonstrativo ou base64 em massa |
| Publicação | Imagem multi-stage: Node no build e Python no runtime; futuro Cloud Run São Paulo. Nenhum deploy contratado/executado por este plano |
| Escala | Uma instituição; somente conteúdo público. Tráfego ainda não dimensionado; sem promessa de capacidade ou SLA |
| Performance | Poster antes do vídeo, imagens dimensionadas, mídia de tamanho conhecido e carga adiada quando adequada; medir bundle, mídia e carregamento no Polish. Sem meta de segundos inventada |
| Verificação visual | 390, 768 e 1440 px, teclado, zoom 200%, movimento reduzido e falha de vídeo; larguras são condições de teste, não identificação de dispositivo |

### Riscos de desenho

| ID | Risco | Tratamento |
|---|---|---|
| R-001 | Materiais/contatos reais não disponíveis | Perfil preview incompleto e identificado; produção recusada; condição de publicação explícita |
| R-002 | Conteúdo interno ou aprovação expostos | Modelo de resposta fechado, configuração fora de mounts e testes HTTP com sentinelas |
| R-003 | Vídeo pesado, falha ou movimento indesejado | Capa permanente alternativa, controles nativos/visíveis, reduced motion e medidas reais |
| R-004 | Ferramentas novas incompatíveis | jsdom compatível com Node local; lock; confirmar dependências Python em T001 |
| R-005 | Wrapper de contratos apontava para script ausente | Adaptador Vitest criado; coleta real, SHA-256 e proibição de modificadores desabilitadores conhecidos |
| R-006 | Regras de publicação divergem entre CLI e backend | Mesmo contrato de dados/códigos de recusa, cenários complementares em TS/Python e recusa no startup produtivo |
| R-007 | Custo da arquitetura global ainda não comprovado | Não provisionar nesta feature; validar custo antes de publicação real, mantendo teto e ADRs |

## Decisões Invariantes

- **D-001:** uma landing de uma página; sem router de aplicativo, login real, formulário de contato, CMS ou módulo assistencial.
- **D-002:** modo preview/production determinado pelo servidor; aprovação humana não é inferida de um booleano. Produção incompleta falha antes de servir.
- **D-003:** `LandingPage({site})` usa os tipos criados; os contratos/fixtures travados não são editáveis pelo executor. Casos C01/C02/C03 têm nomes, origens e limite de 5 preservados.
- **D-004:** WhatsApp usa `https://wa.me/<dígitos>`; ausência/invalidez não gera link. Clique não é confirmação de envio.
- **D-005:** “Acesso da equipe” informa preparação por mensagem acessível; sem credencial, perfil, redirect para `/login` ou sessão fictícia.
- **D-006:** arquivo institucional e aprovação não ficam no diretório estático. API retorna somente a projeção pública e texto é escapado na saída HTML.
- **D-007:** vídeo/imagen não impede navegação; fallback e movimento reduzido fazem parte da primeira entrega. Sem editor/seletor de cenas ou streaming contratado.
- **D-008:** mesma imagem validada por digest no fluxo de publicação; conteúdo/configuração de estágio não depende de rebuild do bundle entre ambientes. Asset/conteúdo novo pode exigir nova versão candidata.
- **D-009:** não inicializar SDK Firebase, cliente SQL/R2, filas ou outbox apenas para preparar uma landing. Regras/IDs institucionais permanecem próprios.
- **D-010:** publicação e aceite continuam separados de pronto técnico; não preencher aprovação/telefone/mídia fictícios para liberar produção.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
|---|---|---|---|
| I. Segurança/privacidade | Compatível | Compatível no desenho | Projeção pública fechada, sem dados privados; C03, T003/T004/T015 |
| II. Modularidade | Compatível | Compatível no desenho | Tipos e função pura; HTTP/composição separados; sem SDK ou camadas genéricas |
| III. Escopo/rastreabilidade | Compatível | Compatível no desenho | D-001/D-005, referências a FR/SC nas tasks, contratos C01–C03 |
| IV. Qualidade verificável | Compatível | Compatível no desenho | Runner real, contratos vermelhos por comportamento, trava, testes complementares e navegador no Polish |
| V. Integridade/recuperação | Compatível, com não aplicabilidade parcial | Compatível, com não aplicabilidade parcial | Sem dados assistenciais/persistência transacional nesta feature; JSON/assets versionados, imagem anterior e retorno; não criar SQL/backups artificiais |

As duas recomendações da ADR-002 permanecem recomendações na constitution; suas decisões de entrega continuam orientando este plano. Nenhum check acima declara a aplicação implementada, uma restauração executada ou produção aprovada.

## Project Structure

Estrutura real após a preparação do planejamento, antes da implementação:

```text
AGENTS.md
.gitignore
.docs/{brainstorm,design-system,onboarding,research,arquitetura}/
.planning/
  backlog.md
  memory/{constitution.md,ferramentas-sdd.md}
  scripts/powershell/
  templates/
.sdd/adr/ADR-001..006-*.md
.sdd/specs/001-landing-institucional/
  spec.md, research.md, data-model.md, plan.md, tasks.md, quickstart.md, handoff.md
  contracts/public-site.md
  logic/publicacao.md
  contract-tests.lock, contract-baseline.json
scripts/check-contract-tests.cjs
frontend/
  package.json, package-lock.json, tsconfig.json, biome.json
  vite.config.ts, vitest.config.ts
  src/features/landing/{types.ts,LandingPage.tsx,publication.ts}
  tests/contracts/001-landing-institucional.test.tsx
  tests/contracts/fixtures/001-landing.ts
```

O diretório `frontend/node_modules/` é instalação local ignorada. `LandingPage` e `getPublicationIssues` são stubs. `backend/`, `content/`, Dockerfile, README, workflows, entrypoint e estilos frontend ainda serão criados nos caminhos concretos das tasks; não eram arquitetura implementada encontrada no repositório.

## Complexity Tracking

Nenhuma violação constitucional justificada. Um endpoint público pequeno foi escolhido para configuração de estágio/conteúdo em runtime e projeção restrita; não implica backend assistencial, banco ou CMS. Não introduzir genericidade adicional.

## Estratégia de Testes

### Contratos travados: 3 de 5

Arquivo: `frontend/tests/contracts/001-landing-institucional.test.tsx`; helper travado: `frontend/tests/contracts/fixtures/001-landing.ts`. Integridade: `contract-tests.lock`, SHA-256 e nomes coletados pelo Vitest.

| Caso | Origem | Vermelho observado | Fase que deve torná-lo verde |
|---|---|---|---|
| C01 apresentação pública/navegação/contato | US1 AC1/2/5, FR-001/003/009 | `Unable to find ... heading ... Instituição de teste` | Phase 2 |
| C02 prévia sem contato | FR-011/016 | `Unable to find ... Contato em preparação` | Phase 2 |
| C03 aprovação ausente | FR-017, Constitution I/III | `expected [] to include 'content-not-approved'` | Phase 1 |

`npm.cmd --prefix frontend test -- --reporter=json --outputFile=../.sdd/specs/001-landing-institucional/contract-baseline.json` confirmou 3/3 falhas por comportamento ausente. Somente esses 3 casos existem; não havia suíte anterior. Typecheck e lint passaram. Na revisão do próprio planejamento, a chamada C01 foi corrigida para o matcher de nome `/^Contato$/`, sem mudar a asserção, antes da trava definitiva; a opção anterior `exact` não era válida em `getByRole`. Relatório JSON: `contract-baseline.json`. Isso é baseline de planejamento, não verificação verde do produto.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run test:contract
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

Os scripts acima existem. O build precisa do entrypoint de T001/T006 e não foi comprovado nesta etapa. A trava não exige que os testes estejam verdes para conferir integridade; cada fase declara seu subconjunto esperado. Não chamar `--write` nem atualizar testes/fixtures para acomodar a implementação.

### Complementares e integração

T004/T005/T010/T012: unidades e integração local para validações positivas/negativas, resposta pública, metadados escapados, paths/404, mídia/reduced motion e aviso de acesso. Evitar duplicar os contratos e snapshots de CSS. Nenhum contrato mede layout, rede real ou WhatsApp instalado.

Após T001 e T014 criarem as ferramentas correspondentes:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json
npm.cmd --prefix frontend run test:e2e
docker build -t neonurhome:001-landing .
```

Python, scripts de publicação/E2E e Dockerfile ainda não foram preparados/testados. O CLI usa Node `--experimental-strip-types` para importar a função TS pura no Node 22.16, sem adicionar transpiler em runtime; warnings dessa flag não equivalem a erro. Configurar o script em T002. Biome verifica lint; typecheck é uma verificação distinta. Em T001, gerar locks Python de runtime e desenvolvimento com hashes, consumir o de desenvolvimento localmente/CI e somente o de runtime na imagem; comandos no quickstart.

### Navegador, imagem e publicação

Playwright em T014: viewport, navegação interna, teclado/aviso, link externo sem envio real, vídeo em erro e reduced motion. Não usar WhatsApp real, credenciais ou dados de residentes nos testes. Conferir visualmente a identidade e a mídia em 390/768/1440 px e zoom 200%; hardware específico é recomendação até se acordarem dispositivos de aceite.

Executar a imagem final localmente e conferir `/`, endpoint e assets juntos. Preview de nuvem depende de contas/permissões/orçamento; um teste local não o comprova. Validação com materiais reais e publicação aguardam a instituição. Não declarar SC-007 comprovado em produção por usar fixture aprovada sintética.

## Traceability

| Origem | Tasks |
|---|---|
| FR-001 | T003, T006 |
| FR-002 | T006, T009 |
| FR-003 | T006, T014 |
| FR-004 | T006 |
| FR-005 | T002, T006, T015 |
| FR-006 | T008 |
| FR-007 | T008, T010 |
| FR-008 | T008, T010, T014 |
| FR-009 | T007, T014 |
| FR-010 | T007 |
| FR-011 | T007, T005 |
| FR-012 | T011 |
| FR-013 | T011, T012, T014 |
| FR-014 | T006, T014 |
| FR-015 | T006, T009, T011, T014 |
| FR-016 | T002, T006 |
| FR-017 | T002, T003, T005, T015 |
| FR-018 | T003, T004, T015 |
| FR-019 | T003, T006 |
| FR-020 | T007, T014 |
| SC-001 | T003, T006 |
| SC-002 | T006, T011, T014 |
| SC-003 | T007, T014 |
| SC-004 | T006, T014 |
| SC-005 | T011, T012, T014 |
| SC-006 | T008, T010, T014 |
| SC-007 | T002, T015, T018 |
| SC-008 | T011, T012, T014 |

## Estado Atual

| Área | Estado |
|---|---|
| Execução | Quatro fases e atualização de conteúdo de 06/12 concluídas tecnicamente, 21/21 tarefas; U001 pendente somente para foto de Daiane |
| Backend/CLI | Foto coletiva dispensada sem retirar aprovação/demais mídias; 27 testes Python verdes, incluindo regressão e contratos de 002 |
| Frontend | Textos curtos da Belotti, três fotos dos ambientes e responsáveis identificados; 19 testes TS, typecheck/lint/build verdes |
| Contratos | C01/C02/C03 verdes; trava íntegra |
| Navegador | 24 Chromium verdes em 390/768/1440 px, incluindo fotos reais/fallback, zoom de texto/teclado/mídia; capturas completas revisadas |
| Imagem | `neonurhome:001-content-20261206` construída e testada localmente, UID 10001; quatro fotos servidas com hashes iguais aos arquivos locais; prévia em 18881 |
| CI | Não executado nesta atualização; evidência remota de deploy pertence à feature 002 |
| Publicação | Conteúdo atualizado somente localmente; foto de Daiane e aprovação institucional pendentes; CLI recusa por `content-not-approved` |

## Riscos e Decisões

| ID | Risco/decisão | Mitigação |
|---|---|---|
| R-008 | FastAPI 0.165.1 falhou com OpenTelemetry API 1.46 (`get_logger`) | Resolvido: pin 1.45.3 nos dois locks; 17 testes HTTP/startup verdes |
| R-009 | Temp padrão do pytest inacessível nesta máquina | Resolvido: criar `.test-tmp/` e usar `--basetemp` único dentro do repo; ignorado no Git |
| R-010 | Validação sintática de telefone precisava de limite concreto | Regra nos dois runtimes: 8–15 dígitos, primeiro não zero; não comprova titularidade/WhatsApp. Aprovação humana permanece obrigatória |
| R-011 | Porta 8080 do host ocupada | Resolvido: serviço existente preservado; smoke/preview usam 18880 e PORT interno 9090 |
| R-012 | Tablet com texto ampliado gerava overflow; teste de popup interceptava somente a página | Resolvido: composição compacta até 1000px e browserContext.route; seis casos afetados e suíte completa novamente verdes |
| R-013 | Diagnóstico de arquivo privado com codificação inválida podia revelar detalhes | Resolvido: sanitizar UnicodeError; teste de regressão adicional verde, sem editar contrato |
| R-014 | Cliente dispensou foto coletiva por rotatividade; validadores ainda a exigiam | Resolvido em 06/12: retirar imagem da UI e obrigatoriedade nos dois runtimes; manter campo legado compatível e validar se fornecido. Textos da Belotti vêm de `sobre.md`, excluindo trecho da Vivarte; nomes/foto dos responsáveis confirmados pelo usuário |

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
|---|---|---|---|
| 2026-12-04 | Phase 1 | Fundação implementada; C03, 17 testes Python, 4 testes TS, type/lint/build verdes | Landing visual e C01/C02 |
| 2026-12-04 | Phase 2 | Landing e mídia; 3 contratos + 6 unidades verdes; type/lint/build verdes | Aviso da equipe e E2E/visual |
| 2026-12-04 | Phase 3 | Aviso acessível nos dois pontos; suíte completa frontend 14 verdes; type/lint/build verdes | Imagem, E2E/visual e documentação |
| 2026-12-04 | Phase 4 | 14 TS + 18 Python + 15 E2E verdes; imagem/PORT/smoke e hashes verificados; docs e visual concluídos | Conteúdo real, publicação, CI remoto e aceite separados |
| 2026-12-04 | Ajuste solicitado — localização | Endereço/horário/WhatsApp fornecidos e seção com mapa responsivo; 16 TS + 18 Python + 15 E2E verdes; iframe real conferido e imagem atualizada | Fotos/vídeo/textos e aprovação final; dados já configurados na prévia |
| 2026-12-06 | Phase 4 — conteúdo solicitado | T019–T021: textos curtos da Belotti, três fotos, responsáveis identificados e foto coletiva dispensada; 19 TS + 27 Python + 24 E2E verdes; build/smoke da nova imagem local | Foto de Daiane e aprovação institucional; nenhuma promoção remota |

PRÓXIMO: revisar a prévia local em `http://127.0.0.1:18881`, receber a foto de Daiane e conferir o conteúdo com a casa; `/sdd-converge 001-landing-institucional` para auditoria de aderência. Esta execução não publica nem promove a imagem em nuvem.

## Arquivos Principais

- `content/belotti.preview.json` e fonte `.docs/brainstorm/casa-repouso-belotti/sobre.md`.
- `frontend/src/features/landing/{LandingPage,ResponsiblesSection,publication}.tsx/ts`, `frontend/public/media/` e testes complementares de conteúdo/mídia.
- `backend/app/public_site.py` e `backend/tests/test_public_site.py`.
- `evidence.md`, `content-media-validation.json`, `assets-provenance.json`, `e2e-results.json` e `screenshots/` nesta feature.
- `.planning/memory/landing-conteudo-belotti.md` e `content/approvals/README.md`.

## Cuidados para Retomada

- Usar os locks; OpenTelemetry 1.46 não é compatível com a versão FastAPI testada. TestClient emite aviso de depreciação HTTPX, sem falha funcional.
- Criar `.test-tmp` antes de usar `pytest --basetemp=.test-tmp/<nome-novo>` nesta máquina; não reutilizar diretório de outra execução.
- Preview local final: `http://127.0.0.1:18880`, contêiner `belotti-001-validation`; encerrar com `docker stop belotti-001-validation` se não for mais necessário. Nenhum recurso de nuvem criado.
- Handoff e baseline vermelha são históricos do planejamento; status vivo está aqui, nas tasks e em `evidence.md`. Não regravar trava nem fabricar materiais/aceite para liberar produção.
- Prévia desta atualização: contêiner `belotti-001-content-20261206`, `http://127.0.0.1:18881`; encerrar com `docker stop belotti-001-content-20261206` quando não for necessário. Configuração é snapshot do startup; não confundir contêineres ou capturas antigos com esta revisão.
