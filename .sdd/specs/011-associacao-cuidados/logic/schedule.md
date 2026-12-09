# Lógica — agendamentos, situação, resumo e próximos horários (011)

Uma função pura no servidor (`backend/app/care/schedule.py`) e o espelho na tela (`frontend/src/features/care/assignments/schedule.ts`). Os dois rodam `backend/tests/fixtures/schedule_cases_011.json` (padrão 008/010). **Mantenha os dois em sincronia.**

## 1. Tempo

- Fuso da casa: `America/Sao_Paulo` (`zoneinfo` no servidor; na tela, `Intl.DateTimeFormat` com `timeZone`).
- `now` vem do relógio injetado (o do acesso; nos testes, `FakeClock` = 2026-12-07 12:00 UTC = segunda 09:00 local). `today` = data local de `now`. **Nunca** `date.today()` nem UTC cru.
- Datas `YYYY-MM-DD`; horários `HH:MM`; próximos horários `YYYY-MM-DDTHH:MM` locais.

## 2. Entrada e validação (`parse_assignment_input`)

Ordem de checagem (o primeiro erro vence; `field` é o caminho):

1. `templateId` (só na criação): UUID válido → senão `templateId`/`invalid`.
2. `startsOn`: ausente → `today`; formato inválido → `startsOn`/`invalid`.
3. `endsOn`: `null` ou data; inválida → `endsOn`/`invalid`; anterior a `startsOn` → `endsOn`/`before-start`.
4. `notes`: espaços internos reduzidos e bordas tiradas; vazio → `null`; mais de 500 → `notes`/`too-long`; não texto → `notes`/`invalid`.
5. `schedules`: não lista → `schedules`/`invalid`; vazia → `schedules`/`no-schedules`; mais de 10 → `schedules`/`too-many-schedules`.
6. Para cada agendamento `i`, nesta ordem:
   - não objeto → `schedules.i`/`invalid`; `kind` fora da lista → `schedules.i.kind`/`invalid`;
   - `weekly`: `weekdays` lista de inteiros 1..7 → senão `schedules.i.weekdays`/`invalid`; vazia → `/no-days`; repetidos são unidos;
   - `monthly`: `monthDays` 1..31 → senão `schedules.i.monthDays`/`invalid`; vazia → `/no-days`;
   - `once`: `onDate` ausente → `schedules.i.onDate`/`required`; inválida → `/invalid`; anterior a `today` → `/past-date`;
   - `times`: não lista → `schedules.i.times`/`invalid`; vazia → `/no-times`; mais de 12 → `/too-many-times`; cada item `j`: formato `H:MM` ou `HH:MM` com hora 0..23 e minuto 0..59 → senão `schedules.i.times.j`/`invalid-time`; normalizado para `HH:MM`; repetido (depois de normalizar) → `schedules.i.times.j`/`duplicate-time` (aponta a segunda ocorrência).
7. Saída normalizada: dias e horários em ordem crescente; campos fora do tipo vazios (`[]`/`null`).

Ações: `pause` com `resumeOn` ≤ `today` → `resumeOn`/`before-pause`.

## 3. Resumo em frase

Um trecho por agendamento, na ordem gravada, unidos por ` · `. Horários: `07:00`, `07:00 e 14:00`, `07:00, 12:00 e 18:00`.

| Tipo | Frase |
| --- | --- |
| `daily` (ou `weekly` com os 7 dias) | `Todos os dias às {horários}` |
| `weekly` | `{Dias} às {horários}`; dias em ordem de segunda a domingo, por extenso, minúsculos após o primeiro: `Segunda e terça`, `Segunda, quarta e sexta`, `Sábado e domingo` |
| `monthly` | `Todo dia {N} do mês às {horários}`; vários: `Todo dia 1 e 15 do mês às …`, `Todo dia 1, 10 e 20 do mês às …` |
| `once` | `Em {DD/MM/AAAA} às {horários}` |

Nomes: segunda, terça, quarta, quinta, sexta, sábado, domingo.

## 4. Situação (FR-014)

Em ordem:

1. `ended_at` preenchido **ou** (`ends_on` e `ends_on < today`) → `ended`;
2. `starts_on > today` → `future`;
3. `paused_on ≤ today` e (`resume_on` nulo ou `resume_on > today`) → `paused`;
4. senão → `active`.

## 5. Próximos horários (`next_occurrences(state, now, count=5)`)

- Percorre os dias `d` a partir de `max(today, starts_on)`, no máximo 400 dias, até juntar `count`.
- Para o dia `d`: fora se `ends_on` e `d > ends_on`; fora se pausado nesse dia (`paused_on ≤ d` e (`resume_on` nulo ou `d < resume_on`)).
- Agendamentos que valem no dia: `daily` sempre; `weekly` se `isoweekday(d) ∈ weekdays`; `monthly` se `d.day ∈ monthDays` **ou** (`d` é o último dia do mês e algum `monthDay > d.day`); `once` se `d == onDate`.
- Junta os horários de todos os que valem (**sem repetir**: o mesmo horário de dois agendamentos conta uma vez, FR-011), em ordem.
- No dia de hoje, só horários **depois** de `now` (estritamente maiores que a hora local atual).
- Encerrada (`ended_at`) → lista vazia.

## 6. Aviso de sobreposição (só na tela, FR-011)

Dois agendamentos com algum horário igual que **podem** cair no mesmo dia geram o aviso "O horário HH:MM aparece em dois agendamentos; ele conta uma vez." Podem coincidir: `daily` com qualquer um; `weekly` × `weekly` com dias em comum; `monthly` × `monthly` com dias em comum; `weekly`/`monthly` × `monthly`/`weekly` (sempre podem); `once` com outro que vale naquela data.

## 7. Fixture

`backend/tests/fixtures/schedule_cases_011.json`, com seções `parse` (entrada → saída normalizada ou `{field, reason}`), `summary` (agendamentos → frase), `status` e `next` (estado + `now` → lista). Casos obrigatórios: fevereiro de ano comum e bissexto com dias 29, 30 e 31; mês de 30 dias com 31; pausa com e sem retomada; `ends_on` hoje; `once` hoje antes e depois da hora; repetidos entre agendamentos; virada de dia (23:59 → 00:00).
