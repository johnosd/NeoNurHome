# Evidências — 009-tela-inicial-menu

## Aprovações do usuário

| Data | O quê | Onde | Resposta |
| --- | --- | --- | --- |
| 2026-12-08 | Protótipo PC e tablet: barra lateral (captura), Configurações com Contas · Perfis de acesso · Logs, trilho de ícones entre 768 e 1199 px | `.docs/prototipos/tela-inicial/index.html`; `prints/1-visao-geral-1440.png`, `2-menu-perfil-1440.png`, `4-visao-geral-1024.png` | "Aprovado" |
| 2026-12-08 | Protótipo celular (D9): topo com marca e círculo do perfil; Cadastrar e Localizar em largura total; total de ativos em cartão; barra Painel · Residentes · Mais; folha "Mais" (Módulos acinzentados, Configurações, Sua conta) | `prints/5-visao-geral-390.png`, `6-mais-390.png`, `7-residentes-390.png`, `9-sem-residentes-390.png` | "Aprovado" |
| 2026-12-08 | Logs: filtros (Tipo, Pessoa da equipe, Residente, De, Até), tabela no PC, "Filtros" + atalhos + cartões no celular, abas de Configurações no topo | `prints/3-logs-1440.png`, `8-logs-390.png` | "Aprovado" |
| 2026-12-08 | D8 (textos): subtítulo "Cadastre um residente ou localize quem você procura.", número "Residentes ativos", chip com nome e perfil reais | protótipo | "Aprovado" |

Gate FR-021 cumprido nesta data (sessão do `sdd-plan`).

## Execução

### Decisões no início da execução (2026-12-08)

- **Contas:** manter as ações atuais ("editar" = Alterar perfil; "bloquear" = Desativar). Spec corrigida (FR-004a); edição de nome/usuário em Ideias Futuras.
- **Perfis de acesso com residentes desligados (produção):** esconder o item.
- **Visão geral sem residentes:** subtítulo "Boas-vindas à área da equipe." (a captura 9 dizia "Bem-vinda") e o aviso abaixo.
- **Nome na marca:** "Casa de Repouso Belotti" (`institution.name`), em vez de "Casa Belotti" do protótipo (R-005 resolvido).

### Linha de base (2026-12-08, antes da implementação)

| Verificação | Resultado |
| --- | --- |
| Travas 001–009 | íntegras |
| `typecheck`, `lint` | limpos |
| Vitest | 266 passam; falham os 3 contratos 009 |
| pytest com `TEST_DATABASE_URL` | 427 passam; 5 falham: 2 contratos 009 e 3 de `test_release_script.py` (R-007, só no Windows) |
| `ruff check` e `ruff format --check` | limpos |

### Aprovações e decisões no fim da execução (2026-12-08)

- **Wireframe V8:** aprovado ("Gravar a V8"), a partir da cópia navegável e das capturas; o painel anterior ficou como "Painel com cuidados (futuro)". Gravado em `.docs/design-system/wireframes/`, capturas em `capturas-v8/`.
- **Rolagens laterais anteriores à 009** (Perfis de acesso em 320/390 px; filtro de Contas em 320 px a 200 %): "Corrigir agora".

### SC-002: o que a comparação mostrou

Medido no build anterior à 009 (`git archive HEAD`) e no atual: Perfis de acesso e o filtro de Contas já rolavam antes; a tabela de Contas em 1024 px a 200 % **passou a rolar por causa da barra lateral**. Os três casos foram corrigidos (a tabela rola no próprio quadro; o filtro encolhe) e medidos com rolagem zero.

### Revisão de segurança da superfície nova (`GET /api/logs`, T039)

| Item | Resultado |
| --- | --- |
| Perfil | `ManagerPrincipal`: sem sessão 401, enfermeiro e cuidador 403, senha temporária 403 (contrato pytest 2, `test_logs.py`, E2E `audit.spec.ts`) |
| Eco da entrada | `/api/logs` em `INTERNAL_API`: todo 422 devolve só `invalid-request` (`test_logs.py`, 8 parâmetros) |
| Cache | `Cache-Control: no-store` |
| Segredos | `detail` só com as chaves permitidas e até 40 caracteres (`public_detail`, o mesmo do registro de acessos); nada digitado no login aparece |
| Dados de residente | só o gestor; `changes` passa por `mask_changes`; mesmos dados do histórico que o gestor já vê |
| SQL | parâmetros nomeados, sem interpolação; `account`/`resident` validados como UUID; cursor validado; `limit` de 1 a 200 |
| Escrita | só leitura: uma consulta `SELECT`, sem migração; tabelas de origem continuam só de anexar |
| URL | leva só ids, datas e cursor opaco (nenhum nome ou dado pessoal) |

Limite conhecido: a consulta ordena por data sem índice próprio (R-003).

### Verificação final (2026-12-08)

| Verificação | Resultado |
| --- | --- |
| Contratos 009 | 3/3 Vitest e 2/2 pytest verdes |
| Travas 001–009 | íntegras (009 incluída no CI) |
| `typecheck`, `lint`, `build` | limpos |
| Vitest | 302/302 |
| pytest com `TEST_DATABASE_URL` | 447 passam, 0 pulados; 3 falhas de `test_release_script.py` (só no Windows, anteriores à 009) |
| `ruff check` e `ruff format --check` | limpos |
| E2E da área (`test:e2e:access`, porta 8770) | 76 passam; 17 pulados por serem de outra largura |
| E2E da landing (`test:e2e`) | 54/54 |
| Imagem Docker local | smoke sem banco e com banco; `/api/logs` responde 503 sem banco e 401 sem sessão |

Capturas do E2E em `screenshots/e2e/`, conferidas com o protótipo aprovado (a marca usa "Casa de Repouso Belotti", como decidido).

**Diferenças do que foi entregue em relação ao que existia:** Logs mostra 50 eventos por página, sem o seletor "Por página" do registro de acessos antigo, e o filtro por usuário digitado virou "Pessoa da equipe" (seleção).

**Não verificado:** celular real (área segura da barra e do ＋); CI no Linux; prévia na nuvem.

### Convergência: decisões (2026-12-08)

- **SC-001:** aceitos 2 cliques no PC para Perfis de acesso, Logs e Alterar senha; texto da spec ajustado.
- **Diferenças do protótipo em Logs:** as três aprovadas ("— → usuário" em "Entrada recusada"; "Anterior"/"Próxima" nas pontas; "Período: todo").
- **FR-011 em telas baixas:** escolhida a opção B (menu compacto), a partir de imagens de "hoje", A (rodapé fixo, menu rola) e B em 1366×657 e 1024×650. Ajuste sobre a imagem aprovada: no PC, o espaço entre ícone e texto do rodapé continuou o normal (10 px).
- **Sem residentes:** o endereço de Perfis de acesso leva a Contas (sem tela nova).
- **Filtros de Logs (T046):** corrigido o campo de data que encostava no "Filtrar" e devolvidas as três colunas do protótipo no tablet (capturas conferidas em 390, 1024 e 1366 px).

### Segunda convergência: texto ampliado (2026-12-08)

- A verificação anterior media só rolagem lateral e deixou passar texto cortado. A nova (`shell.spec.ts`) mede altura e largura dos campos, o rodapé da barra, a barra do celular e as abas, em 320, 390, 768, 1024, 1200, 1366 e 1920 px; falhou antes da correção e passa depois.
- Corrigidos também dois cortes no tamanho normal, vistos na comparação de capturas: data em 1200 px e a aba "Logs" em 320 px.

### Publicação na prévia (2026-12-08)

- Autorizada pelo usuário ("publicar previa"). Primeiro CI (`4ff72e0`, execução 48176694808): falhou na trava da 009 e nada foi publicado (R-014).
- Emenda da trava aprovada pelo usuário: só o SHA-256 de um arquivo, sem mudança de conteúdo.
- **Publicada na prévia** em 2026-12-08: commit `496bb4d`, CI 48177651490 (imagem `sha256:cd5e441d495a…`). No Linux: Vitest 304/304; pytest 449 passam e 1 pulado (teste exclusivo do Windows; as 3 falhas de `test_release_script.py` não ocorrem lá, R-007); E2E da landing 54/54 e da área 78 passam, 21 pulados por largura; smoke da imagem sem e com banco.
- Conferido de fora: `/api/public/version` com o commit, `/api/logs` sem sessão 401, `/app/logs` redireciona para a entrada com o retorno, `noindex`.
- Sem migração nem recurso de nuvem novo. Produção não foi tocada.

### Correção do wireframe V8 (2026-12-08)

- Relato do usuário: o wireframe estava sem as telas de cuidados; só as telas alteradas deviam ser atualizadas. A V8 tinha posto a moldura nova em todas as telas, com os módulos acinzentados e sem link, e tirado "Cuidados" da barra do celular.
- Corrigido: a moldura nova vale só para Visão geral, Residentes (lista, cadastro, perfil, QR), Contas, Perfis de acesso e Logs; nelas os módulos são links. Comparação com a V7 em 1440 e 390 px: as telas de cuidados, medicação, materiais, histórico e relatório (17) idênticas pixel a pixel.
