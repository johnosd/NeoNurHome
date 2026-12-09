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
