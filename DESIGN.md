---
name: Casa Belotti
description: Identidade acolhedora da apresentação institucional da Casa Belotti.
colors:
  bg: "#f8f4ee"
  surface: "#fff"
  surface-soft: "#f1eadf"
  pearl: "#e9dfd3"
  primary: "#633c29"
  primary-hover: "#523020"
  deep: "#352018"
  bronze: "#a7784f"
  text: "#2c1b14"
  text-secondary: "#594a40"
  border: "#ddd1c3"
  border-strong: "#9b8978"
typography:
  display:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "clamp(3.6rem, 6vw, 5.8rem)"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "clamp(2rem, 3.5vw, 3rem)"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.65
  body:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  control: "6px"
  surface: "12px"
spacing:
  gutter-mobile: "24px"
  gutter-tablet: "40px"
  gutter-desktop: "48px"
  section: "96px"
  section-compact: "56px"
  grid: "24px"
  stack: "28px"
components:
  button-light:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "14px 24px"
  button-light-hover:
    backgroundColor: "{colors.pearl}"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "10px 18px"
  button-outline-hover:
    backgroundColor: "{colors.surface-soft}"
  media-placeholder:
    backgroundColor: "{colors.pearl}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.surface}"
    padding: "32px"
  team-notice:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.surface}"
    padding: "20px"
---

# Design System: Casa Belotti

## Overview

**Creative North Star: "Uma casa para conhecer de perto"**

A identidade implementada combina creme, marrom e bronze com títulos em Fraunces e leitura em Inter. O ritmo é espaçoso, o contraste se concentra nas faixas escuras e a marca existente orienta o conjunto. Este registro descreve a implementação da referência visual aprovada; não propõe outra identidade.

A superfície atual é uma prévia identificada. Textos, imagens e contatos reais aguardam validação; o símbolo da marca e os avisos de preparação representam essa ausência sem simular fotografias, serviços ou pessoas da instituição. Este documento não registra publicação nem aceite institucional.

**Key Characteristics:**
- Fundos quentes alternados, com profundidade tonal e sem sombras.
- Títulos serifados amplos e interface de leitura simples.
- Vídeo de abertura em largura total, texto sobreposto e superfícies de cantos suaves; sem vídeo configurado, permanece o recorte em arco.
- Estados pendentes explícitos e navegação acessível por teclado.

Fontes: [produto](PRODUCT.md), [brief de revisão](.impeccable/review/brief.md), [tokens reais](frontend/src/styles/tokens.css), [estilos reais](frontend/src/styles/landing.css), componentes em `frontend/src/features/landing/`. Autoridade visual: [design system aprovado](.docs/design-system/design-system-belotti-responsivo.html) e [wireframe](.docs/design-system/wireframes/wireframes-casa-belotti.html) (arquivo acumulado até a V8; a v2 define a landing; a [V9](.docs/design-system/wireframes/wireframes-casa-belotti-v9.html) cobre as telas de cuidados, insumos e medicação). Evidências finais indicadas: [390px](.sdd/specs/001-landing-institucional/screenshots/landing-width-390.png), [768px](.sdd/specs/001-landing-institucional/screenshots/landing-width-768.png), [1440px](.sdd/specs/001-landing-institucional/screenshots/landing-width-1440.png). Este registro extrai regras do código; não substitui a verificação visual ou a aprovação dos materiais.

## Colors

A paleta usa tons terrosos e fundos claros quentes; os valores normativos estão no frontmatter e correspondem aos tokens `--bl-*` de mesmo nome.

As rampas OKLCH do sidecar são extensões sintetizadas apenas para a visualização do painel; não acrescentam cores normativas à aplicação.

### Primary
- **Marrom institucional** (`primary`): faixa de contato, links e controles em fundo claro.
- **Marrom de interação** (`primary-hover`): token disponível no kit; os botões atuais usam fundos claros no hover, sem aplicar este token.
- **Marrom profundo** (`deep`): abertura, rodapé e legenda de mídia.

### Secondary
- **Bronze** (`bronze`): contorno de foco visível; não substitui o marrom dos textos principais.

### Neutral
- **Creme** (`bg`): página, cabeçalho e botões claros sobre fundo escuro.
- **Branco** (`surface`): token do kit; seleção de texto usa branco literal. Não há card branco recorrente na landing atual.
- **Areia suave** (`surface-soft`): seção de espaços, aviso de prévia e hover do botão contornado.
- **Pérola** (`pearl`): placeholders, texto sobre fundo escuro e hover do botão claro.
- **Tinta** (`text`) e **marrom de leitura** (`text-secondary`): corpo e informações secundárias em fundos claros.
- **Borda suave** (`border`) e **borda forte** (`border-strong`): divisórias e contornos funcionais.

**The Contraste por Faixas Rule.** Preserve os pares claros/escuros implementados: creme e pérola sobre marrom; tinta e marrom de leitura sobre fundos claros.

## Typography

**Display Font:** Fraunces, com Georgia e serif como alternativas.
**Body Font:** Inter, com Arial e sans-serif como alternativas.

As famílias são referências aprovadas, servidas localmente em WOFF2 com `font-display: swap`. Fraunces usa peso regular; Inter dispõe dos pesos 400, 500 e 600. A hierarquia normativa acima descreve o desktop; não há escala matemática declarada.

### Hierarchy
- **Display:** nome institucional no hero, limitado a 10ch; em larguras até 1000px, o valor efetivo é `clamp(3.2rem, 14vw, 4.6rem)`.
- **Headline:** títulos de seção com quebra balanceada e espaçamento de letras levemente fechado.
- **Title:** nomes de espaços em Inter médio.
- **Body:** leitura em entrelinha aberta e parágrafos de até 65ch; a introdução usa 1.0625rem no desktop e 1rem no modo compacto.
- **Label:** botões; navegação regular e avisos variam entre 0.6875rem e 0.875rem conforme o contexto. Não transformar essa variação em títulos de seção.

**The Duas Vozes Rule.** Fraunces apresenta e Inter orienta: títulos principais e placeholders em serifada; controles, navegação e textos corridos em sans-serif.

## Layout

O contêiner central mede `min(100% - 2 × gutter, 1160px)`. O gutter é 24px inicialmente, 40px a partir de 768px e 48px a partir de 1200px. A mudança do gutter não determina a mudança da composição: **mobile e tablet usam a composição compacta até 1000px inclusive**.

Acima de 1000px, o hero tem colunas 0.9fr/1.1fr com vão de 64px; apresentação e equipe usam duas colunas com vão de 80px. Contato usa 1.1fr/0.9fr e vão de 100px. Espaços formam três colunas iguais com vão de 24px. As seções têm 96px verticais.

Até 1000px, todas essas grades viram uma coluna: vãos de 36px no hero, 28px nas seções de duas colunas e 32px nos espaços. O espaçamento vertical efetivo das seções é 56px; uma declaração anterior de 72px é sobrescrita no mesmo breakpoint. O rodapé permite quebra e o menu passa a ser expansível. A marca do cabeçalho tem largura efetiva de 105px no modo compacto.

O cabeçalho é sticky, com camada 10 e borda inferior. A rolagem considera 120px no desktop e 90px no modo compacto, além da margem de seção de 24px. Não existe largura mínima fixa imposta ao corpo. Os estados da mídia selecionam arquivo mobile até 767px, independentemente do breakpoint de layout.

## Elevation & Depth

A profundidade vem da alternância tonal, das bordas e do recorte da mídia. Nenhum `box-shadow` está implementado. O aviso da equipe sobrepõe a página em camada 20, com contorno forte; o link de pular para conteúdo ocupa camada 30 ao receber foco.

**The Profundidade Tonal Rule.** Reutilize faixas, contornos e sobreposição posicionada antes de introduzir uma nova linguagem de sombra.

## Shapes

Controles usam o raio `control`; imagens, placeholders e aviso da equipe usam `surface`. O hero tem arco superior pronunciado (120px 120px 8px 8px no desktop; 80px 80px 8px 8px até 1000px) e recorte ocultando excedentes. Seu aspecto muda de 1/1.06 para 1.15; fotos e placeholders gerais usam 4/3, com espaços em 1.6 e equipe em 1.3 no modo compacto. O controle de mídia tem raio próprio de 4px.

## Components

### Buttons

Controles claros e contornados têm a mesma voz tipográfica e não usam sombra. O botão claro tem altura mínima de 52px, padding horizontal de 24px e hover em pérola. O contornado tem borda forte e altura mínima de 46px. Até 1000px, os botões recebem padding horizontal de 20px; o acesso da equipe é reduzido para altura mínima de 44px e padding de 8px 12px. O link de acesso no rodapé é sublinhado sobre fundo escuro.

Foco de links e botões usa contorno bronze de 3px afastado 5px. Os botões fazem transição de fundo e texto em 180ms; não há estado visual `:active` ou `disabled` específico. O token de easing existe, mas a transição atual não o referencia. Com movimento reduzido, as transições são removidas e a rolagem deixa de ser suave. Não declarar uma meta universal de 48px como prova: embora o token exista e vários links usem essa altura, há controles de 44px e 46px.

### Cards / Containers

Os artigos de espaços não são cartões elevados: a imagem ou placeholder arredondado vem antes do título e da descrição, sem caixa externa. Placeholders usam fundo pérola, título serifado e aviso textual de preparação. A falha de uma imagem troca seu conteúdo pelo mesmo placeholder.

### Navigation

Links internos usam Inter regular, altura mínima de 48px e texto secundário; hover aplica marrom e sublinhado. No modo compacto, o botão Menu apresenta SVG de mais/menos, comunica `aria-expanded` e controla a navegação. Selecionar um destino por hash fecha o menu. O link “Pular para o conteúdo” aparece ao receber foco.

### Mídia de abertura

Atualização solicitada em 05/12/2026: com vídeo configurado, `.hero-with-video` substitui a composição em colunas por mídia de fundo em largura total, sem arco. Texto e ação de contato ficam sobrepostos, com camada escura para contraste; controles permanecem na base. O título usa até 15ch e `clamp(2.8rem, 4.5vw, 4.2rem)`, com ajuste próprio abaixo de 768px. Abaixo desse breakpoint, carrega a versão vertical fornecida. Sem vídeo, as medidas em arco e em colunas descritas acima continuam como fallback.

O fundo específico desta peça é `#442c21`; por ser local, não foi promovido a token de paleta. A legenda inferior informa preparação ou falha. Vídeo existente é mudo, em loop e inline, com controle textual de reproduzir/pausar. Movimento reduzido pausa a reprodução automática e usa `preload="none"`; a escolha explícita de reproduzir permanece disponível. A capa derivada do vídeo mantém a apresentação quando a reprodução falha. Materiais fornecidos permanecem em prévia até conferência institucional.

### Acesso da equipe e contato

O acesso abre aviso ancorado, com `role="status"`, `aria-live="polite"`, `aria-controls`, `aria-expanded` e botão de fechar. No rodapé o aviso abre para cima. Não é um formulário de autenticação. Não há inputs ou chips na implementação atual.

Contato válido exibe link externo para WhatsApp com `noopener noreferrer` e aviso de que a página não envia mensagem; contato ausente exibe preparação e dados a confirmar. Se a configuração falhar, a tela de erro oferece tentativa novamente. Esses estados são conteúdo funcional, não estilos de formulário.

### Ícones e imagens

Setas e mais/menos são SVGs inline de 16px com `currentColor`, traço de 1.5 e extremidades arredondadas. São decorativos (`aria-hidden`, sem foco) e acompanham rótulos textuais. Logos e símbolo usam os assets da marca; fotografias recebem texto alternativo e as imagens de seção usam carregamento tardio. O símbolo decorativo na ausência de mídia tem alternativa vazia.

## Do's and Don'ts

### Do:
- **Do** preservar Fraunces/Inter, logos existentes e os pares de contraste da paleta aprovada.
- **Do** manter composição de uma coluna e menu expansível até 1000px, inclusive no tablet.
- **Do** preservar foco visível, navegação por teclado, rótulos textuais dos controles e preferência por movimento reduzido.
- **Do** identificar materiais pendentes e manter fallbacks legíveis quando imagens, vídeo ou contatos estiverem ausentes.

### Don't:
- **Don't** substituir materiais pendentes por fotos, pessoas, serviços ou contatos inventados.
- **Don't** tratar esta prévia como publicação aprovada ou o aviso de acesso como login disponível.
- **Don't** promover sombras, fontes adicionais ou cards elevados a regras existentes sem uma decisão de mudança.
- **Don't** copiar a estrutura demonstrativa das referências como se fosse conteúdo real da instituição.
