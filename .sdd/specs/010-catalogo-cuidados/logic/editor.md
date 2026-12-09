# Lógica — telas do catálogo (frontend)

Todas as telas ficam em `frontend/src/features/care/`. A estrutura visual só começa depois do protótipo HTML aprovado (T002/T003). Este arquivo fixa o comportamento.

## 1. Módulo ligado e menu

- `Session` (`access/types.ts`) ganha `modules?: { care?: boolean }`. `careOn = session.modules?.care === true`. **Não** há chamada extra à rede para descobrir o módulo, porque o contrato travado da 009 serve 404 para qualquer URL desconhecida e espera "Cuidados" desativado.
- `menu.ts`:
  - `mainMenu(role, residentsOn, careOn = false)`. Com `careOn`, o item `care` vira `{ key: 'care', label: 'Cuidados', to: '/app/cuidados' }`. Os outros módulos continuam desativados.
  - `currentKey` reconhece `/app/cuidados` e `/app/cuidados/**` como `care`.
  - `showBottomBar` devolve `false` em `/app/cuidados/catalogo/novo` e em `/app/cuidados/catalogo/<id>/editar` (formulário, como o cadastro de residente).
- `MobileNav`: a barra inferior continua com Painel, Residentes e Mais; "Cuidados" aparece ativo dentro de "Mais".
- `AccessApp` faz o roteamento por caminho:

| Caminho | Tela |
| --- | --- |
| `/app/cuidados` | `replaceState` para `/app/cuidados/catalogo` |
| `/app/cuidados/catalogo` | `CatalogPage` |
| `/app/cuidados/catalogo/novo` | `TemplateEditorPage` (com `?de=<id>`: duplicar) |
| `/app/cuidados/catalogo/<id>/editar` | `TemplateEditorPage` |
| `/app/cuidados/catalogo/<id>/historico` | `TemplateHistoryPage` |

  - Com `careOn` falso, esses caminhos caem em "Página não encontrada".
  - `routes.ts:titleFor` ganha "Cuidados", "Novo cuidado", "Editar cuidado" e "Histórico do cuidado".
- `CareTabs`: um `nav` "Abas de cuidados" com Rotina, Residente e Cuidados, nessa ordem.
  - Rotina e Residente são `span` com `aria-disabled="true"`, sem `href`, com o texto visível "Em breve".
  - Cuidados é um link com `aria-current="page"`.

## 2. Lista (`CatalogPage`)

- `GET /api/care/templates` uma vez. A busca e as abas filtram na memória.
- Abas "Disponíveis (n)" e "Indisponíveis (n)"; o padrão é Disponíveis.
- A busca usa a mesma normalização do servidor (`definition.ts:normalize`). Sem resultado, aparece a mensagem com "Limpar busca".
- **Lista expansível e paginada** (mudança aprovada em 2026-12-09, protótipo `.docs/prototipos/catalogo-cuidados-lista/`, R-016):
  - cada modelo é uma linha `details`; fechada, mostra **só o título** e a seta. Vários podem ficar abertos; "Expandir todos"/"Recolher todos" vale para os itens da página;
  - aberta, mostra "N campos · Versão V" (com "Indisponível", quando for o caso), a descrição, a lista de campos (rótulo, unidade e resumo: tipo, grupo, faixa, obrigatório) e as ações;
  - ações: "Prévia", que abre `FormPreview` somente leitura e interativa; para quem tem `canEdit`, também "Editar" e "Duplicar" (no celular, "Duplicar" fica no ⋯) e o menu ⋯ com Histórico, Desativar/Reativar e Excluir (este só com `canDelete`, pedindo `confirm`); para o cuidador, Prévia e Histórico;
  - paginação na memória: "Por página" 10 (padrão), 30 ou 50, "Anterior · Página N de M · Próxima" (o `Pager` dos Logs). Buscar, trocar de aba ou de tamanho volta à página 1; trocar de página leva ao começo da lista;
  - uma região `role="status"` anuncia "Mostrando X–Y de N cuidados".
- O aviso "As faixas iniciais são exemplos..." aparece sempre (FR-008).
- No celular, "Criar cuidado" é um botão flutuante ＋, que usa o `--app-bottom-bar` como na 008/009. No PC, é um botão no cabeçalho.
- O estado vazio orienta e, para quem pode editar, oferece "Criar cuidado".

## 3. Editor (`TemplateEditorPage`)

- **Rascunho só em memória** (`useState`). `useUnsavedChanges(dirty)` cobre os links do app, o voltar do navegador, "Sair" e fechar a aba, como na 006. Depois de salvar, a navegação não pergunta.
- **Largura**: uma versão no DOM por largura, nunca duas escondidas por CSS.
  - `useMobile()` usa `(max-width: 767.98px)`.
  - `useMediaQuery('(max-width: 1199.98px)')` define o editor estreito.
  - Sem `matchMedia` (jsdom) vale o PC largo, com prévia lateral.
  - **≥ 1200 px**: duas colunas. A lista de campos com o editor do campo aberto fica à esquerda; a prévia `FormPreview` fica à direita, com `position: sticky`, atualizada a cada mudança.
  - **768 a 1199 px**: alternador "Campos | Prévia" (`role="tablist"`), com os campos em sanfona como no wireframe.
  - **< 768 px**: o mesmo alternador. A lista é compacta (nome, tipo e resumo); tocar num campo abre `FieldSheet` em tela cheia, com "Concluir" e "Remover campo". "Concluir" volta à lista e devolve o foco ao item. Girar o aparelho mantém o rascunho, porque o estado fica no editor e não na folha.
- **Campo novo**: `key = 'f-' + crypto.randomUUID().slice(0, 8)`. Só a tela gera a chave e nunca a muda depois, nem ao renomear ou mover (FR-027).
- **Tipo**: ao trocar, mostra só a configuração do tipo novo. Se o campo tinha faixa ou alternativas, aparece um aviso de que elas não serão salvas (FR-015, edge case).
- **Alternativas** (`OptionChips`): etiquetas com "Adicionar alternativa" (Enter adiciona), ✕ para remover e ‹ › para reordenar, acessíveis por teclado. A repetição é barrada na hora, com a mesma normalização.
- **Grupo** (`GroupPicker`): uma lista com os grupos já usados no modelo, "Sem grupo" e "Novo grupo…", que abre um campo de texto.
- **Reordenar** (`reorder.ts`, função pura `move(list, from, to)`):
  - arrastar pela alça ⠿ com Pointer Events. A alça tem `touch-action: none` para não brigar com a rolagem;
  - "Subir" e "Descer" ficam sempre presentes;
  - depois de mover, o foco fica no campo movido e uma região `aria-live` anuncia "Campo X movido para a posição N".
  - Sem dependência nova.
- **Salvar**:
  - valida no cliente com `definition.ts:validate` (espelho de `definitions.py`, mesmos `reason`);
  - envia `POST` ou `PUT` com um `requestId` novo a cada definição diferente e o mesmo `requestId` ao repetir o mesmo conteúdo;
  - erro `invalid-field` mostra a mensagem junto ao campo `field`, abre o campo (ou a folha no celular) e move o foco para o controle (FR-022);
  - `template-changed` mostra "Este cuidado recebeu uma versão mais recente" com "Recarregar", e nada é sobrescrito;
  - `name-taken` mostra a mensagem no nome.
- **Barra de salvar** fixa no rodapé do editor, com "Descartar" e "Salvar cuidado". Ela usa `rem`, nunca altura fixa em `px` (memória da 009), para não cortar com texto a 200%.
- **Duplicar**: carrega o modelo de origem. O nome vira `"<nome> — cópia"`, todos os campos ganham chaves novas e o rascunho já nasce "sujo".

## 4. Prévia (`FormPreview`)

Renderiza a `Definition` com os controles de preenchimento, que serão reaproveitados pela feature Rotina:

| Tipo | Controle |
| --- | --- |
| texto | `input` |
| texto longo | `textarea` |
| inteiro | `inputmode="numeric"` |
| decimal | `inputmode="decimal"` (vírgula) |
| escolha única | botões de rádio grandes |
| múltipla escolha | caixas de marcação |
| Sim/Não | dois botões |
| horário | `type="time"` |

- Os campos do mesmo grupo ficam num `fieldset` com `legend`.
- Um valor fora da faixa mostra a indicação "Acima/abaixo da faixa de referência (mín. – máx.)", sem bloquear.
- Nada é enviado à rede.

## 5. Histórico (`TemplateHistoryPage`)

Mostra a lista de versões (número, autor, data e hora, resumo em frases: "Campos alterados: Saturação · ordem alterada"). "Ver campos desta versão" busca `/versions/{n}` e mostra a lista de campos somente leitura.

## 6. Logs

`LogsPage` ganha a opção "Cuidados" no filtro de tipo, só com `careOn`. `logText.ts` traduz:

| Tipo | Frase |
| --- | --- |
| `template_created` | "criou o cuidado X" |
| `template_updated` | "salvou a versão N do cuidado X" |
| `template_deactivated` | "desativou o cuidado X" |
| `template_activated` | "reativou o cuidado X" |
| `template_deleted` | "excluiu o cuidado X" |

O autor `Sistema` aparece como está.
