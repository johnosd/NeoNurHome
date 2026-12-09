# Evidências — 011 Associação e agendamento de cuidados no residente

## T001 — Wireframe `#care-residents` / `#care-plan` × spec (2026-12-09)

Fonte: `.docs/design-system/wireframes/wireframes-casa-belotti.html` (`B.pages['care-residents']`, `B.pages['care-plan']`).

| # | No wireframe | Na spec 011 | Delta (autorizado pela spec) |
| --- | --- | --- | --- |
| 1 | Aba "Residente" dentro do módulo Cuidados, com um cartão por residente e busca de residente | A associação fica **no perfil do residente** (seção "Cuidados"); sem lista de todos os residentes no módulo | Sai a tela `#care-residents`; entra a seção no perfil (FR-001, Clarificações) |
| 2 | Barra de abas Rotina \| Residente \| Cuidados | Sem abas; o menu abre direto o catálogo | Sai `CareTabs` (FR-004, substitui a FR-003 da 010) |
| 3 | Um cronograma por associação: dias da semana (com "Todos os dias") + lista de horários | 1 a 10 **agendamentos** por associação, cada um com recorrência própria: todos os dias, dias da semana, dias do mês, data única; 1 a 12 horários | Editor ganha vários agendamentos, dias do mês e data única (FR-008 a FR-010) |
| 4 | Horários em campos `time` separados, um por linha, com lixeira | Horários como etiquetas em ordem crescente, com "Adicionar horário"; repetido recusado | Etiquetas de 44 px (FR-010, FR-031) |
| 5 | Prévia "nos 7 dias a partir de…" com contagem | Resumo em frase + próximos 5 horários, respeitando início, fim e pausa | Bloco "Conferir antes de salvar" (FR-012) |
| 6 | Sem aviso de horário em comum | Aviso de sobreposição; o horário conta uma vez | Aviso no bloco de conferência (FR-011) |
| 7 | Interruptor ativo/inativo na linha | Situação calculada: futuro, ativo, pausado (com retomada opcional), encerrado | Interruptor vira ações Pausar/Retomar/Encerrar/Reabrir no ⋯ (FR-014 a FR-016) |
| 8 | Lixeira direta na linha ("Remover este cuidado?") | Excluir com confirmação, no ⋯; encerrar é o caminho normal | Exclusão movida para o ⋯ (FR-017) |
| 9 | "Esta associação mantém a versão N do formulário" | Versão presa + aviso de versão nova com o que mudou e "Atualizar para a versão N" | Aviso e ação na linha aberta (FR-019 a FR-021) |
| 10 | Rascunho guardado na sessão ("Rascunho nesta sessão") | Sem rascunho depois de sair; aviso ao sair | Sem rascunho (FR-026) |
| 11 | Botão "Ver rotina" no cartão do residente | Rotina é outra feature | Fora (Out of Scope) |
| 12 | Cuidador não diferenciado | Cuidador só consulta: sem Associar, Editar, ⋯ e Atualizar | Ações só para gestor/enfermeiro (FR-002, US3) |
| 13 | Catálogo sem uso por residente | "Usado por N residentes", exclusão recusada e aviso ao desativar | Catálogo ganha a contagem e os diálogos (FR-022 a FR-024) |

Mantidos do wireframe: campos de vigência (início obrigatório, término opcional, "Em branco: sem término"), observações opcionais, identificação do residente no topo do editor, barra de salvar fixa, estado vazio com orientação.

## T002 — Protótipo (2026-12-09)

- Arquivo: `.docs/prototipos/cuidados-residente/index.html` (moldura e tokens do protótipo aprovado da 010; dados fictícios; "agora" fixo em quarta 09/12/2026 09:00).
- Navegação pela barra "Protótipo" no canto: ver como enfermeiro(a)/cuidador(a), nome do item de menu (3 opções), perfil sem cuidados, associar, 3 agendamentos, catálogo.
- Capturas em `.docs/prototipos/cuidados-residente/prints/` (29 PNG, 390/768/1440), geradas com Playwright e conferidas sem rolagem horizontal; perfil e editor também sem rolagem horizontal com texto a 200% em 390 px.

| Captura | O que mostra |
| --- | --- |
| `01-perfil-cuidados-{390,768,1440}` | Seção Cuidados no perfil (primeira, aberta, largura toda), linha aberta com aviso de versão nova, situação, agendamentos, próximos horários e ações; encerrados no fim |
| `02-perfil-cuidador-{390,1440}` | Cuidador: tudo visível, sem Associar/Editar/⋯/Atualizar |
| `03-perfil-sem-cuidados-{390,1440}` | Estado vazio com "Associar cuidado" |
| `04-perfil-pausado-futuro-390` | Pausado com data de retomada e futuro com vigência |
| `05-associar-escolha-{390,768,1440}` | Escolha do modelo: busca, só disponíveis que o residente ainda não tem, com o resumo dos campos |
| `06-associar-3-agendamentos-{390,768,1440}` | Editor com 3 agendamentos, resumo em frase, aviso de sobreposição (07:00) e próximos 5 |
| `07-associar-dias-do-mes-390` | Dias do mês (1, 15, 31) com a nota do mês curto |
| `08-editar-erro-horario-{390,1440}` | Edição com erro de horário repetido junto ao campo |
| `09-pausar`, `10-atualizar-versao`, `11-excluir-associacao` | Diálogos de pausar (retomada opcional), atualizar versão (com o que mudou) e excluir |
| `12-catalogo-sem-abas-{390,768,1440}` | Catálogo sem a barra de abas, "Usado por 3 residentes" |
| `13-catalogo-desativar-em-uso-1440`, `14-catalogo-excluir-recusado-390` | Desativar modelo em uso e exclusão recusada |
| `15-menu-modelos-de-cuidado-1440`, `16-menu-cadastro-de-cuidados-1440` | As outras duas opções de nome do item de menu |

Observação: os campos de data aparecem como `mm/dd/yyyy` nas capturas porque o Chromium sem interface usa o formato do sistema; no navegador em português o formato é `dd/mm/aaaa`.

## T003 — Aprovação

- 2026-12-09: o usuário aprovou o protótipo ("aprovado mantenha cuidados").
- Nome do item de menu do cadastro: **Cuidados** (resolve o [NEEDS CLARIFICATION] da FR-004).
- A seção Cuidados fica **primeira e aberta** no perfil, na largura toda (SC-006).

## T016–T021 — Telas e E2E (2026-12-09)

- Capturas do app real em `screenshots/e2e/` (390, 768 e 1440): `01-perfil-sem-cuidados`, `02-associar-3-agendamentos`, `03-perfil-com-cuidado`, `04-pausar`, `05-catalogo-exclusao-recusada`, `06-logs`, `07-cuidador`, `08-zoom-editor`, `09-zoom-perfil`, `10-teclado`. Conferem com o protótipo aprovado.
- Desvio menor, sem mudança de estrutura: no perfil, "Dados pessoais e endereço" continua aberto por padrão (comportamento da 008); a captura do protótipo o mostrava fechado só porque o foco era a seção Cuidados.
- O texto do catálogo segue o protótipo ("Modelos de formulário que a equipe associa a cada residente, no perfil dele."); o aviso das faixas de exemplo da 010 continua.

## T022 — Acessibilidade (2026-12-09)

- Teclado (E2E `acessibilidade: alvos de 44 px e associação só pelo teclado`, 3 larguras): escolher o cuidado com Espaço, recorrência com as setas, dias com Espaço (`aria-pressed`), horário com Enter, salvar com Enter; a linha do perfil abre com Enter e o menu ⋯ fecha com Esc devolvendo o foco.
- Alvos de toque: todos os botões, links e campos do editor e da seção têm pelo menos 44 px (medido no E2E).
- Leitor de tela: agendamentos e dias em `fieldset`/`legend`; horários adicionados e removidos anunciados em região `aria-live`; janelas com `role=dialog`, `aria-modal`, título ligado e foco preso; erros junto ao campo com `aria-invalid` e `aria-describedby`, foco levado ao campo (FR-026); confirmação de cada ação anunciada na seção.
- Texto a 200% e tela baixa (600 px de altura): sem rolagem horizontal nem botão cortado; a barra de salvar não cobre o campo com foco. O SC-002 da 009 (320 px a 200%) passa com a seção Cuidados no perfil.

## T024 — Quickstart e imagem (2026-12-09)

- Checagens automatizadas do quickstart: todas executadas (ver Registro da Phase 7 em `tasks.md`).
- Cenário ponta a ponta: passos 1, 2, 4, 6, 7 e 9 cobertos pelo E2E nas 3 larguras; 3 (modelo já associado fora da escolha), 5 (versão nova e atualizar) e 8 (residente arquivado sem ações) cobertos pelos contratos e pelo `care-assignments.test.tsx`.
- Imagem: `docker build` + `scripts/smoke-image.py` com `CARE_ENABLED=true` e `false` → passou nos dois.

## T026 — Pendência de produção

- Produção (`51fe00d`) não tem as migrações `0002`, `0003` nem `0004`: aplicar as três antes de qualquer promoção, com autorização do usuário.

## Ajuste aprovado — abas no residente (2026-12-09)

- Pedido do usuário: separar no residente as telas de cadastro da associação de cuidados.
- Protótipo `.docs/prototipos/cuidados-residente/abas.html` (a versão anterior `index.html` ficou intacta para comparar) e capturas em `prints-abas/` (390/768/1440, sem rolagem horizontal, também a 200%).
- Aprovado pelo usuário: abas **Cadastro | Cuidados** logo abaixo do cartão de identificação; o perfil **abre na aba Cadastro**; a aba Cuidados mostra o contador de cuidados ativos; o percentual de preenchimento fica na aba Cadastro; o "Editar" do topo aparece só na aba Cadastro; a aba fica no endereço (`?aba=cuidados`) e o editor de associação volta para ela. SC-006 continua em 2 interações (aba + linha do cuidado).

## T025 — Migração na prévia (2026-12-09)

- Autorizada pelo usuário. `.\infra\db.ps1 -Environment preview -Migrate` (conta `casaderepousobelotti@gmail.com`) → `Migrações aplicadas: 0004_care_assignments` no banco `neonurhome_preview`.

## Publicação na prévia (2026-12-09)

- Autorizada pelo usuário. CI da branch verde em `851c43b` e `30c9404`; `git push origin HEAD:main` (fast-forward `9b29d9d..30c9404`).
- Run `48409393747` (`checks` e `deploy-preview` com sucesso); revisão `neonurhome-preview-00022-cbb`; `/api/public/version` → commit `30c9404`.
- `GET /api/care/residents/<id>/assignments` sem sessão → `401` (rota publicada e protegida).
- Produção (`51fe00d`) sem a feature e sem `0002`/`0003`/`0004`.
