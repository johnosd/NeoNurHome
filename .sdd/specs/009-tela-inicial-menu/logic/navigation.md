# Lógica — moldura e navegação (009)

Referência visual: `.docs/prototipos/tela-inicial/` (aprovado em 2026-12-08). Contratos:
`frontend/tests/contracts/009-tela-inicial-menu.test.tsx`.

## Larguras

| Largura | Moldura |
| --- | --- |
| < 768 px (`MOBILE_QUERY` da 008) | topo compacto + barra inferior + folha "Mais"; **sem** barra lateral no DOM |
| 768–1199 px | barra lateral em trilho de ícones (96 px, rótulo abaixo do ícone), topo completo |
| ≥ 1200 px | barra lateral completa (232 px), topo completo |

- A escolha celular × PC é feita **em JavaScript** com `useMobile()` (`features/residents/mobile.ts`),
  renderizando **uma** versão. Nunca renderizar as duas e esconder uma por CSS: os contratos
  (jsdom não carrega CSS) procuram um único link "Cadastrar residente"/"Localizar residente" e
  exigem que a barra lateral não exista no celular. Trilho × completa (768/1200) é só CSS.
- jsdom sem `matchMedia` = PC (mesma regra da 008).

## Itens (função pura, `features/access/menu.ts`)

```ts
type NavItem =
  | { key: 'home' | 'residents'; label: string; icon: IconName; to: string }
  | { key: 'care' | 'medication' | 'materials' | 'history'; label: string; icon: IconName; disabled: true }
  | { key: 'settings'; label: 'Configurações'; icon: 'settings'; to: '/app/equipe'; children: SubItem[] };
type SubItem = { label: 'Contas' | 'Perfis de acesso' | 'Logs'; to: string };

function mainMenu(role: Role, residentsOn: boolean): NavItem[];
function currentKey(path: string): 'home' | 'residents' | 'settings' | null;
function currentSub(path: string): '/app/equipe' | '/app/equipe/visibilidade' | '/app/logs' | null;
function showBottomBar(path: string, limited: boolean): boolean;
```

- Ordem fixa: Visão geral (`/app`), Residentes (`/app/residentes`), Cuidados, Medicação, Materiais,
  Histórico (desabilitados), Configurações (só `role === 'gestor'`).
- Residentes some quando `residentsOn === false` (FR-005), em todo lugar. "Perfis de acesso" também
  some (menu, folha e abas): decisão do usuário na execução.
- Desabilitado: elemento **sem `href`**, com `aria-disabled="true"`, fora da ordem de Tab
  (`tabIndex` ausente), cor `--off`; texto visível só o rótulo (sem "Em breve"); um texto só para
  leitor de tela "(indisponível)" é permitido (FR-003).
- `currentKey`: `/app` → home; `/app/residentes` e `/app/residentes/**` → residents;
  `/app/equipe`, `/app/equipe/visibilidade`, `/app/logs` → settings; o resto → null.
- Subitens de Configurações aparecem na barra completa **só quando `currentKey === 'settings'`**
  (grupo aberto). O próprio item "Configurações" é link para `/app/equipe` (Contas). As três telas
  de Configurações mostram também a sub-navegação em abas `ConfigTabs` (Contas · Perfis de acesso ·
  Logs) no topo do conteúdo — é ela que serve o trilho (tablet) e o celular.
- `showBottomBar`: `false` se `limited` (troca de senha obrigatória) ou se o caminho é
  `/app/residentes/novo`, `/app/residentes/<id>/editar` ou `/app/senha`; `true` no resto (FR-009).

## Barra lateral (≥ 768 px)

- `<aside>` com a marca (link para `/app`; símbolo `/brand/belotti-simbolo.png` colorido por
  `mask-image` em `--bl-bronze` + nome da instituição `site.institution.name`), `<nav
  aria-label="Navegação principal">` com os itens, rodapé com link "Ver página institucional"
  (`href="/"`) e botão "Sair".
- Atual: `aria-current="page"` no item (e no subitem); "Configurações" também recebe
  `aria-current="page"` quando um subitem é o atual.

- Telas baixas (FR-011, convergência): o rodapé nunca sai da tela; se faltar altura, quem rola é o
  menu, com o item atual trazido à vista. Abaixo de 760 px de altura os espaços do menu diminuem.
- Sem residentes, `/app/equipe/visibilidade` redireciona para Contas.

## Topo

- PC/tablet: à esquerda "nome da instituição" + contexto da tela (`/app` → "Painel
  administrativo", como na captura; nas demais, `titleFor(path)`). `titleFor('/app')` passa a
  "Visão geral" (título da aba do navegador); `/app/equipe` → "Contas",
  `/app/equipe/visibilidade` → "Perfis de acesso", `/app/logs` → "Logs". À direita o chip
  (iniciais de `session.name`, nome, `roleLabel[role]`, ⌄). O chip é um `button`
  `aria-haspopup="menu"` `aria-expanded`; o menu tem "Alterar senha" (link `/app/senha`, oculto
  quando `limited`) e "Sair". Fecha com Esc (foco volta ao chip) e clique fora.
- Celular: marca + nome à esquerda; à direita só o círculo das iniciais (mesmo `button` e menu,
  `aria-label` "Conta de {nome}, {perfil}").
- Iniciais: primeira letra das duas primeiras palavras do nome, maiúsculas.

## Barra inferior e folha "Mais" (< 768 px)

- `<nav aria-label="Navegação no celular">` fixa embaixo: links "Painel" (`/app`) e "Residentes"
  (este some com residentes desligados) e `button` "Mais". Atual com `aria-current="page"`; "Mais"
  fica marcado nas telas de Configurações.
- "Mais" abre `role="dialog"` `aria-modal="true"` com nome "Mais opções" (título `h2`): grupo
  Módulos (4 desabilitados), grupo Configurações (gestor: Contas, Perfis de acesso, Logs), grupo
  Sua conta (nome e perfil, "Alterar senha", "Ver página institucional", botão "Sair").
- Ao abrir, o foco vai para o botão "Fechar" da folha e fica preso nela (Tab circula). Fecha por
  Esc, toque no fundo escurecido, botão "Fechar" e ao escolher um link; o foco volta ao "Mais".
- Com a barra visível, o shell expõe `--app-bottom-bar` (altura da barra + safe-area); o `.rs-fab`
  da 008 usa `bottom: calc(20px + var(--app-bottom-bar, 0px))` e o `main` ganha `padding-bottom`
  equivalente para o último item não ficar atrás da barra (FR-010).

## Visão geral (`HomePage`)

- `h1` "Visão geral"; subtítulo "Cadastre um residente ou localize quem você procura." (D8).
- Busca uma vez `residentsApi.list()` (ativos):
  - ok → "Cadastrar residente" (link `/app/residentes/novo`) só se `permissions.canCreate`;
    "Localizar residente" (link `/app/residentes`); número `residents.length` + "Residentes ativos";
  - `residents-unavailable` (503) → sem botões nem número; texto "O cadastro de residentes ainda
    não está disponível neste ambiente." e avisa o `AccessApp` (mesmo `onUnavailable` da lista);
  - outra falha → botões continuam; no lugar do número, "Não foi possível carregar o total de
    residentes." com "Tentar novamente" (FR-016).
- Nunca renderiza nome, foto ou qualquer campo de residente (FR-013).
- O aviso `notice` (ex.: "Senha alterada com sucesso.") continua aparecendo abaixo do subtítulo.

## Leave guard

Todo link da moldura usa `AppLink` (confirmação de saída com alterações não salvas); "Sair" usa o
`signOut` atual (com `confirmLeave`). A marca e "Ver página institucional" também passam por
`confirmLeave` antes de sair (FR-017).
