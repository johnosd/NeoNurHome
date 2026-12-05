# Handoff: 002-deploy-landing (planejamento → execução)

## Contexto

- Repositório `j:\NeoNurHome`, branch `main`, remoto **público** `github.com/johnosd/NeoNurHome`. Stack: FastAPI (Python 3.14) servindo o build React/Vite em uma imagem única.
- Próximo comando: `/sdd-execute 002-deploy-landing`. Backlog: **Planejada**, 0/22.
- Arquivos alterados no planejamento, fora da pasta da feature:
  - `scripts/check-contract-tests.cjs` ganhou o adaptador pytest;
  - `backend/app/release_gate.py` é um stub;
  - `backend/tests/contracts/test_002_deploy_landing.py` está travado.

  Ainda não há commit; a árvore tem também `CLAUDE.md` e mudanças de backlog e memória desta sessão.

## O que a feature entrega

- **P1 US1:** prévia no Cloud Run publicada **automaticamente** a cada push verde em `main`. O link é **público, sem login**, com `X-Robots-Tag: noindex`; não há acesso restrito, por decisão do usuário.
- **P2 US2:** promoção **manual** da mesma imagem por digest para a produção (`neonurhome`, URL `*.run.app`, sem domínio), bloqueada sem aceite vinculado por hash.
- **P2 US3:** retorno manual à revisão anterior, ensaiado.
- **P3 US4:** orçamento com avisos em R$ 15, R$ 75 e R$ 150 (e-mail do próprio Google, não no app) e retenção de 10 imagens.
- A feature **termina sem publicar a produção**. A primeira publicação oficial é posterior e depende da U001 e do aceite da casa.
- Mínimo **zero** instâncias também na produção (decisão do usuário; exige emenda à ADR-001).

## Leitura obrigatória, em ordem

1. `spec.md`: user stories, FR-001 a FR-017, SC-001 a SC-007 e as clarificações de 05/12.
2. `plan.md`: 11 Decisões Invariantes, Constitution Check (III condicionado a T001), riscos R-001 a R-007.
3. `tasks.md`: 6 fases, T001 a T022, e o checklist de release.
4. `logic/release-flow.md`: hash canônico, ordem de `production_issues`, CLI, versão, noindex, pseudocódigo de promoção, retorno e publicação na prévia, e `verify_release.py`.
5. `contracts/public-version.md`: superfície `GET /api/public/version` e o cabeçalho de indexação.
6. `research.md`: fatos verificados do projeto GCP e as decisões R1 a R7 (perfil de produção na imagem, gate na imagem, primeira criação, ensaio, retenção, orçamento).
7. `quickstart.md`: comandos de verificação por classe de evidência.
8. `.planning/memory/constitution.md`.

## Testes de contrato

- `backend/tests/contracts/test_002_deploy_landing.py`: 4 casos, `runner: pytest`, todos da Fase 2.
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_002_deploy_landing.py --basetemp=.test-tmp/<nome-novo>`
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 002-deploy-landing` (CI: `node scripts/check-contract-tests.cjs --slug 002-deploy-landing`, a acrescentar em T011).
- A trava da **001** (Vitest) continua íntegra com o adaptador estendido. Não alterar o ramo Vitest do `.cjs`.

## Stubs criados

- `backend/app/release_gate.py`: `APPROVAL_BINDING_KEY`, `site_digest`, `production_issues` e `main` lançam `NotImplementedError`. As assinaturas são fixadas pelos contratos. Substituir o corpo em T004 e T005, sem renomear.

## Armadilhas já mapeadas

- `site_digest` usa o **dict cru** do JSON, não `model_dump()`: o modelo ignora campos extras e sobrescreve `preview`.
- O fixture `approve()` de `backend/tests/test_public_site.py` vai quebrar os testes de produção da 001 até gravar `site-sha256:` (T006). Ele não é travado; o ajuste é legítimo, mas deve ser registrado.
- `GET /healthz` deve continuar **exatamente** `{"status":"ok"}`, porque `smoke-image.py` compara por igualdade.
- O CLI do gate não pode imprimir caminhos, conteúdo, o texto do aceite nem traceback: o contrato procura `PRIVATE_APPROVAL_SENTINEL`, `Synthetic` e `Traceback` na saída.
- O vetor de paridade TS/Python é `{"b":[1,null,true],"a":"ção"}` → `201c5be5e50f8900e2786ff1f429199fb83f1a4ed06052729874bf089c11d51f` (conferido igual em Node e Python). No shell do Windows, passar `ção` por linha de comando corrompe a string; usar `\u00e7\u00e3o`.
- Não importar `node:crypto` em `frontend/src/`, que vai para o navegador.
- O gcloud local tem outro projeto ativo (`cv2000-0`). Sempre usar `--project=app-casa-repouso --region=southamerica-east1`.
- A conta gcloud **não tem acesso à conta de faturamento**: o orçamento provavelmente sai pelo console (R-003). A moeda não foi lida.
- As APIs `run`, `artifactregistry`, `iam`, `iamcredentials`, `sts` e `billingbudgets` estão **desabilitadas**. A primeira etapa de provisionamento é habilitá-las.
- `gcloud run deploy --no-traffic` falha na criação do serviço (R-004). A prévia é criada no provisionamento com a imagem de exemplo; a produção só na primeira promoção real.
- Repositório público: o provider da federação **precisa** da condição `assertion.repository_owner_id=='22200130' && assertion.repository=='johnosd/NeoNurHome'`, e os vínculos devem usar o sujeito exato (R-002).
- Cada etapa de `provision.ps1`, o `gh variable set` e a criação do ambiente no GitHub são ações externas: **pedir autorização antes**, por etapa.
- Pytest no Windows: criar `.test-tmp` e usar `--basetemp` novo a cada execução. A porta 8080 do host está ocupada; usar 18880.
- Commits só quando o usuário pedir. Não existe pipeline de deploy ainda: o primeiro push com T011 já tenta publicar na prévia, então ele só deve acontecer depois das Fases 1 a 3 provisionadas.

## Pendências do Analyze

- A1 (MEDIUM): `spec.md` Assumptions diz que o perfil de produção é "fornecido apenas no momento da promoção", mas o plano o versiona na imagem (research R1). Recomendação: o usuário confirma e a spec é emendada antes da Fase 4.
- A2 (MEDIUM): a primeira criação da produção não consegue ficar "sem tráfego" (R-004), o que diverge da ADR-002 §3.4. Recomendação: incluir na emenda de T001.
- A3 (MEDIUM): moeda e permissão do orçamento em aberto (R-003). Recomendação: perguntar ao usuário em T017.
- A4 (LOW): a regra "não promover imagem fora da prévia" só se aplica ao alvo `production`, não ao `rehearsal`. É aceitável, por ser ensaio.
- A5 (LOW): SC-006 só é verificável após um mês. Registrar como pendência datada.

## Gate de pronto

- Contratos 002 em 4/4 e travas 001 e 002 íntegras.
- `npm.cmd --prefix frontend run typecheck`, `lint`, `test` e `build`.
- `pytest backend/tests` completo, Ruff check e format em `backend scripts/deploy`.
- E2E `npm.cmd run test:e2e` (em `frontend/`) sem regressão; imagem local com smoke e `verify_release.py`.
- Quickstart §2 a §8 com as evidências separadas por classe.
- Documentação: T019 e T020.
- Passada manual obrigatória (gate, não recomendação): abrir o link da prévia em celular real e em computador (SC-007).
- A produção oficial **não** faz parte do gate.
