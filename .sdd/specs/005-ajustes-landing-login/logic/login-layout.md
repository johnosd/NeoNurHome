# Lógica: layout do login fiel ao wireframe

Fonte: `.docs/design-system/wireframes/wireframes-casa-belotti.html`, rota `#login` (`B.pages.login`, classes `login-*`). O wireframe é demonstração: seletor de perfil, senha de exemplo, "Entrar na demonstração", nota de demonstração e aviso de retorno por QR **não** entram.

## Estrutura (DOM)

```text
div.login-layout
├── main#conteudo.login-form-wrap
│   └── div.login-form
│       ├── img.login-brand  (src = site.branding.logoLight, alt = site.institution.name)
│       ├── h1  "Acesso da equipe"            (foco ao carregar, como hoje)
│       ├── p.access-lead  "Entre com o usuário que o gestor criou para você."
│       ├── form.access-form  (Usuário, Senha com mostrar/ocultar, alerta, botão "Entrar")
│       ├── a.login-return  "Voltar à página institucional"  → "/"
│       └── button.link-button[aria-expanded][aria-controls]  "Preciso de ajuda com o acesso"
│            └── p#login-help  texto de ajuda (só é renderizado depois do clique; NÃO usar `hidden`)
└── aside.login-story[aria-label="Casa de Repouso Belotti"]   (depois do main no DOM)
    ├── img[alt=""]  /brand/belotti-simbolo.png (branco por filtro CSS)
    ├── h2  "Por perto, em cada cuidado."
    └── p   "Uma rotina organizada por residente, com autoria e histórico de cada registro."
```

- O painel vem **depois** do formulário no DOM para o `h1` ser o primeiro título lido; no desktop ele fica à **esquerda** por `order: -1` (wireframe: história à esquerda).
- Remover `PublicTop` do `LoginPage` (o link de volta passa a ser o do formulário). `PublicTop` continua usado nas outras telas de acesso.
- O estado `unavailable` mantém o `h1`, o texto "O acesso da equipe ainda não está disponível. Tente mais tarde." e o botão **"Voltar ao site"** no lugar do formulário, dentro do mesmo layout (preserva os testes e o E2E da 004). Sem o link "Voltar à página institucional" nem a ajuda nesse estado.
- Texto da ajuda (após abrir): "Para entrar pela primeira vez ou trocar a senha, procure o gestor da casa. Não há cadastro público nem recuperação por e-mail." A linha antiga "Esqueceu a senha? Peça ao gestor da casa." sai (o contrato exige que "gestor da casa" só apareça depois do clique).

## Breakpoints (do wireframe, em largura da página)

| Largura | Painel de marca | Formulário |
| --- | --- | --- |
| < 560 px | oculto | padding 32px 24px |
| ≥ 560 px | oculto | padding 48px 40px |
| ≥ 800 px | visível; grade `42% minmax(0,1fr)`; padding 48px 32px; `h2` ≈ 2.7rem | padding 48px 32px |
| ≥ 1200 px | padding 64px; `h2` ≈ 3.5rem | padding 60px |

O wireframe usa `@container`; no app use `@media (min-width: …)` com os mesmos números. Valores de cor pelos tokens já usados em `access.css`: fundo do painel `var(--bl-deep)`, texto `var(--bl-bg)`, parágrafo `#dfcdbd`, formulário sobre `var(--bl-bg)`. Altura mínima `100dvh`. `.login-form` com `max-width: 420px`; logo com `width: 155px`.

Símbolo branco: `filter: brightness(0) invert(1)` sobre `belotti-simbolo.png`, 160×100, `object-fit: contain`, `margin-bottom: 70px` (≥ 800 px). Conferir no navegador; se não ficar bom, parar e perguntar (R-004).

## Acessibilidade

- `h1` do formulário recebe foco ao entrar (como hoje, `tabIndex={-1}`); mensagem de erro `role="alert"` com foco, como hoje.
- Painel: `aside` com `aria-label`, imagem decorativa `alt=""`. Quando oculto por CSS (`display: none`), sai da árvore de acessibilidade.
- Botão de ajuda: `aria-expanded` (false/true) e `aria-controls="login-help"`; o parágrafo só existe no DOM com a ajuda aberta (o contrato usa `queryByText`, que enxerga elementos `hidden`).
- Foco visível e alvos ≥ `var(--bl-touch-target)` como o resto do `access.css`.

## O que não muda

`api.me()`/`api.login()`, mensagens (`GENERIC_ERROR`, `COOKIES_ERROR`, `NETWORK_ERROR`), troca de senha temporária (`onMustChangePassword`), `safeReturnPath` e o `document.title`.
