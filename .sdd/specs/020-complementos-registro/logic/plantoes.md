# Lógica: plantões (US4)

## 1. Validação (`care/shifts.py:parse_shifts`; espelho `frontend/src/features/care/shifts/shifts.ts`)

```text
parse_shifts(raw):
  raw não é lista -> InvalidShifts("count")
  vazia -> ()                                   # "Remover todos": volta a Manhã/Tarde/Noite
  len > 4 -> InvalidShifts("count")
  para cada item: name aparado 1..30, start/end "HH:MM" 00:00..23:59
     nome vazio/longo -> "name"; hora inválida -> "time"
     start == end: com 1 plantão = o dia inteiro (24 h a partir de start); com 2+ -> "empty" (names=[nome])
  nomes repetidos por name_key (sem acento, minúsculas; o de care/definitions.py) -> "name"
  minutos = [0]*1440; para cada plantão marcar [start, end) (virando a meia-noite se end <= start)
  primeiro minuto com 2+ marcas  -> "overlap", at = HH:MM, names = plantões nele
  primeiro minuto com 0 marcas   -> "gap",     at = HH:MM, names = plantões vizinhos
  ordenar pelo start; key = "s1".."sN" nessa ordem
```

A sobreposição é conferida antes do buraco. A ordem de varredura começa em 00:00. Os dois lados rodam `backend/tests/fixtures/shift_cases_020.json` (casos: válido simples, vira a meia-noite, 1 plantão de 24 h `07:00–07:00` válido, 1 plantão `07:00–19:00` = `gap` em 19:00, início = fim com 2 plantões = `empty`, buraco, sobreposição, nome repetido com acento, 5 plantões, hora "24:00", lista vazia).

## 2. Em que plantão cai uma tarefa (`shift_of`)

```text
shift_of(shifts, day, t):
  s = o plantão cujo intervalo contém t (exatamente um, pela validação; o de 24 h contém tudo
      e "vira a meia-noite" quando start > 00:00)
  se s vira a meia-noite e t < s.end: return (s, day - 1)   # madrugada = plantão de ontem
  return (s, day)
```

`window(shift, day)` = `[house_instant(day, start), house_instant(day + (1 se vira), end))`.

## 3. Rotina

- `TaskService` lê a configuração uma vez por requisição (`ShiftStore.current()`) e, com plantões, põe `shift: {key, day}` em cada linha (agendada, pontual, dose e previsão do dia futuro), pela hora **prevista** (`task.time`). Sem plantões, as linhas não ganham a chave (contrato 020 e SC-006).
- A resposta da Rotina ganha `shifts` (lista vigente, `[]` sem plantões).
- Tela (PC e celular): grupos na ordem em que aparecem no dia: primeiro o plantão de **ontem** (linhas com `shift.day` < dia exibido), com o título "Noturno de DD/MM · até HH:MM"; depois os plantões do dia pela ordem do início, com o título "Nome · HH:MM–HH:MM". No PC, linhas de título dentro da tabela; no celular, as seções `rtm-per` no lugar de Manhã/Tarde/Noite. Sem `shifts`, o DOM é o de hoje.
- Filtros, contagens e o painel (014) não mudam.

## 4. Escrita

`PUT /api/care/shifts`: gestor (antes do corpo) → `requestId` (reenvio devolve a vigente) → `parse_shifts` → `ShiftStore.save(expected_version=…)` com o evento `shifts_changed` (`detail` = "antes → depois" em texto curto; sem plantões = "Manhã, Tarde e Noite"). A configuração vigente vale para todos os dias exibidos (FR-025).
