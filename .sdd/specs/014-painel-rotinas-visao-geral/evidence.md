# Evidências — 014 Painel de rotinas na Visão geral

## Protótipo aprovado (2026-12-11)

- `.docs/prototipos/visao-geral-rotinas-v3/index.html` (capturas em `prints/`). Foram três rodadas: a v1 (números grandes + gráfico por período + filtros de dia, período e cuidado) e a v2 (rosca + horas + cuidados) foram descartadas; a v3 (um gráfico compacto por hora) foi escolhida pelo usuário ("ficou melhor razoavel, vamos seguir com essa inicialmente").
- Depois da escolha, por decisão do usuário: quarto número "Não realizadas" (cinza no topo das colunas), "Localizar residente" removido, aviso "N de ontem ainda em atraso", filtro Hoje|Ontem. O "siga" de 2026-12-11 confirmou o aviso e o tratamento do contrato 009.

## Contratos

- 4 casos pytest travados em 2026-12-11, vermelhos por `404` na rota inexistente (o cenário de preparação já roda inteiro) e **provados verdes** com uma implementação descartável antes de travar.
- Resultado na execução: 4/4 verdes; trava íntegra (4/5 casos). A trava do contrato 009 segue íntegra (3/5) e verde dentro de `npm test`.

## Testes

- Servidor: `test_care_summary.py` (6: todas as situações, eixo mínimo e estendido para 00h30/23h30, hora agendada no fuso da casa, hora do registro não muda a coluna, em atendimento = aberta e soma das horas = totais, pausa geral por HTTP). Suíte do backend: 721 passed, 84 skipped (os 84 exigem PostgreSQL: ver abaixo).
- Frontend: `panel.test.ts` (6), `routine-panel.test.tsx` (16: carga, veredito, vazio, falha, pausa, polling com relógio simulado, aba escondida, falha com dados antigos, Ontem, resposta atrasada, aviso de ontem, destaque, detalhe, rodízio de foco), `access-home.test.tsx` (+6: com e sem `careOn`, cuidador, residentes desligado, falhas independentes), `care-routine.test.tsx` (+3: `?data=` e `?mostrar=` válidos e inválidos). Mutação feita: ciclo de 61 s em vez de 60 s quebra 2 testes.
- E2E (`care-routine.spec.ts`, último teste, `at(390, 1440)`): `/app` com Cuidados ligado não tem "Localizar residente"; números e gráfico fecham (soma das colunas = 1); no 390 os números estão em 2×2 e no 1440 numa faixa com o gráfico ao lado; sem rolagem lateral; "Abrir a Rotina" leva a `/app/rotina?data=AAAA-MM-DD`.
- Passada visual (spec temporário com resposta simulada cheia, depois removido) em 390, 768 e 1440 px: números, veredito, aviso de ontem, pausa, destaque, detalhe de hora, Ontem; 320 px com texto a 200% sem rolagem lateral; só teclado (setas movem, Enter seleciona). Capturas em `screenshots/`.

## Achados da passada visual (corrigidos)

1. **Texto a 200% em 320 px gerava rolagem lateral:** os rótulos de hora alargavam as colunas (`1fr` tem mínimo `auto`) e "Não realizadas" estourava o botão. Correção: `minmax(0, 1fr)` nas colunas, rótulo que transborda centralizado, números em `auto-fit` (1 coluna quando o texto ampliado não cabe em duas) e um rótulo a cada 4 h em container estreito (`@container`).
2. **Estilos globais da Visão geral venciam o painel** (título "Rotinas" gigante e contador de residentes com o desenho antigo): as regras que disputam com seletores globais deixaram de usar `:where()`.
3. **768 px com gráfico espremido (~160 px) ao lado dos números:** lado a lado só de 1000 px em diante; de 768 a 999 px os números ficam em linha acima do gráfico. Isso refina o FR-021 da spec (que dizia 768); registrado como R-009 no plano.

## Convergência (2026-12-11)

- C-01: o usuário escolheu isentar as colunas do gráfico dos 44 px de largura (R-012) e aceitou o R-009; FR-021 e SC-008 foram emendados.
- C-02: seleção e destaque limpam quando a atualização traz outra data (teste com relógio simulado).
- C-03 (SC-004): altura do cartão no estado normal, pelas capturas, cerca de 270 px em 1440 e 440 px em 390; com os avisos de pausa e de ontem acesos, cerca de 323 px e 542 px. O E2E agora falha se passar de 330 px (1440) ou 470 px (390) no estado normal.

## Limites desta evidência

- Os 84 testes de PostgreSQL só rodam com `TEST_DATABASE_URL`; sem ela são ignorados (NÃO contam como aprovação). Ver o registro da Phase 7 para a rodada com banco.
- Nenhuma passada em celular real (recomendação, não gate).
- Nada foi publicado em nuvem; produção segue sem a feature.
