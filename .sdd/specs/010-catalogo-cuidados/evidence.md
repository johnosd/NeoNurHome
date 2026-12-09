# Evidências — 010 Catálogo de cuidados

## T001 — Wireframe de referência (2026-12-08)

O wireframe `.docs/design-system/wireframes/wireframes-casa-belotti.html` foi aberto no navegador, depois do login de demonstração, nas rotas `#care-catalog` e `#care-template/new`, a 1440 e 390 px. As capturas de comparação ficaram fora do repositório, porque o wireframe já está versionado.

O wireframe mostra:
- cabeçalho "Cuidados" com as abas Rotina, Residente e Cuidados;
- a seção "Modelos de cuidado", com "Criar cuidado", o aviso das faixas e a busca com contagem;
- linhas com nome, "N campos · Versão V", descrição, "Ver campos", "Editar" e "Duplicar";
- um editor em página única, com nome, descrição e a caixa "Disponível para novas associações";
- campos em sanfona (nome, tipo, unidade, grupo em texto livre, "Mínimo/Máximo para alerta", alternativas numa caixa de texto com uma por linha, obrigatória, Subir/Descer, Remover);
- a "Prévia do formulário" recolhida no fim, e a barra "Descartar rascunho" / "Salvar cuidado".

### O que muda em relação ao wireframe

| # | Mudança | Autorização |
| --- | --- | --- |
| 1 | Rotina e Residente desativadas, com "Em breve" (sem link) | Spec, Clarifications (FR-003) |
| 2 | Abas "Disponíveis (n) / Indisponíveis (n)" na lista | Spec FR-005 |
| 3 | "Prévia" e menu ⋯ (Histórico, Desativar/Reativar, Excluir) em cada modelo; cuidador vê só Prévia e ⋯ › Histórico | Spec FR-007 |
| 4 | ＋ flutuante no celular, acima da barra inferior | Spec FR-009 |
| 5 | Tipos múltipla escolha, Sim/Não e horário; "Escolha" vira "Escolha única" | Spec, Clarifications (FR-012) |
| 6 | Alternativas como etiquetas (adicionar com Enter, ✕, ‹ ›) | Spec, Clarifications (melhorias) |
| 7 | Grupo escolhido numa lista ("Sem grupo", grupos já usados, "Novo grupo…") | Spec, Clarifications (FR-017) |
| 8 | Prévia ao lado a partir de 1200 px; alternador Campos/Prévia abaixo disso | Spec, Clarifications (FR-019) |
| 9 | Celular: lista compacta e campo em tela própria com "Concluir" e "Remover campo" | Spec, Clarifications (FR-020) |
| 10 | Alça ⠿ para arrastar, além de Subir/Descer | Spec, Clarifications (FR-018) |
| 11 | Tela de Histórico de versões (nova, sem equivalente no wireframe) | Spec FR-031 |
| 12 | Sem "Como testar esta demonstração" nem as notas de "somente nesta sessão" (são da demonstração) | Natureza do wireframe |
| 13 | **A caixa "Disponível para novas associações" sai do editor**; a situação muda só pelo ⋯ › Desativar/Reativar | **Pedir aprovação (T003):** ativar/desativar não cria versão (FR-029), e misturá-lo ao Salvar criaria versão ou confundiria |
| 14 | **"Mínimo/Máximo para alerta" vira "Mínimo/Máximo de referência"**, com o texto "A faixa só indica valores fora do esperado: o registro nunca é bloqueado e ninguém é notificado." | **Pedir aprovação (T003):** FR-016 e D-008 (faixa informativa, sem alerta) |
| 15 | **No celular, "Duplicar" fica dentro do ⋯** (no PC continua visível); o card mostra Prévia, Editar e ⋯ numa linha | **Pedir aprovação (T003):** os quatro botões não cabem em 390 px sem quebrar a linha |
| 16 | Barra de salvar: "Descartar" e "Salvar cuidado", com a situação "Alterações não salvas"; sem "rascunho nesta sessão" | Spec, Clarifications (sem rascunho guardado, FR-023) |
| 17 | Selo "Modelo pronto" nos 10 modelos que o sistema cria | **Pedir aprovação (T003):** ajuda a distinguir os prontos (FR-033) |

## T002 — Protótipo (2026-12-08)

- HTML navegável: `.docs/prototipos/catalogo-cuidados/index.html`, com os tokens e a moldura da 009. A barra "ver como" no rodapé alterna entre enfermeiro(a), cuidador(a) e catálogo vazio.
- Capturas em `.docs/prototipos/catalogo-cuidados/prints/`:
  - 1440: catálogo, menu ⋯, prévia, Indisponíveis, busca sem resultado, cuidador, editor, editor com escolha, duplicar, histórico;
  - 768: catálogo, editor (Campos) e editor (Prévia);
  - 390: catálogo, "Mais", menu ⋯, prévia, cuidador, editor (lista), folha do campo (número e escolha), histórico.
- Nenhuma tela tem rolagem horizontal nas 3 larguras (`scrollWidth` conferido no script de captura).

## T003 — Aprovação (2026-12-08)

O usuário **aprovou** a estrutura do protótipo (lista, editor nas 3 larguras, folha do campo no celular, histórico). Das mudanças não previstas na spec:

- **Aprovadas:** a situação sai do editor (#13); a faixa vira "de referência" (#14); "Duplicar" fica dentro do ⋯ no celular (#15).
- **Não aprovada:** o selo "Modelo pronto" (#17). Foi retirado do protótipo e das capturas, e a tela **não** o terá. O campo `builtIn` continua na API, mas não aparece na lista.

## T-P3 — Tela do catálogo conferida contra o protótipo (2026-12-09)

Capturas reais (E2E, dados fictícios) em `screenshots/e2e/` (`01-catalogo`, `02-ver-campos`, `03-previa`, `04-menu-acoes`, `05-indisponiveis`, `06-cuidador`, cada uma em `width-390`, `width-768` e `width-1440`), comparadas com `.docs/prototipos/catalogo-cuidados/prints/`.

- Confere: cabeçalho, abas Rotina/Residente "Em breve", seção, aviso das faixas, busca, Disponíveis/Indisponíveis com contagem, cartões, Ver campos, Prévia, menu ⋯, ＋ flutuante e barra inferior em 390; botão "Criar cuidado" no cabeçalho em 768 e 1440. Sem rolagem horizontal nas três larguras (asserção no E2E).
- Diferenças: a ordem da lista é por nome (contrato da API), não a do wireframe; o protótipo trazia um "Curativo" indisponível só de demonstração; sem selo "Modelo pronto".
- Corrigido nesta conferência: em 768 px o resumo de cada campo (coluna automática) espremia o nome em "Ver campos"; abaixo de 1200 px a linha agora empilha nome e resumo.

## T-P4 — Editor e histórico conferidos contra o protótipo (2026-12-09)

Capturas reais (E2E, dados fictícios) em `screenshots/e2e/`: `07-editor-folha` (celular), `08-editor`, `09-editor-previa`, `10-editor-erro` e `11-historico`, cada uma em `width-390`, `width-768` e `width-1440`, comparadas com `.docs/prototipos/catalogo-cuidados/prints/07-*` a `10-*`.

- Confere: alternador Campos | Prévia em 390 e 768, prévia ao lado em 1440, lista compacta e folha do campo no celular com "Concluir" e "Remover campo", "Mínimo/Máximo de referência" com o texto de que a faixa não bloqueia, barra de salvar fixa com "Descartar" e "Salvar cuidado", histórico com "atual" e "Ver campos desta versão". Sem rolagem horizontal.
- Diferenças aceitas: o aviso de troca de tipo concorda com o número ("a faixa ... não será salva" / "as alternativas ... não serão salvas"); o protótipo dizia sempre "não serão salvas".


## T-P7 — Polimento (2026-12-09)

### T037 — Acessibilidade das telas novas

Verificado no navegador (`care.spec.ts`, 390/768/1440) e nos testes de unidade:

- **Teclado:** a varredura por Tab percorre o catálogo sem armadilha e todo foco tem anel visível (o anel padrão do navegador conta). A janela da Prévia prende o foco (30 Tabs seguidas ficam dentro), fecha com Esc e devolve o foco ao botão que a abriu. A folha do campo (celular) faz o mesmo e "Concluir" devolve o foco ao item. O menu ⋯ fecha com Esc e devolve o foco ao botão.
- **Leitor de tela:** contagem da lista em `role="status"`; abas com `role="tab"`, `aria-selected` e painel; "Desativado/Reativado/Excluído" e "movido para a posição N" anunciados em regiões `aria-live`; erro de campo com `aria-invalid` e mensagem ligada ao controle; grupos de escolha em `fieldset`/`legend`; botões só de ícone com nome ("Mais ações de X", "Arrastar X para reordenar", "Subir X", "Descer X").
- **Alvos de 44 px:** botões, abas e "Ver campos" da lista medidos (≥ 43,5 px) nas três larguras. Exceção conhecida, do protótipo aprovado: as etiquetas ‹ › ✕ das alternativas têm 32 px (acima dos 24 px do WCAG 2.2 AA).
- **Texto a 200%:** sem rolagem horizontal e sem botão cortado na lista, no editor e na folha. A captura achou três defeitos, corrigidos: abas do módulo e abas Disponíveis/Indisponíveis estouravam a largura (agora descem de linha), o rodapé da folha cortava "Concluir" (agora quebra linha) e a barra de salvar podia cobrir o controle focado (agora o editor rola sozinho).
- **Tela baixa (520 px):** a barra de salvar não cobre o campo que recebe foco.
- **Achado de acessibilidade corrigido:** Subir/Descer saíam do DOM visível no celular (`display:none`), contra a FR-018; agora ficam fora da vista, mas alcançáveis por teclado e leitor, e aparecem ao receber foco (R-014).
- **Menu ⋯ no celular:** o último cartão ficava com o menu atrás da barra inferior; agora o menu abre para cima e fica acima da barra.
- Não coberto por ferramenta: leitor de tela real (NVDA/TalkBack) e dedo em aparelho real (recomendado, não é gate).

### T041 — Quickstart de ponta a ponta

- Passos 2 a 4, 6 e 7 e o item 8 (celular, texto a 200%): cobertos pelos três specs E2E contra PostgreSQL local (`neonur_e2e`).
- Passo 5 (duas abas, versão mais recente): coberto por `care-editor.test.tsx` (conflito, "Recarregar", nada sobrescrito) e pelo contrato us3 e pela conformidade em PostgreSQL; não repetido no navegador com duas abas.
- Passo 9 (módulo desligado), executado ao vivo com `CARE_ENABLED=false`: sem sessão 401; com sessão `GET /me` traz `modules.care: false`, `GET /api/care/templates` responde 503 `care-unavailable` e `GET /api/logs?kind=care` volta vazio.

### T042 — Imagem

`docker build --build-arg APP_COMMIT=<sha> -t neonurhome:local .` e `scripts/smoke-image.py http://127.0.0.1:18881 com-banco` passaram com o módulo ligado e com `CARE_ENABLED=false`; `GET /api/care/templates` sem sessão responde 401 nos dois casos.

### T044 — Pendências de produção (não executadas)

- Aplicar `0002_residents` **e** `0003_care` no banco de **produção** antes de qualquer promoção (a partida confere a última migração, mesmo com o módulo desligado). É mudança na nuvem: exige autorização.
- `CARE_ENABLED` continua ausente na produção (módulo desligado por padrão).
- Confirmar com o cliente o R-001 (o "catálogo de cuidados" é o que o termo de escopo chama de "ficha padrão"?) e validar as faixas de exemplo dos modelos prontos com a equipe de enfermagem antes de qualquer uso real.
- Passada num telefone real para arrastar com o dedo (R-007): recomendada.

### T038 — V9 do wireframe (arquivo separado)

- `.docs/design-system/wireframes/wireframes-casa-belotti-v9.html` = o V8 atual mais o bloco `scripts/dev/v9-block.js` (CSS do protótipo aprovado, escopado em `.v9c`, com `@container viewport` no lugar de `@media`). Regerar: `python scripts/dev/build-wireframe-v9.py`. O `wireframes-casa-belotti.html` não foi tocado.
- Telas novas: Cuidados (catálogo, abas Rotina/Residente "Em breve", busca, Disponíveis/Indisponíveis, Prévia, menu ⋯, ＋ no celular), Cadastro de cuidado (PC largo com prévia ao lado, alternador no tablet e no celular, folha do campo no celular, "Mínimo/Máximo de referência", situação fora do editor, sem selo) e Histórico do cuidado. Dados de demonstração; salvar, desativar, reativar e excluir funcionam na sessão.
- Capturas: `.docs/design-system/wireframes/capturas-v9/` (1440, 834 e 390).
- Comparação antes/depois por renderização de todas as rotas (1440 e 390 px): 16 telas idênticas; 8 telas da moldura V8 (`admin`, `residents`, `resident-new`, `resident`, `users`, `qr`, `profiles`, `logs`) diferem só no destino do item "Cuidados" do menu (`#care` → `#care-catalog`); mudam as telas de cuidados e a nota do mapa. Sem erro de console.

### Lista expansível e paginada (mudança aprovada, R-016)

- Pedido do usuário em 2026-12-09: lista expansível, depois "só o título" na linha e paginação de 10, 30 e 50. Protótipo aprovado em `.docs/prototipos/catalogo-cuidados-lista/index.html` (capturas em `prints/`, 1440, 768 e 390; o atalho "muitos cuidados (61)" simula uma lista longa). Aplicado em `CatalogPage.tsx` e `styles/care.css`.
- Linha fechada: só o título. Aberta: resumo e situação, descrição, campos e ações. "Expandir todos" vale para a página. `Pager` e tamanhos iguais aos dos Logs; "Por página" ao lado da contagem ("Mostrando X–Y de N cuidados").
- Achado na revisão do protótipo, já tratado na tela real: no celular o ＋ flutuante cobria o "Próxima" no fim da lista; a paginação reserva espaço embaixo (84 px).
- Testes: `care-catalog.test.tsx` (23: linhas, expandir todos e 5 casos de paginação), E2E `care-catalog`, `care-editor` e `care` ajustados (o cuidado se acha pela busca e se abre antes das ações; o 44 px agora cobre `summary` e o `Pager`).
- V9 do wireframe regerada com a mesma lista (botão de demonstração para simular 60 cuidados).

### Convergência (2026-12-09): C1 a C3 resolvidos, C4 e a decisão das etiquetas abertos

- C1 (FR-035): alça de arrastar a 44 px, com medição no editor (`care.spec.ts`). **Aberto:** as etiquetas ‹ › ✕ continuam com 32 px (protótipo aprovado); precisam de decisão do usuário, porque 44 px muda o desenho.
- C2 (SC-007): coberto por teste E2E de 3 interações.
- C3 (edge case): coberto por teste de desligar e religar o módulo com modelos já criados.
- C4 (SC-001): **aberto**, medição manual no celular com uma pessoa (T048). Registrar aqui o tempo, as tentativas e as dificuldades.

- **Decisão do usuário (2026-12-09), T049:** as etiquetas ‹ › ✕ das alternativas ficam com **32 px**, como no protótipo aprovado. Exceção aceita à FR-035 (acima dos 24 px do WCAG 2.2 AA); nenhuma mudança de código.

### T043 e publicação na prévia (2026-12-09)

- Autorização do usuário: "mantenha e publique no preview assim eu posso testar" (inclui a migração, pré-requisito da imagem nova, R-002).
- Migração: `.\infra\db.ps1 -Environment preview -Migrate` (conta `casaderepousobelotti@gmail.com`, projeto `app-casa-repouso`, banco `neonurhome_preview`): "Migrações aplicadas: 0003_care". Antes só existiam `0001` e `0002`.
- Publicação: `git push origin feature/cuidados:main` (avanço simples de `2e6fb19` a `9b29d9d`, 8 commits). CI run `48337143225`: na primeira passada falhou um teste da 004 (`session.spec.ts` FR-021, teclado na entrada, 768 px: "Senha" não recebeu foco), fora do que a 010 toca e que passou nas três larguras no E2E local completo; reexecutado só o que falhou, passou, e o `deploy-preview` terminou ("Deploy preview by digest" e "Verify preview" ok). **Instabilidade registrada, não resolvida:** investigar a corrida de foco do teclado na tela de entrada em 768 px.
- Conferido depois, só leitura: serviço `neonurhome-preview`, revisão `neonurhome-preview-00021-vt4`, `GET /api/public/version` com commit `9b29d9d1b2a56a186131310dc3e3197cd11db861`, `GET /api/care/templates` e `GET /api/logs` sem sessão respondem 401.
- Produção intacta (`51fe00d`): nem a 010 nem as migrações `0002` e `0003` estão lá (T044).
- Falta o teste do usuário na prévia (com contas fictícias): catálogo, editor, histórico, Logs e a medição do SC-001 no celular (T048).
