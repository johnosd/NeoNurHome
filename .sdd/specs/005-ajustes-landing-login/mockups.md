# Maquetes para aprovação — 005 (landing e login)

**Status: AGUARDANDO APROVAÇÃO.** **Gate T001:** nenhuma edição de JSX/CSS começa antes de o usuário aprovar estas maquetes (regra "mostrar estrutura antes", 2026-12-06). A aprovação, a data e quaisquer ajustes ficam em `evidence.md`.

Mudanças só de texto (horário, tagline, SEO) não têm maquete: aparecem no antes/depois de A.

## A. Landing — o que muda

### A1. Topo (hero), 390 e 1440 px

```text
ANTES                                   DEPOIS
┌─────────────────────────────┐         ┌─────────────────────────────┐
│ Casa de Repouso Belotti     │         │ Casa de Repouso Belotti     │
│ Casa de repouso em Contagem │  ◄ sai  │ Desde 2016, acolhemos       │
│ e região de BH              │         │ pessoas idosas em Contagem… │
│ Desde 2016, acolhemos…      │         │ [Falar no WhatsApp]         │
│ [Falar no WhatsApp]         │         │ Conheça a casa ↓            │
└─────────────────────────────┘         └─────────────────────────────┘
```

### A2. "Sobre" (`#a-casa`)

```text
ANTES (1440)                                   DEPOIS (1440)
┌──────────────────────────────────────────┐   ┌──────────────────────────────────────────┐
│ Desde 2016,        A Belotti nasceu do   │   │ Desde 2016,        Cuidado especializado,│
│ cuidado com        sonho da enfermeira…  │   │ cuidado com        acolhimento humanizado│
│ carinho.           (um parágrafo)        │   │ carinho.           (frase de abertura,   │
│                    Um olhar para os      │   │                     destaque)            │
│                    espaços →             │   │                    Acreditamos que cada  │
└──────────────────────────────────────────┘   │                    idoso possui uma…    │
                                               │                    Unimos conhecimento…  │
ANTES / DEPOIS (390): uma coluna;              │                    Um olhar para os      │
o título vem antes do texto.                   │                    espaços →             │
                                               └──────────────────────────────────────────┘
```

- A frase de abertura sai em fonte um pouco maior/mais escura que os parágrafos; o `h2` e o link "Um olhar para os espaços" não mudam.

### A3. Seção Day Use própria — removida

```text
ANTES (ordem das seções)                DEPOIS
… Cuidados (#equipe)                    … Cuidados (#equipe)
[ Day Use (#day-use) ]   ◄ some         Como podemos cuidar (#servicos)
Como podemos cuidar (#servicos)         Encontre a casa (#contato)
Encontre a casa (#contato)
```

### A4. "Como podemos cuidar" — três serviços no acordeão (o primeiro aberto), 390 e 1440 px

```text
ANTES (1440)                               DEPOIS (1440)
┌ 01 Moradia permanente        Fechar ┐    ┌ 01 Moradia permanente        Fechar ┐
│ Um lar com acompanhamento…          │    │ Um novo lar com cuidado integral,   │
│  • Médico especialista, …           │    │ conforto, segurança e qualidade…    │
│  • Enfermeiros e cuidadores         │    │                                     │
│  • 6 refeições por dia              │    │ O que oferecemos:            (negrito)
│  • Lavanderia e limpeza             │    │  • Acompanhamento médico e …;       │
├ 02 Hospedagem temporária     Abrir ┤    │  • Enfermagem e cuidadores 24 h;    │
├ 03 Diária                    Abrir ┤    │  • … (7 itens)                      │
├ 04 Day Use                   Abrir ┤    │ Mais do que uma moradia, um lar     │
└─────────────────────────────────────┘    │ onde o cuidado, o respeito e o…     │
        [foto área externa à direita]      ├ 02 Moradia temporária        Abrir ┤
                                           ├ 03 Day Use                   Abrir ┤
                                           └─────────────────────────────────────┘
                                                   [foto área externa à direita]
```

Conteúdo interno de cada item, de cima para baixo: parágrafo de abertura → "O que oferecemos:" → lista → parágrafo(s) de fechamento.

```text
390 px (item aberto, rolagem vertical, sem rolagem horizontal)
┌───────────────────────────┐
│ 02 Moradia temporária  Abrir│
│  Cuidado e acolhimento por  │
│  um período determinado…    │
│  O que oferecemos:          │
│   • Acompanhamento médico…; │
│   • … (8 itens)             │
│  O período de permanência…  │
│  Todo o cuidado da moradia  │
│  permanente, pelo tempo…    │
└───────────────────────────┘
```

Aberto/fechado, número, Abrir/Fechar, foto lateral e link "Tirar dúvidas sobre os serviços" ficam como estão.

## B. Entrada (`/entrar`) — duas colunas

```text
ANTES (004, 1440)                          DEPOIS (1440, ≥ 800 px)
┌ logo                 ‹ Voltar ao site ┐  ┌───────────────┬──────────────────────────────┐
│                                        │  │ (fundo escuro)│                              │
│      ┌──────────────────────────┐      │  │   [símbolo    │  [logo Belotti]              │
│      │ Acesso da equipe         │      │  │    branco]    │  Acesso da equipe            │
│      │ Entre com o usuário…     │      │  │               │  Entre com o usuário que o   │
│      │ Usuário [__________]     │      │  │ Por perto,    │  gestor criou para você.     │
│      │ Senha   [__________] 👁  │      │  │ em cada       │  Usuário [______________]    │
│      │ [ Entrar ]               │      │  │ cuidado.      │  Senha   [______________] 👁 │
│      │ Esqueceu a senha? …      │      │  │               │  [ Entrar ]                  │
│      └──────────────────────────┘      │  │ Uma rotina    │  ← Voltar à página           │
└────────────────────────────────────────┘  │ organizada por│     institucional            │
                                            │ residente…    │  Preciso de ajuda com o      │
                                            │               │  acesso                      │
                                            └───────────────┴──────────────────────────────┘
                                              ~42% painel      ~58% formulário
```

```text
DEPOIS (390 px, < 800 px): painel de marca oculto, formulário em uma coluna
┌───────────────────────────┐
│ [logo Belotti]            │
│ Acesso da equipe          │
│ Entre com o usuário que o │
│ gestor criou para você.   │
│ Usuário [______________]  │
│ Senha   [___________] 👁  │
│ [ Entrar ]                │
│ ← Voltar à página         │
│   institucional           │
│ Preciso de ajuda com o    │
│ acesso                    │
└───────────────────────────┘
```

- **Ajuda aberta:** o botão "Preciso de ajuda com o acesso" mostra, logo abaixo, "Para entrar pela primeira vez ou trocar a senha, procure o gestor da casa. Não há cadastro público nem recuperação por e-mail." (sem diálogo).
- **Indisponível:** mesmo layout, mas no lugar do formulário aparece "O acesso da equipe ainda não está disponível. Tente mais tarde." com o botão "Voltar ao site".
- **Erro / enviando:** como hoje (alerta acima do botão; "Entrando…").
- **Fica de fora (só existia no protótipo):** seletor de perfil, senha de exemplo, "Entrar na demonstração", nota de demonstração e aviso de retorno por QR.
- **O que muda para quem já usa:** some o cabeçalho "‹ Voltar ao site" no topo da tela de entrada; o retorno passa a ser o link do formulário.

## Pedido de aprovação

Responda "aprovo" ou aponte ajustes para A1–A4 e B. Pontos em que a sua escolha muda o resultado:

1. **A2:** destaque da frase "Cuidado especializado, acolhimento humanizado." como texto maior (proposto) ou como subtítulo `h3`?
2. **B:** painel de marca à **esquerda** (como o wireframe, proposto) ou à direita?
