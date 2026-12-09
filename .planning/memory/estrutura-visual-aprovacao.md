# Aprovação prévia de mudanças de estrutura visual — 06/12/2026

- Regra do usuário: **qualquer mudança na estrutura de uma página** (seções, ordem, cabeçalho, rodapé, CTAs, botões fixos, avisos/banners, páginas novas) deve ser **mostrada antes de ser aplicada**: maquete antes/depois, no mínimo em 390 px e 1440 px (ASCII, protótipo ou captura). A implementação só começa após aprovação explícita.
- Vale para `sdd-execute`, `sdd-adhoc` e `sdd-bugfix`. Mudanças sem efeito visual (lógica, backend, testes) não precisam.
- A aprovação da maquete e a data ficam registradas no `evidence.md` da feature.
- Na 003-landing-seo-conversao, isso é o gate T038 (antes da Phase 2) e T039 (antes da UI da Phase 3).

## Fidelidade ao wireframe — 07/12/2026

- Regra do usuário (especificação da 006): **seguir fielmente o wireframe** (`.docs/design-system/wireframes/wireframes-casa-belotti.html`, título "Wireframes V6") e, **se precisar mudar, pedir permissão antes**. Vale para estrutura, ordem, campos, rótulos, textos, botões e comportamento, incluindo omitir algo que o wireframe mostra.
- Em `sdd-specify` e `sdd-plan`, listar as divergências com ID na própria spec; em `sdd-execute`, parar e perguntar ao encontrar uma nova.
- Como conferir: o wireframe é renderizado por JavaScript; abrir no navegador (login de demonstração) e ler o código das telas, não só o HTML do arquivo.

## Formato da proposta — 07/12/2026

- O usuário não consegue visualizar maquetes em ASCII/texto: mostrar **protótipo HTML navegável** (com os tokens do design system) e **capturas PNG** em 390 e 1440 px. Nunca mais enviar maquete em texto.

## Atualização do wireframe — 08/12/2026

- Regra do usuário (correção da V8 da 009): ao atualizar o wireframe de referência, mudar **só as telas alteradas** pela feature. Telas de módulos ainda não desenvolvidos ficam como estavam, inclusive moldura, menu e barra do celular, e continuam acessíveis.
- Conferir antes de entregar: renderizar todas as rotas da versão anterior e da nova e exigir imagens idênticas nas que não deviam mudar.
