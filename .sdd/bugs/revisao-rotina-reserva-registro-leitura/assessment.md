# Bug Assessment: Rotina — reserva, registro e leitura (revisão de código de 2026-12-10)

- **Veredito**: valid
- **Severidade**: high
- **Origem**: revisão de código da Rotina (012/013), achados 1 a 4 e 6 a 10. Correção autorizada pelo usuário em 2026-12-10.
- **Fora deste bug**: achado 5 (cancelar pontual de dia futuro pela tela, FR-045). Acrescenta uma ação à tela e espera a aprovação do protótipo `.docs/prototipos/rotina-cancelar-pontual/`.

## Sintomas e causa

| # | Sintoma | Causa no código |
| --- | --- | --- |
| 1 | Enfermeiro ou gestor fecha um popup com a reserva já vencida e solta a reserva de quem assumiu depois | `TaskDialog.tsx` (`close`, desmontagem, `pagehide` e "Liberar") usa `/release`; para esses perfis, `TaskService.release` passa `holder_id=None` e libera a de qualquer pessoa |
| 2 | Fechar durante "Abrindo o atendimento…" deixa o horário reservado por 15 min | O `start` conclui no servidor depois da desmontagem e o efeito só retorna em `!alive`; "Agora" em `AddDialog` tem a mesma lacuna |
| 3 | No celular, a atividade "Agora" abre em "Não realizada" | `openMode` (`RoutinePage.tsx`) só muda em `openTask`; `onAdded` abre o popup com o valor antigo |
| 4 | Falha ao recarregar a Rotina não aparece; escolher a mesma data não tenta de novo | `error` só é mostrado sem `day`; `date` já tem o valor escolhido, e o efeito não roda |
| 6 | Pontual futura já cancelada aparece como "Previsto" | `forecast` (do dia) vale mais que a situação da linha em `TaskCard` e `StatusDots` |
| 7 | "Retomar a Rotina" vendo outro dia deixa a tela com duas datas | `resume()` grava o dia de hoje em `day` sem mudar `date` |
| 8 | No celular, o leitor de tela não ouve alerta, observações, "Pontual" nem quem atende | O `aria-label` da linha substitui o conteúdo e não traz esses dados |
| 9 | Horário ilegível na linha atrasada aberta (cerca de 1,8:1) | `.rtm-it.is-late .rtm-tm time` é mais específico que a regra da linha aberta |
| 10 | Foco vai para o início da página depois de salvar, no celular | As ações têm chaves React diferentes antes e depois; o botão de origem sai do DOM |

## Proposed Remediation

1. Ação nova `POST /api/care/tasks/{id}/leave`: libera só a própria reserva; sem reserva própria, `200` sem mudança e sem evento. O `release` continua igual (contrato us3 travado) e fica só em "Liberar a reserva".
2. Se a resposta do `start` ou do "Agora" chegar sem popup aberto para a tarefa, chamar `leave` e recarregar.
3. Limpar `openMode` ao fechar e em toda abertura que não escolhe o modo.
4. e 7. Um só dono da data: `load` guarda o dia pedido e o dia na tela, descarta resposta atrasada e mostra a falha com "Tentar novamente"; 401 leva à entrada.
6. "Previsto" só para linha pendente.
8. Completar o `aria-label`.
9. Limitar a cor de atraso à linha fechada.
10. Chaves estáveis nas ações; sem o botão de origem, focar a linha e, se ela saiu pelo filtro, o título.

Alternativa descartada no 1: mudar o `release` para ler um corpo `{own}`. O contrato diz que ele não lê corpo.

## Files likely to change

- `backend/app/care/task_service.py`, `backend/app/care/task_routes.py`
- `frontend/src/features/care/routine/{api.ts,TaskDialog.tsx,RoutineDialogs.tsx,RoutinePage.tsx,RoutineMobile.tsx}`
- `frontend/src/styles/care.css`
- `.sdd/specs/012-rotina-cuidados/contracts/routine-api.md`

## Tests to add or update

- `backend/tests/test_care_task_routes.py`: fechar com a reserva vencida e assumida por outra pessoa.
- `frontend/tests/unit/care-routine.test.tsx`: um caso por sintoma (o 9 é só CSS: conferir a cor calculada no navegador).

## Risks & Considerations

- Os contratos travados da 012 e da 013 não podem mudar.
- O E2E de acessibilidade exige que o foco volte ao próprio botão "Iniciar" quando ele ainda existe.
- React StrictMode monta o popup duas vezes: a resposta da primeira montagem não pode liberar a reserva da segunda.
