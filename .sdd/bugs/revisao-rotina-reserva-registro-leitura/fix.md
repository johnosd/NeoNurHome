# Bug Fix: Rotina — reserva, registro e leitura

- **Status**: applied
- **Data**: 2026-12-10
- **Commit**: nenhum (aguarda o usuário)

## O que mudou

| # | Correção | Onde |
| --- | --- | --- |
| 1 | Ação nova `leave`: libera só a própria reserva, em qualquer perfil. Fechar, sair da página e "Liberar" usam `leave`; `release` ficou só em "Liberar a reserva" | `task_service.py`, `task_routes.py`, `api.ts`, `TaskDialog.tsx`, `contracts/routine-api.md` (012) |
| 2 | Reserva que chega sem popup aberto para a tarefa é liberada e a lista recarrega; o mesmo no "Agora" fechado antes da resposta | `TaskDialog.tsx` (`opened`), `RoutineDialogs.tsx` (`onAddedLate`) |
| 3 | O modo "Não realizada" vale só para a linha tocada | `RoutinePage.tsx` |
| 4 | Falha ao carregar aparece com "Tentar novamente", a lista antiga continua identificada, a mesma data pode ser pedida de novo e a sessão vencida leva à entrada | `RoutinePage.tsx`, `care.css` (`.rt-failed`) |
| 6 | "Previsto" só para a pendente; a cancelada mostra situação e motivo | `RoutineMobile.tsx`, `RoutinePage.tsx` |
| 7 | Retomar leva a data da tela para hoje | `RoutinePage.tsx` |
| 8 | Nome da linha com detalhe, "Fora da faixa", "Com observações" e "Pontual" | `RoutineMobile.tsx` |
| 9 | Cor de atraso só na linha fechada | `care.css` |
| 10 | Ações com chave fixa; sem o botão de origem, o foco vai à linha e, se o filtro a tirou, ao título | `RoutineMobile.tsx`, `RoutinePage.tsx` |

## Deviations from Assessment

- A resposta atrasada de uma data não troca mais a lista (contador em `load`). Fazia parte do mesmo trecho do 4 e do 7 e tem teste próprio.
- `onAddedLate` não fecha o que estiver aberto: antes, a resposta atrasada da inclusão fechava qualquer popup aberto nesse meio-tempo.
- Os casos antigos de `care-routine.test.tsx` que conferiam a liberação ao fechar passaram de `/release` para `/leave`. São testes não travados; a regra conferida é a mesma.

## Não feito aqui

- Achado 5 (cancelar pontual de dia futuro): protótipo `.docs/prototipos/rotina-cancelar-pontual/` aprovado e implementado em 2026-12-10 como melhoria ad hoc (`.planning/backlog.md`).
- Sair da página enquanto o `start` ainda está em andamento pode deixar a reserva até ela expirar em 15 min: sem página, não há quem receba a resposta e peça a liberação.
