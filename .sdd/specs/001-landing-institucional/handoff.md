## Contexto

`J:\NeoNurHome`, sem Git/branch inicializado. React/TypeScript/Vite + FastAPI na mesma imagem. Backlog: **Planejada, 0/18**. Próximo comando: `/sdd-execute 001-landing-institucional`. Reler arquivos atuais antes de executar; este planejamento não implementou o aplicativo.

## O que a feature entrega

- P1: apresentação pública, espaços/equipe, mídia resiliente e WhatsApp sem formulário. Prévia identificada pode ter pendências; publicação exige materiais reais aprovados.
- P2: “Acesso da equipe” no cabeçalho/rodapé informa preparação, sem login ou sessão simulada.

## Leitura obrigatória, em ordem

Na pasta desta feature: `spec.md` (comportamento), `plan.md` (invariantes/riscos), `tasks.md` (quatro fases), `data-model.md` (configuração), `contracts/public-site.md` (HTTP), `logic/publicacao.md` (recusa de publicação), `quickstart.md` (verificação). Depois: `.planning/memory/constitution.md` (cinco princípios). Consultar `research.md` para versões e justificativas.

## Testes de contrato

`frontend/tests/contracts/001-landing-institucional.test.tsx`: três casos; C03 verde na Phase 1, C01/C02 na Phase 2. Fixture também travada: `frontend/tests/contracts/fixtures/001-landing.ts`. Não editar esses arquivos. Não existem travas de outras features.

Na raiz:

```powershell
npm.cmd --prefix frontend run test:contract
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
```

Baseline confirmado: três falhas por comportamento ausente, sem falha de tipo/importação; trava íntegra. C01 verifica apresentação/navegação/contato; C02 prévia sem contato; C03 aprovação ausente.

## Stubs criados

Em `frontend/src/features/landing/`: `types.ts` fixa as interfaces; `LandingPage.tsx` retorna apenas um main vazio; `publication.ts` retorna lista vazia em `getPublicationIssues`. Implementar preservando assinaturas. Backend e entrypoint ainda não existem.

## Armadilhas já mapeadas

- Node local 22.16: manter jsdom 28 compatível. Backend/locks Python, E2E e Docker ainda são tarefas; uv está disponível.
- Vitest list: filtro antes de `--json`, para evitar sobrescrever o teste. Não regravar a trava para acomodar implementação.
- Configuração/aprovação ficam fora dos mounts públicos; estágio vem do servidor. Fixtures sintéticas nunca liberam publicação real.
- Não provisionar SQL, R2, Firebase ou nuvem nesta feature. Build, navegador e imagem ainda não foram comprovados.

## Pendências do Analyze

Nenhuma identificada: 20 FR e oito SC rastreados às 18 tarefas; cinco princípios compatíveis no pré/pós-design.

## Gate de pronto

Contratos verdes/trava íntegra; `npm.cmd --prefix frontend run typecheck`, `run lint`, `test`, `run build`; depois das respectivas tasks, pytest/Ruff, `run test:e2e`, imagem local e conferência visual do quickstart. Atualizar README, AGENTS, arquitetura e evidências em T017/T018. Hardware específico é recomendação. Publicação e aceite são registros separados; materiais reais continuam pendentes.
