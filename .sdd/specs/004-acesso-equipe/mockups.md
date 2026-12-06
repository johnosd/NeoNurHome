# Maquetes para aprovação — acesso da equipe (004)

**Gate:** nenhuma edição de JSX/CSS das fases de interface (3, 4 e 5) começa antes de o usuário aprovar estas maquetes (regra "mostrar estrutura antes", 2026-12-06). Sem alteração visual no restante da landing. Cores, fontes e componentes seguem o design system existente (`tokens.css`, botões e cartões atuais). ASCII é só estrutura, não estilo.

## A. Landing — o que muda (único ponto)

Hoje o botão "Acesso da equipe" do **rodapé** abre um aviso "O acesso da equipe está em preparação" com "Fechar aviso". Depois da feature, o mesmo botão leva à tela de entrada e o aviso deixa de existir. O cabeçalho continua sem "Acesso da equipe" (003). O botão permanece com o mesmo nome e papel (`button`, contrato 003-C02).

```text
ANTES (rodapé, 390 e 1440)            DEPOIS (rodapé, 390 e 1440)
┌───────────────────────────┐         ┌───────────────────────────┐
│ Casa de Repouso Belotti   │         │ Casa de Repouso Belotti   │
│ Privacidade · Instagram   │         │ Privacidade · Instagram   │
│ [Acesso da equipe]        │         │ [Acesso da equipe]  ───►  /entrar
│ ┌ aviso ────────────────┐ │         │                           │
│ │ Acesso em preparação. │ │         │ (sem aviso)               │
│ │ [Fechar aviso]        │ │         └───────────────────────────┘
│ └───────────────────────┘ │
└───────────────────────────┘
```

Se o banco ainda não estiver configurado na nuvem, `/entrar` mostra o estado "indisponível" (tela B3) em vez de simular entrada.

## B. Entrada (`/entrar`)

```text
390 px                                  1440 px
┌───────────────────────────┐           ┌──────────────────────────────────────────────┐
│ ‹ Voltar ao site          │           │ [logo Belotti]                 ‹ Voltar ao site │
│                           │           │                                              │
│ [logo Belotti]            │           │        ┌────────────────────────────┐        │
│ Acesso da equipe          │           │        │ Acesso da equipe           │        │
│ Entre com o usuário que o │           │        │ Entre com o usuário que o  │        │
│ gestor criou para você.   │           │        │ gestor criou para você.    │        │
│                           │           │        │                            │        │
│ Usuário                   │           │        │ Usuário                    │        │
│ [___________________]     │           │        │ [______________________]   │        │
│ Senha                     │           │        │ Senha                      │        │
│ [___________________] 👁  │           │        │ [______________________] 👁│        │
│                           │           │        │                            │        │
│ [ Entrar ]                │           │        │ [ Entrar ]                 │        │
│                           │           │        │                            │        │
│ Esqueceu a senha? Peça ao │           │        │ Esqueceu a senha? Peça ao  │        │
│ gestor da casa.           │           │        │ gestor da casa.            │        │
└───────────────────────────┘           │        └────────────────────────────┘        │
                                        └──────────────────────────────────────────────┘
```

- **B1. Erro** (acima do botão, `role="alert"`): "Não foi possível entrar. Confira usuário e senha ou procure o gestor." Mesma frase para qualquer falha, inclusive bloqueio.
- **B2. Enviando:** botão desabilitado com "Entrando…".
- **B3. Indisponível:** no lugar do formulário, "O acesso da equipe ainda não está disponível. Tente mais tarde." com "Voltar ao site".
- Campo de senha com botão mostrar/ocultar acessível; nenhum perfil para escolher (o perfil vem do cadastro).

## C. Troca de senha obrigatória (`/app/senha`, primeiro acesso ou após redefinição)

```text
┌───────────────────────────┐
│ Casa Belotti      [Sair]  │
│ Defina sua senha          │
│ Sua senha atual é           │
│ temporária. Escolha uma   │
│ nova para continuar.      │
│ Senha atual               │
│ [___________________]     │
│ Nova senha (mín. 6)       │
│ [___________________]     │
│ Confirmar nova senha      │
│ [___________________]     │
│ [ Salvar senha ]          │
└───────────────────────────┘
```

Sem menu nem outro link além de Sair enquanto a troca estiver pendente. Erros em linha: "A nova senha precisa ter ao menos 6 caracteres.", "Use uma senha diferente da atual.", "Senha atual incorreta.", "As senhas não conferem." A mesma tela, sem o aviso, serve para Alterar senha depois.

## D. Área interna inicial (`/app`)

```text
390 px                                 1440 px
┌───────────────────────────┐          ┌──────────────────────────────────────────────────┐
│ Casa Belotti   Ana  [Sair]│          │ Casa Belotti   Equipe  Acessos    Ana · Enfermeira [Sair] │
│ ☰                         │          │                                                  │
│ Olá, Ana                  │          │  Olá, Ana                                        │
│ Perfil: Enfermeira        │          │  Perfil: Enfermeira                              │
│                           │          │                                                  │
│ Os módulos de cuidado     │          │  Os módulos de cuidado dos residentes ainda      │
│ dos residentes ainda não  │          │  não estão disponíveis.                          │
│ estão disponíveis.        │          │                                                  │
│                           │          │  [ Alterar senha ]                               │
│ [ Alterar senha ]         │          └──────────────────────────────────────────────────┘
│ ── só gestor ───────────  │
│ [ Gestão da equipe ]      │          (links "Equipe" e "Acessos" no cabeçalho
│ [ Registro de acessos ]   │           aparecem só para o perfil gestor)
└───────────────────────────┘
```

Sem dado assistencial. O cabeçalho interno mostra sempre nome, perfil e **Sair**, visível em todas as telas internas.

## E. Gestão da equipe (`/app/equipe`, só gestor)

```text
390 px (cartões)                       1440 px (tabela)
┌───────────────────────────┐          ┌───────────────────────────────────────────────────────────┐
│ Gestão da equipe          │          │ Gestão da equipe                       [ + Nova conta ]   │
│ [ + Nova conta ]          │          │ Nome        Usuário    Perfil      Estado       Ações     │
│ ┌ Eva Lima ─────────────┐ │          │ Eva Lima    eva.lima   Enfermeira  Ativa        [Ações ▾]│
│ │ eva.lima · Enfermeira │ │          │ Bia Souza   bia.s      Cuidadora   Bloqueada    [Ações ▾]│
│ │ Ativa                 │ │          │ Caio Dias   caio.d     Cuidador    Desativada   [Ações ▾]│
│ │ [Ações ▾]             │ │          └───────────────────────────────────────────────────────────┘
│ └───────────────────────┘ │
│ ┌ Bia Souza ────────────┐ │          Ações (menu): Redefinir senha · Alterar perfil ·
│ │ bia.s · Cuidadora     │ │          Desbloquear (só se bloqueada) · Desativar / Reativar
│ │ Bloqueada até 14:32   │ │
│ └───────────────────────┘ │
└───────────────────────────┘
```

- **Nova conta** abre um painel com: Nome completo, Usuário (ajuda: "letras sem acento, números, ponto, hífen e sublinhado; 3 a 32"), Perfil (Gestor, Enfermeiro, Cuidador), Senha temporária (mín. 6). Texto: "Entregue a senha temporária à pessoa por conta própria. Ela será obrigada a trocar no primeiro acesso."
- **Redefinir senha** e **Alterar perfil** pedem a nova senha/perfil num painel. **Desativar** e **Reativar** pedem confirmação ("Eva não poderá mais entrar. Confirmar?").
- Seu próprio perfil não tem a ação "Alterar perfil". O último gestor ativo não tem "Desativar" (se acionado por outro caminho, o servidor recusa e a tela mostra o motivo).

## F. Registro de acessos (`/app/acessos`, só gestor)

```text
390 px                                 1440 px
┌───────────────────────────┐          ┌──────────────────────────────────────────────────────┐
│ Registro de acessos       │          │ Registro de acessos                                  │
│ Usuário [______] [Filtrar]│          │ Usuário [________] De [____] Até [____]   [Filtrar]  │
│ De [____] Até [____]      │          │ Quando        Evento                 Quem → Conta    │
│ 07/12 14:03               │          │ 07/12 14:03   Senha redefinida       dr.gestor → eva │
│ Senha redefinida          │          │ 07/12 14:01   Conta criada           dr.gestor → novo│
│ dr.gestor → eva.lima      │          │ 07/12 13:50   Sessão expirada        eva             │
│ 07/12 14:01 …             │          │ 07/12 13:12   Entrada recusada       — → eva         │
│ [ Carregar mais ]         │          │ [ Carregar mais ]                                    │
└───────────────────────────┘          └──────────────────────────────────────────────────────┘
```

Somente leitura. Sem senha, sem texto digitado no campo de usuário. Estado vazio: "Nenhum evento para esse filtro."

## Pontos que preciso que você aprove

1. A remoção do aviso "acesso em preparação" do rodapé (tela A).
2. O desenho e os textos de B a F.
3. A rota interna `/app` (e `/entrar`) como endereços finais.
