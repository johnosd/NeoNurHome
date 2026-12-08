# Ferramentas SDD — observações verificadas

## 2026-12-04

- `new-feature.ps1` exige `.planning/templates/spec-template.md`. O template não existia e foi criado com a estrutura funcional durante a especificação de `001-landing-institucional`.
- `update-feature-status.ps1` atualiza uma linha existente com slug numerado; não insere uma nova feature automaticamente. Para converter uma prioridade sem número, primeiro vincular a linha ao slug real e ao caminho da spec, depois executar o script de status. Preservar a ordem e evitar duplicar o item.
- `check-prerequisites.ps1 -Stage specify` avisa sobre constitution ausente e permite especificar. O script exige `.planning/memory/constitution.md` no estágio `plan` e posteriores. Esta nota não substitui constitution nem ratifica novos princípios.
- O wrapper `check-contract-tests.ps1` apontava para `scripts/check-contract-tests.cjs` ausente. O adaptador criado no planejamento de `001-landing-institucional` suporta somente Vitest/frontend: coleta casos reais, limita a cinco e compara nomes/SHA-256. Não é adaptador universal.
- Na CLI Vitest 5.1.2, colocar o filtro antes de `--json`: `vitest list tests/contracts/001-landing-institucional.test.tsx --json`. Um caminho depois de `--json` é arquivo de saída e pode sobrescrever o teste. Trava e baseline vermelha de três casos estão na pasta dessa feature.
- O ambiente observado tem Node 22.16.0. jsdom 31 exige Node mais recente; o harness usa jsdom 28.0.0 compatível e verificado. Backend, build de aplicação e navegador ainda não foram implementados/comprovados nesta etapa.

## Execução de 001 — 04/12/2026

- Backend, build e navegador foram implementados/testados após o retrato de planejamento acima. Fonte de verdade: `plan.md`/`tasks.md` e `evidence.md` da feature, não o handoff histórico.
- FastAPI 0.165.1 com OpenTelemetry API 1.46 falhou em toda requisição por incompatibilidade de `get_logger`. Pin 1.45.3 verificado nos locks de runtime/dev; ao atualizar, confirmar compatibilidade por HTTP real/TestClient. HTTPX emite aviso de depreciação no TestClient, sem falha funcional nos testes atuais.
- Pytest precisa de `.test-tmp` previamente criado e `--basetemp` único nesta máquina. A primeira falha sem esse diretório é ambiental, não teste da aplicação.
- Playwright no Windows precisa do caminho absoluto e entre aspas para o Python de `.venv` no `webServer.command`. Para popup, interceptar a navegação externa com `browserContext.route`, não somente `page.route`.
- A porta 8080 do host estava ocupada; não alterar o serviço existente. A imagem desta feature foi exercitada em 18880, inclusive com `PORT=9090` no contêiner. Conferir disponibilidade antes de retomar.
- A configuração pública é snapshot no startup. Reiniciar a instância quando trocar conteúdo/build/configuração; aprovação não integra a resposta pública. Fixture sintética não é aceite de conteúdo real.

## Especificação de 002 — 05/12/2026

- O `gcloud config list` local tinha como projeto ativo `cv2000-0` (quota project de outro produto), não `app-casa-repouso`. Scripts de deploy devem passar `--project`/região explícitos e nunca depender do projeto ativo. O remoto Git é `github.com/johnosd/NeoNurHome`, **público**.
- No planejamento de 002, `scripts/check-contract-tests.cjs` passou a aceitar `runner: "pytest"` quando todos os arquivos estão em `backend/tests/*.py`. A coleta é feita com `.venv` por `pytest --collect-only -q -p no:cacheprovider`; skip, xfail e importorskip são bloqueados; a origem deve casar com `fr_?\d{3}|us\d|constitution` sem diferenciar maiúsculas. O ramo Vitest e a trava da 001 seguem íntegros.
- Vitest 5.1.2 nesta máquina: rodar com o drive em maiúscula (`Set-Location J:\NeoNurHome\frontend`). Partindo de `j:\` minúsculo, todas as suítes falham com "Vitest failed to find the current suite" (instâncias de módulo duplicadas pelo caminho). Isso é ambiente, não regressão. Verificado em 05/12/2026.
- Git Bash reescreve argumentos absolutos `/app/...` passados ao `docker` (vira `G:/Program Files/Git/app/...`). Usar `MSYS_NO_PATHCONV=1` ou PowerShell.
- `gcloud billing accounts describe` falhou por permissão com a conta ativa: o orçamento de 002 depende de quem administra o faturamento.

Evidências: [gerador](../scripts/powershell/new-feature.ps1), [atualizador](../scripts/powershell/update-feature-status.ps1), [pré-requisitos](../scripts/powershell/check-prerequisites.ps1) e [spec criada](../../.sdd/specs/001-landing-institucional/spec.md).

## Execução de 009 — 08/12/2026

- O E2E local sobrescreve evidências em `.sdd/specs/00[1-8]-*`. Com mudanças não commitadas nessas pastas, `git checkout` as apagaria: copie as pastas antes, restaure depois e confira por SHA-256.
- Teste de contrato que guarda `findByRole('main')` pega o primeiro `main` renderizado; telas de espera passageiras não devem declarar `main` próprio (009, R-010).
- No Git Bash, `< /dev/null` num comando com heredoc substitui a entrada e deixa `python -` interativo, travado.
- No wireframe `wireframes-casa-belotti.html` (5 MB, fontes embutidas), buscar só nas linhas curtas; regex sobre o arquivo inteiro trava.
- "Sem rolagem lateral" não prova texto legível: com letra ampliada, medir também corte (altura e largura de campos, rótulos em uma linha) e olhar a captura. Altura fixa em `px` em campo de formulário corta o valor; usar `rem` (009, Phase 7).
- Trava de contratos no Windows: com `core.autocrlf=true`, um arquivo gravado com CRLF gera um hash que não existe no checkout do CI (LF). Antes de publicar, comparar os hashes da trava com os bytes do Git (`git show HEAD:<arquivo>`), não com o disco (009, R-014). Desde o ajuste de 08/12/2026 o verificador recusa CRLF e `.gitattributes` fixa LF nas pastas de contratos; só o `.gitattributes` não bastaria, porque o arquivo recém-escrito continua CRLF no disco até um novo checkout.
