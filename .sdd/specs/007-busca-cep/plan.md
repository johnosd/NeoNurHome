# Implementation Plan: Busca de endereço pelo CEP

## Summary

Ao completar o CEP no cadastro (residente ou responsável), a tela pede ao servidor o endereço; o servidor confere a permissão, consulta um serviço gratuito (ViaCEP) por trás de um contrato pequeno, com lugar para uma reserva paga, e a tela preenche os campos sem destruir o que a pessoa digitou. Sem dado novo, sem migração, sem recurso de nuvem novo.

## Technical Context

- **Linguagem:** Python 3.14 (FastAPI) e TypeScript (React 19, Vite).
- **Dependências:** nenhuma nova; consulta externa com `urllib` da biblioteca padrão (research R3).
- **Armazenamento:** nenhum. O endereço continua em `residents.data`; sem migração e sem cache.
- **Integração externa:** ViaCEP por HTTPS, síncrona (a pessoa espera no formulário); a ADR-005 admite o fluxo de resposta imediata atrás de fronteira própria, sem fila.
- **Testes:** pytest, Vitest, Playwright (acesso, 390/768/1440) com serviço de CEP falso.
- **Plataforma:** a mesma imagem no Cloud Run; saída HTTPS para a internet.
- **Desempenho:** 3 s por provedor no servidor, 8 s na tela; meta de 3 s para o endereço aparecer (SC-002).
- **Escala:** uma instituição, poucas consultas por dia; sem limite próprio de taxa (só quem edita consulta).
- **Constraints:** seguir o wireframe salvo D1–D3; produção dos residentes desligada; só dados fictícios.

## Decisões Invariantes

1. **Só o servidor fala com o fornecedor**; a CSP não muda e nenhuma chave vai ao navegador.
2. **Só o CEP sai do sistema**, em 8 dígitos; nunca em log, nem o endereço devolvido.
3. **CEP no corpo de um POST**, nunca na URL da nossa API.
4. **Fronteira pequena:** `CepProvider.lookup(cep) -> CepAddress | None`; erros do fornecedor viram `CepProviderError`. Nomes do ViaCEP ficam só no adaptador.
5. **Reserva só em falha ou prazo**, nunca em "não existe". Nenhum segundo fornecedor é implementado.
6. **A consulta nunca bloqueia** o formulário nem o salvamento; falha = preenchimento manual.
7. **Campo digitado depois do início da busca não é sobrescrito**; resposta de CEP que já não está no campo é descartada.
8. **Estado da busca no nível do formulário**, por bloco, com `uid` estável para responsáveis (logic/cep-autofill.md).
9. **`applied` = CEP dono do endereço na tela** (salvo ou preenchido). Número e complemento só são limpos quando `applied` existe, é diferente do novo e o resultado traz rua. Esta é a leitura de "o endereço já tinha um CEP completo diferente" (FR-004): CEPs que falharam não contam.
10. **Testes nunca chamam o serviço real.**
11. **Disponibilidade amarrada aos residentes:** mesma habilitação, mesma dependência de serviço (FR-018).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK com cuidado | OK | Permissão por perfil e por campo no servidor; só o CEP sai; POST; sem log de CEP; contrato FR-012. Registrar o terceiro no aviso de privacidade antes de dado real (R-002) |
| II. Modularidade e fronteiras com fornecedores | OK | OK com ressalva | `CepProvider` pequeno, um adaptador; a lista com reserva é pedido expresso do usuário (Complexity Tracking) |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Revê o "fora de escopo" e o texto do wireframe com autorização (D1–D3) |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos vermelhos e travados; serviço simulado não prova o fornecedor real (cenário manual) |
| V. Integridade, autoria e recuperação | N/A parcial | OK | Sem dado novo; o histórico da 006 cobre as mudanças de endereço; a consulta não grava nada |

## Project Structure

```
backend/app/residents/
  cep.py                      # CepAddress, CepProvider, CepLookup, ViaCepProvider   [stub criado]
  __init__.py                 # ResidentsSettings.cep_providers / cep_timeout        [feito]
  runtime.py                  # CEP_BASE_URL e provedor padrão                       [alterar]
  service.py                  # lookup_cep(actor, cep, target)                       [alterar]
  routes.py                   # POST /api/residents/cep-lookup                       [alterar]
backend/tests/
  contracts/test_007_busca_cep.py                                                   [travado]
  test_residents_cep.py       # adaptador ViaCEP, configuração                       [novo]
frontend/src/features/residents/
  cep.ts                      # mergeCep (puro)                                      [novo]
  useCepLookup.ts             # estado por bloco, pedido, descarte, foco             [novo]
  api.ts                      # residentsApi.lookupCep                               [alterar]
  fields.tsx                  # linha de status sob o CEP                            [alterar]
  ResidentFormPage.tsx        # ligação, uid dos responsáveis, texto removido        [alterar]
  types.ts                    # Contact.uid                                          [alterar]
frontend/src/styles/residents.css                                                   [alterar]
frontend/tests/
  contracts/007-busca-cep.test.tsx                                                  [travado]
  unit/residents-cep.test.tsx                                                       [novo]
  unit/residents-validation.test.tsx   # filtrar o POST do salvamento                [alterar]
  e2e/access/cep.spec.ts                                                            [novo]
frontend/playwright.access.config.ts   # servidor de CEP falso e CEP_BASE_URL        [alterar]
scripts/dev/fake-cep.py                                                             [novo]
.github/workflows/ci.yml               # trava da 007                                [alterar]
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Constitution II pede não antecipar segundo fornecedor: `CepLookup` aceita uma lista | O usuário pediu "deixar preparado para fallback para serviço pago" (FR-014, US3) | Um único provedor injetado exigiria mexer em prazo, erros e testes quando a reserva chegar. Nada de segundo fornecedor é implementado |

## Estratégia de Testes

Prioridade: unitário → contrato → E2E → manual.

**Contratos travados (5 casos):**

| Arquivo | Caso | Origem | Saída vermelha hoje |
| --- | --- | --- | --- |
| `frontend/tests/contracts/007-busca-cep.test.tsx` | `US1/AC1 … preenche o endereço e leva ao número` | US1/AC1, FR-001/002/005/013 | `expected '' to be 'Rua Fictícia'` |
| idem | `US1/AC3 … só um CEP novo busca…` | US1/AC3, FR-003/004 | `expected 'Rua Antiga' to be 'Rua Nova'` |
| idem | `FR-008 FR-010: resposta atrasada…` | FR-008, FR-010 | `expected false to be true` (nenhuma consulta é feita) |
| `backend/tests/contracts/test_007_busca_cep.py` | `test_us3_fr013_fr014_…` | US3, FR-013/014 | `assert 405 == 200` |
| idem | `test_fr012_fr018_constitution_…` | FR-012/018, Constitution I | `assert 405 == 401` |

**Limite do verificador:** a trava usa um runner por vez. Ela conta os 3 casos Vitest e confere o SHA256 dos **dois** arquivos; os 2 casos pytest não entram na contagem nem na checagem automática de `skip` (R-006).

Comandos:

```powershell
npm.cmd --prefix frontend test -- tests/contracts/007-busca-cep.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_007_busca_cep.py --basetemp=.test-tmp/<nome-novo>
node scripts/check-contract-tests.cjs --slug 007-busca-cep
```

Fora dos contratos (o executor escreve): adaptador ViaCEP com resposta simulada (`erro` booleano e texto, HTTP 400/500, corpo inválido, valores longos, UF desconhecida); `CEP_BASE_URL`; `mergeCep`; responsáveis (dois blocos, remoção durante a busca, copiar endereço); avisos; E2E com o CEP falso em 390/768/1440, teclado e 200%. Manual: serviço real e SC-002 (quickstart §3).

Comandos-base: `pytest backend/tests` (pela Bash, com `TEST_DATABASE_URL`), `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`), `run typecheck`, `run lint`, `run build`, `ruff check`/`format --check`, `npm.cmd run test:e2e:access`.

## Estado Atual

| Área | Estado |
| --- | --- |
| Servidor e telas | Prontos, com os campos do CEP bloqueados e "Corrigir endereço" |
| Contratos | 5 verdes, trava íntegra |
| E2E, segurança e documentação | Concluídos (a revisão de segurança é anterior à Phase 5, que só muda a tela e uma linha do salvamento) |
| Publicação | Nenhuma; commit pendente de pedido |

## Riscos e Decisões

- **R-001 (médio):** serviço gratuito sem garantia nem contrato; pode ficar fora ou bloquear. Mitigação: preenchimento manual sempre possível; reserva paga prevista; sem consultas em lote.
- **R-002 (médio, privacidade):** o CEP de residentes e responsáveis vai a um terceiro (junto do IP do servidor). Mitigação: só o CEP; registrar no aviso de privacidade antes de dado real (gate FR-041 da 006).
- **R-003 (médio):** `residents-validation.test.tsx` trata qualquer POST como salvamento e passará a falhar. Mitigação: Resolvido: filtrar por URL `/api/residents` (T011); não é contrato travado.
- **R-004 (médio):** o `uid` dos responsáveis pode fazer um bloco vazio parecer preenchido. Mitigação: Resolvido: `hasData` ignora `uid`; teste na Phase 2.
- **R-005 (baixo):** publicar a 007 leva junto os commits locais não enviados da 006. Mitigação: Resolvido: avisar no pedido de autorização.
- **R-006 (baixo):** a trava não conta os casos pytest. Mitigação: SHA256 trava o arquivo; revisar no `sdd-converge`.
- **R-007 (baixo):** prazo de `asyncio.wait_for` não interrompe a thread do `urllib`; o `timeout` do socket a encerra. Mitigação: Resolvido: o `runtime.py` passa o mesmo prazo ao adaptador.
- **R-008 (decisão, Phase 1):** o adaptador não segue redirecionamento (levaria o CEP a outro endereço) e trata resposta sem nenhum campo de endereço como falha (mudança de formato do fornecedor vira aviso, não preenchimento vazio).
- **R-009 (decisão, Phase 2):** o prefixo dos ids do bloco é calculado quando a resposta chega, e não quando a busca começa, porque a posição de um responsável muda ao remover outro.
- **R-010 (correção após teste do usuário, 2026-12-07):** "escrevo o CEP, dou Tab e não preenche". Duas causas reproduzidas no navegador: texto colado com ponto ou espaço perdia dígitos no `maxLength` 9 (agora 16, a máscara fica com 8); e redigitar o mesmo CEP com o endereço apagado não buscava. Ajusta a Invariante 9: com o mesmo CEP, se faltar logradouro, cidade ou UF, busca de novo e **só completa o que está vazio** (número e complemento nunca são limpos). Endereço completo continua sem nova busca.
- **R-011 (mudança de requisito, 2026-12-07):** o usuário pediu o bloqueio dos campos preenchidos (spec FR-019, D4). Substitui a regra "continuam editáveis" da FR-006 original. Risco: dado errado do fornecedor ficar travado; mitigado por "Corrigir endereço". Enviado só o estado da tela: nada novo é gravado e o servidor não impõe o bloqueio.
- **R-012 (defeito da 006, corrigido na 007, 2026-12-07):** editar com `contacts: []` (o que a tela sempre envia) respondia 500: residente sem responsável não podia ser editado, nem o último removido. Causa: a validação devolve `None` para lista vazia e `merge_contacts` o percorria. Mitigação: Resolvido: `changes["contacts"] or []` em `service.py`, com regressão. **A prévia publicada (006) ainda tem o defeito.**
- **R-013 (CRITICAL do converge, 2026-12-07):** salvar com um perfil que não vê nada de um responsável o apagava sem aviso (a tela descarta o bloco só com `id` e o servidor tratava a omissão como exclusão). Existia na 006 com dois ou mais responsáveis; o T024 estendeu ao caso de um só. Mitigação: Resolvido: `merge_contacts` preserva o que o perfil não vê, com regressão (T025).

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-07 | Phase 0 | Protótipo e capturas dos avisos sobre a tela real, sem alterar o produto | Aprovação do usuário |
| 2026-12-07 | Phase 1 (US1) | Aprovado o desenho; servidor e endereço do residente prontos, 5 contratos verdes | Teste do usuário; responsáveis |
| 2026-12-07 | Phase 2 (US2) | Busca em cada responsável, `uid` estável, cópia sem busca | Navegador (E2E) |
| 2026-12-07 | Phase 3 (US3) | Reserva documentada no README; contrato `us3` verde | - |
| 2026-12-07 | Phase 4 | E2E com CEP falso, CI, revisão de segurança e documentação; gate completo verde | Conferência com o serviço real; decisão sobre o bloco que fecha |
| 2026-12-07 | Correção pós-teste | CEP colado e mesmo CEP redigitado passam a preencher (R-010) | Confirmação do usuário |
| 2026-12-07 | Phase 5 | Usuário confirmou a correção e pediu bloqueio; decisões registradas e protótipo apresentado | Aprovação do desenho (D4) |
| 2026-12-07 | Phase 5 | Bloqueio implementado; corrigido o erro 500 ao editar sem responsáveis (da 006) | Confirmação do usuário |
| 2026-12-07 | Phase 6 (convergência) | Corrigida a exclusão silenciosa de responsável (R-013); gates completos verdes | SC-002 na prévia (T027) |

PRÓXIMO: publicar na prévia (autorizado em 2026-12-07) e medir o SC-002 (T027).

## Arquivos Principais

- `frontend/src/features/residents/useCepLookup.ts`, `cep.ts`
- `frontend/src/features/residents/ResidentFormPage.tsx` (`ContactsEditor`), `types.ts`
- `frontend/tests/unit/residents-cep.test.tsx`

## Cuidados para Retomada

- A CSP de `/app/**` bloqueia `<style>` injetado; no protótipo foi usado `adoptedStyleSheets`.
- Vitest pelo PowerShell em `J:\NeoNurHome`: pela Git Bash a letra minúscula quebra todas as suítes.
- Um servidor local já aberto (porta 8000) precisa ser reiniciado para ter a rota nova.

## Resultado Final

Convergida tecnicamente em 2026-12-07. Publicação, medição com o serviço real e aceite são registrados à parte.

**Construído:** busca de endereço pelo CEP no residente e em cada responsável, feita pelo servidor (`POST /api/residents/cep-lookup`, ViaCEP, reserva paga prevista e não implementada), com permissão por perfil, avisos aprovados, campos do CEP bloqueados com "Corrigir endereço" e CEP falso no E2E.

**Diferente do plano original:**

- Campos preenchidos passaram de editáveis a bloqueados, a pedido do usuário (FR-019, R-011).
- Mesmo CEP redigitado com endereço incompleto busca de novo e só completa o vazio (R-010, ajusta a Invariante 9 e o caso de borda "o endereço salvo só muda se o usuário alterar o CEP").
- Campo de CEP aceita texto colado com ponto ou espaço (R-010).
- O adaptador não segue redirecionamento (R-008); o prefixo do bloco é resolvido na resposta (R-009).
- Dois defeitos da 006 foram corrigidos aqui: erro 500 ao salvar sem responsáveis (R-012) e exclusão silenciosa de responsável oculto para o perfil (R-013).

**A tabela de divergências da spec** ainda diz "desenho a aprovar" em D3 e D4: os dois foram aprovados pelo usuário em 2026-12-07 (`evidence.md`).

**Aberto:** SC-002 na prévia (T027); roteiro manual completo com o serviço real, leitor de tela e celular físico; R-001 (serviço gratuito sem garantia); R-002 (citar a consulta de CEP no aviso de privacidade antes de dado real); R-006 (a trava não conta os casos pytest, que passam). Fora do escopo: o bloco "Endereço do responsável" fecha ao apagar o único campo (registrado no backlog).
