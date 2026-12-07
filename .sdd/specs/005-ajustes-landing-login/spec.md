# Feature Specification: Ajustes de conteúdo da landing e login fiel ao wireframe

**Feature Branch:** `005-ajustes-landing-login`  
**Created:** 2026-12-07  
**Status:** Convergida

## Context

O cliente enviou ajustes em `.docs/ajustes-landing-login.md` depois de ver a landing publicada e a tela de login (feature 004). Há dois grupos de pedidos:

1. **Conteúdo da landing**: textos novos para os serviços de "Como podemos cuidar", remoção do serviço "Diária" (que é o mesmo que Day Use), novo texto do bloco "Sobre", remoção do subtítulo do hero e novo horário de atendimento (07:00 às 19:00).
2. **Login**: a tela `/entrar` deve ficar fiel ao wireframe da rota `#login` (`.docs/design-system/wireframes/wireframes-casa-belotti.html`).

O conteúdo de produção (`content/belotti.production.json`) tem aprovação do responsável ligada ao hash do `site`. Qualquer mudança de texto invalida essa conferência: a promoção para produção só pode ocorrer depois de uma nova conferência e de um novo registro de aprovação.

## Scope

### Included

- Hero: remover o subtítulo "Casa de repouso em Contagem e região de BH" (campo `hero.tagline` passa a ausente).
- "Como podemos cuidar": três serviços (Moradia permanente, Moradia temporária, Day Use) com o novo conteúdo, mantendo o acordeão atual. Cada serviço tem parágrafo de abertura, destaque "O que oferecemos:", lista e parágrafo(s) de fechamento.
- Remover o serviço "Diária" e a palavra "diária" como serviço de todo lugar onde aparece (textos visíveis, resumo/SEO, dado estruturado, casca semântica, testes).
- Remover a seção própria "Day Use" (`DayUseSection`), incluindo item de menu/âncora `#day-use` e o espelho no servidor, se houver.
- Bloco "Sobre": substituir o texto por "Cuidado especializado, acolhimento humanizado." seguido de dois parágrafos.
- Horário de atendimento: "Segunda a sexta, 7:00 às 19:00" no texto exibido e 07:00–19:00 no dado estruturado do Google.
- Aplicar o conteúdo nos dois arquivos: `content/belotti.preview.json` e `content/belotti.production.json`.
- Login (`/entrar`): layout em duas colunas e elementos do formulário conforme o wireframe (ver FR-020 a FR-026).
- Atualizar testes, evidências e backlog.

### Out of Scope

- Qualquer mudança no fluxo de autenticação, sessão, rotas ou API de acesso (feature 004).
- Seletor de perfil, credenciais de exemplo, botão "Entrar na demonstração" e nota de rodapé de demonstração do wireframe.
- Aviso "Após entrar, você retornará a …" por QR (não há fluxo de residentes ainda).
- Alterar a fonte de verdade da aprovação: **não** gerar nem alterar `approval` de produção sem conferência do responsável.
- Publicar em produção, mexer em cloud, GitHub ou deploy.
- Outras seções da landing (galeria, contato, responsáveis, mapa) e a ordem das seções, exceto a remoção do Day Use.
- Reescrever textos fora dos listados no pedido.

## Clarifications

### Sessão 2026-12-07

- Q: Uma spec ou duas? → A: Uma feature só, com duas user stories (P1 conteúdo da landing, P2 login).
- Q: O que fazer com a seção própria "Day Use" (`DayUseSection`)? → A: Remover a seção; o item Day Use em "Como podemos cuidar" passa a ser o único texto.
- Q: Tratar "diária" também no SEO? → A: Remover de todo lugar (visível, SEO, dado estruturado, casca semântica e testes).
- Q: Forma final do horário? → A: "Segunda a sexta, 7:00 às 19:00" (dias mantidos); dado estruturado em 07:00–19:00.
- Q: Itens "administração de medicamentos" soltos nas listas de moradia temporária e Day Use? → A: Normalizar (maiúscula e ponto e vírgula) e, na temporária, remover a repetição mantendo só "Cuidados pessoais e administração de medicamentos".
- Q: Estrutura visual dos serviços? → A: Manter o acordeão atual; só o conteúdo interno cresce. A maquete (390 px e 1440 px) deve ser mostrada e aprovada antes da implementação.
- Q: Quais elementos do wireframe entram no login real? → A: Layout em duas colunas (painel de marca à esquerda) e logo + links do formulário (voltar à página institucional e ajuda com o acesso). O subtítulo atual do formulário é mantido, e o aviso de retorno por QR fica fora.
- Q: Alvo da mudança de conteúdo? → A: Preview e produção; a promoção para produção fica bloqueada até nova aprovação do responsável.

## User Scenarios & Testing

### User Story 1 - Conteúdo da landing atualizado (Priority: P1)

O visitante lê os serviços, o "Sobre", o horário e o hero com os textos novos do cliente, sem a palavra "diária" como serviço e sem a seção Day Use duplicada.

**Independent Test:** Abrir `/` no preview em 390 px e 1440 px e conferir cada texto contra `.docs/ajustes-landing-login.md`; rodar os testes do backend e do frontend.

**Acceptance Scenarios:**

1. **Given** a landing do preview, **When** o visitante abre "Como podemos cuidar", **Then** vê exatamente três serviços (Moradia permanente, Moradia temporária, Day Use), nessa ordem, e nenhum "Diária".
2. **Given** o serviço Moradia permanente aberto, **When** o visitante lê o conteúdo, **Then** vê o parágrafo "Um novo lar com cuidado integral…", o destaque "O que oferecemos:", sete itens e o fechamento "Mais do que uma moradia, um lar…".
3. **Given** o serviço Moradia temporária aberto, **Then** vê a abertura "Cuidado e acolhimento por um período determinado…", "O que oferecemos:", oito itens (sem repetição de medicamentos), o parágrafo do período de permanência e "Todo o cuidado da moradia permanente, pelo tempo que você precisar."
4. **Given** o serviço Day Use aberto, **Then** vê a abertura "Cuidado, acolhimento e qualidade de vida durante o dia…", "O que oferecemos:", seis itens, o parágrafo da programação semanal e "Um dia de cuidado, carinho e novas experiências…".
5. **Given** a landing, **When** o visitante rola a página, **Then** não existe a seção própria "Um dia de cuidado, enquanto a família trabalha." nem link de menu para ela.
6. **Given** o bloco "Sobre", **Then** mostra "Cuidado especializado, acolhimento humanizado." e dois parágrafos novos, e não mostra "A Belotti nasceu do sonho…".
7. **Given** o hero, **Then** não mostra "Casa de repouso em Contagem e região de BH".
8. **Given** a seção de contato, **Then** o horário exibido é "Segunda a sexta, 7:00 às 19:00".

### User Story 2 - Login fiel ao wireframe (Priority: P2)

A equipe vê a tela de entrada com o mesmo layout e hierarquia do wireframe, funcionando com usuário e senha reais.

**Independent Test:** Abrir `/entrar` em 390 px e 1440 px e comparar com a rota `#login` do wireframe; entrar com conta fictícia e conferir que o fluxo atual continua funcionando.

**Acceptance Scenarios:**

1. **Given** `/entrar` em 1440 px, **Then** mostra duas colunas: painel de marca à esquerda ("Por perto, em cada cuidado." com a frase de apoio e o símbolo em branco) e formulário à direita.
2. **Given** `/entrar` em 390 px, **Then** o layout se adapta de forma legível, sem rolagem horizontal, mantendo título, formulário e links.
3. **Given** o formulário, **Then** mostra a logo da casa, o título "Acesso da equipe", os campos Usuário e Senha (com mostrar/ocultar), o botão "Entrar", o link "Voltar à página institucional" e a ação "Preciso de ajuda com o acesso".
4. **Given** o clique em "Preciso de ajuda com o acesso", **Then** a pessoa vê orientação para procurar o gestor da casa, sem promessa de recuperação por e-mail.
5. **Given** credenciais válidas, inválidas, senha temporária, bloqueio ou serviço indisponível, **Then** o comportamento e as mensagens continuam os da feature 004.

### Edge Cases

- Um serviço aberto com lista longa em 390 px não pode causar rolagem horizontal nem cortar o texto.
- A âncora `#day-use` pode existir em links salvos: deve cair na landing sem erro (o plano decide se redireciona para `#servicos`).
- O texto "Sobre" tem título e dois parágrafos: com `about` vazio o fallback atual da landing continua válido.
- Horário em dado estruturado e texto exibido devem concordar, para o gate não acusar divergência.
- A casca semântica do servidor (`seo.py`) e o React devem ter os mesmos títulos `h2` e os mesmos serviços; o teste de espelho cobre isso.
- Produção com `approval` desatualizado deve ser **bloqueada** pelo gate (hash diferente), nunca aceita.
- Contratos 001 (H1 e link "Conversar pelo WhatsApp"), 002 e 003 (botão "Acesso da equipe" no rodapé) seguem válidos.

## Requirements

### Functional Requirements

- **FR-001**: O hero DEVE deixar de exibir "Casa de repouso em Contagem e região de BH" no preview e na produção; o campo `hero.tagline` DEVE ficar ausente ou nulo nos dois JSONs.
- **FR-002**: "Como podemos cuidar" DEVE listar exatamente três serviços, nesta ordem: Moradia permanente, Moradia temporária, Day Use.
- **FR-003**: Cada serviço DEVE mostrar parágrafo de abertura, o destaque "O que oferecemos:", uma lista e o(s) parágrafo(s) de fechamento do texto enviado.
- **FR-004**: Moradia permanente DEVE usar o texto enviado: abertura, sete itens (Acompanhamento médico e nutricional; Enfermagem e cuidadores 24 horas; Fisioterapia, terapia ocupacional e musicoterapia; Seis refeições diárias; Administração de medicamentos e cuidados pessoais; Atividades recreativas e de socialização; Serviços de lavanderia e limpeza) e o fechamento "Mais do que uma moradia, um lar onde o cuidado, o respeito e o carinho estão presentes todos os dias."
- **FR-005**: Moradia temporária DEVE usar o texto enviado, com a lista normalizada e sem repetição de medicamentos: itens do item 1 ao 4 como na permanente, depois "Reabilitação física e funcional;", "Cuidados pessoais e administração de medicamentos;", "Atividades recreativas e de socialização;" e "Serviços de lavanderia e limpeza."; seguida dos parágrafos "O período de permanência é definido conforme as necessidades do idoso e mediante consulta à disponibilidade de vagas." e "Todo o cuidado da moradia permanente, pelo tempo que você precisar."
- **FR-006**: Day Use DEVE usar o texto enviado, com a lista normalizada: "Assistência de enfermagem e cuidadores;", "Administração de medicamentos;", "Fisioterapia, terapia ocupacional e musicoterapia;", "Seis refeições diárias;", "Atividades recreativas e de socialização;", "Estímulos físicos e cognitivos."; seguida de "As atividades terapêuticas são realizadas conforme a programação semanal da instituição." e "Um dia de cuidado, carinho e novas experiências, com segurança e qualidade de vida."
- **FR-007**: O serviço "Diária" DEVE ser removido e nenhum texto visível, meta, JSON-LD, descrição SEO ou casca semântica DEVE tratar "diária" como serviço (ex.: "moradia permanente, hospedagem temporária e diária").
- **FR-008**: A seção própria "Day Use" (`#day-use`) DEVE ser removida, assim como seu espelho na casca semântica do servidor e qualquer link de menu para ela.
- **FR-009**: O bloco "Sobre" DEVE exibir "Cuidado especializado, acolhimento humanizado." e os dois parágrafos enviados ("Acreditamos que cada idoso…" e "Unimos conhecimento profissional…"), e DEVE deixar de exibir "A Belotti nasceu do sonho…".
- **FR-010**: O horário de atendimento exibido DEVE ser "Segunda a sexta, 7:00 às 19:00" e o dado estruturado `openingHours` DEVE ser 07:00–19:00 nos mesmos dias.
- **FR-011**: As mudanças de conteúdo DEVEM valer para `content/belotti.preview.json` e `content/belotti.production.json`, com os esquemas Python e TypeScript em sincronia, se algum campo mudar.
- **FR-012**: O valor de `approval` de produção NÃO DEVE ser alterado nem regravado nesta feature. O gate DEVE acusar a aprovação desatualizada e bloquear a promoção até nova conferência do responsável.
- **FR-013**: A estrutura de apresentação dos serviços (acordeão) e a do bloco "Sobre" DEVEM ser mostradas em maquete (390 px e 1440 px, antes/depois) e aprovadas pelo usuário antes da implementação; a aprovação fica registrada em `evidence.md`.
- **FR-014**: O acordeão DEVE continuar funcionando sem JavaScript e com teclado, com um item aberto por vez.
- **FR-015**: A casca semântica servida pelo servidor DEVE refletir os mesmos serviços e textos que o React (mesmos `h2`, mesmos títulos de serviço).
- **FR-016**: Os contratos 001, 002, 003 e 004 DEVEM continuar passando sem editar arquivos travados por hash; se algum teste travado citar "Diária" ou "Day Use", isso DEVE ser reportado ao usuário antes de qualquer mudança.
- **FR-020**: `/entrar` DEVE ter layout em duas colunas em telas largas: painel de marca (símbolo em branco, "Por perto, em cada cuidado." e "Uma rotina organizada por residente, com autoria e histórico de cada registro.") e coluna do formulário.
- **FR-021**: A coluna do formulário DEVE mostrar a logo da Casa de Repouso Belotti acima do título "Acesso da equipe".
- **FR-022**: O formulário DEVE manter o subtítulo atual ("Entre com o usuário que o gestor criou para você."), os campos Usuário e Senha com mostrar/ocultar e o botão "Entrar".
- **FR-023**: O formulário DEVE ter o link "Voltar à página institucional" levando a `/`.
- **FR-024**: O formulário DEVE ter a ação "Preciso de ajuda com o acesso" que orienta procurar o gestor da casa, sem prometer recuperação por e-mail ou cadastro público.
- **FR-025**: Em telas estreitas (390 px) o layout DEVE se adaptar sem rolagem horizontal, mantendo foco e leitura por teclado e leitor de tela (rótulos, `role="alert"` do erro, foco no título).
- **FR-026**: O login NÃO DEVE incluir seletor de perfil, credenciais de exemplo, "Entrar na demonstração" nem a nota de rodapé de demonstração; o fluxo de autenticação da feature 004 permanece intacto.
- **FR-027**: A estrutura da tela de login (duas colunas) DEVE ser mostrada em maquete e aprovada antes da implementação, como a regra de mudança de estrutura exige.

### Key Entities

- **Serviço da landing**: título, parágrafo de abertura, lista "O que oferecemos", parágrafo(s) de fechamento; ordem fixa. Texto do cliente, sem edição além da normalização acordada.
- **Texto "Sobre"**: título curto e dois parágrafos.
- **Horário de atendimento**: texto exibido e `openingHours` estruturado (dias da semana, abre, fecha).
- **Registro de aprovação de produção**: referência e hash do `site` (não alterado nesta feature).

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% dos textos do pedido (serviços, "Sobre", horário, hero) aparecem na landing do preview, conferidos linha a linha contra `.docs/ajustes-landing-login.md`.
- **SC-002**: Zero ocorrências de "Diária" como serviço e zero seções duplicadas de Day Use na landing e na casca semântica.
- **SC-003**: Em 390 px, 768 px e 1440 px, a landing e `/entrar` não têm rolagem horizontal, e o conteúdo aberto de cada serviço é legível por inteiro.
- **SC-004**: Verificação de acessibilidade automática (axe nos E2E existentes) sem novas violações na landing e em `/entrar`.
- **SC-005**: Todos os gates do projeto passam: typecheck, lint, testes unitários e de contrato, pytest, ruff, build e E2E.
- **SC-006**: A promoção para produção permanece bloqueada pelo gate até haver nova aprovação do responsável; o preview não sofre bloqueio.
- **SC-007**: A tela de login lado a lado com o wireframe (390 px e 1440 px) mantém a mesma estrutura de blocos e a mesma ordem de elementos, conforme aprovado na maquete.

## Assumptions

- Os textos do cliente são aplicados sem reescrita, apenas com a normalização de pontuação e de maiúsculas acordada nos itens de medicamentos.
- "Moradia temporária" substitui "Hospedagem temporária" como nome do serviço (pedido usa "moradia temporaria"); o plano confirma nos textos de SEO sem alterar o sentido.
- Os dias de atendimento continuam "segunda a sexta".
- O campo `hero.tagline` já é opcional no esquema; removê-lo não exige mudança no esquema.
- `institution.about` continua sendo uma única string; a divisão em título e parágrafos é decisão do plano (ex.: quebra de linha em blocos), sem novo campo obrigatório.
- A ajuda do login pode ser um aviso na própria tela (ou diálogo), sem nova rota nem API.
- A logo e o símbolo em branco já existem em `frontend/public/brand`; se faltar o símbolo branco, o plano resolve.
- A Constitution e a regra de maquete (`.planning/memory/estrutura-visual-aprovacao.md`) valem: nenhuma estrutura nova é aplicada antes de aprovada.

## Dependencies

- Feature 001 (landing), 003 (SEO e gate), 004 (acesso da equipe); `backend/app/release_gate.py` e `backend/app/seo.py` (espelho dos textos).
- Contratos travados: `frontend/tests/contracts/` e `backend/tests/contracts/` (hash em `contract-tests.lock`).
- Aprovação do responsável pela casa para publicar o conteúdo em produção (fora desta feature).

## References

- `.docs/ajustes-landing-login.md` (pedido do cliente).
- `.docs/design-system/wireframes/wireframes-casa-belotti.html#login`.
- `DESIGN.md`, `PRODUCT.md`, `.docs/design-system/`.
- `.planning/memory/estrutura-visual-aprovacao.md`, `.planning/memory/contratos-e-conteudo.md`.
- `.sdd/specs/003-landing-seo-conversao/spec.md` e `.sdd/specs/004-acesso-equipe/spec.md`.
