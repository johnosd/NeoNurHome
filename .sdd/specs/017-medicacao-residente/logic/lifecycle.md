# Lógica: ciclo de vida do medicamento e da receita

Este documento cobre as regras do serviço (`backend/app/medication/service.py`) e as regras puras (`backend/app/medication/rules.py`). "Hoje" e "agora" vêm sempre do relógio injetado, convertido por `schedule.local_now`; nunca use `date.today()`. O fuso continua sendo a constante única `HOUSE_TZ` (constitution 1.3.0).

## 1. Ordem das checagens numa escrita

A ordem é a mesma da 011, 012 e 013, e o contrato `test_us1` depende dela:

1. Módulo ligado e residentes disponíveis; senão `404 not-found` (módulo off) ou `503 residents-unavailable`.
2. **Permissão de papel antes de ler o corpo.** O cuidador recebe `403 forbidden` em criar, editar, trocar, encerrar, ligar/desligar o agendamento e em todas as ações de receita, mesmo com o corpo inválido.
3. `requestId` válido e reenvio:
   - procurar o evento por `care.find_request(rid)` (medicamento e receita) ou o registro por `store.find_administration(rid)` (dose, prn e correção);
   - se achar, devolver a vista atual com `200`, inclusive na criação: o reenvio do `POST …/medications` responde `200`, não `201`.
4. Alvo existe; senão `404`. Residente arquivado: `409 resident-archived` para qualquer escrita de cadastro (FR-029). A aba continua legível.
5. `version` igual; senão `409 medication-changed` ou `409 prescription-changed`.
6. Validação do corpo, com `400 invalid-field {field, reason}` e sem eco do valor.
7. Escrita no store, que é condicional e numa transação.
8. Sincronização das doses (§5).

## 2. Validação (`rules.parse_medication`)

| Campo | Regra | `reason` |
| --- | --- | --- |
| `name`, `strength`, `dose` | texto com os espaços normalizados (`" ".join(split())`), de 1 a 100 | `required` ou `too-long` |
| `form` / `route` | código de `FORMS` / `ROUTES` | `invalid` |
| `kind` | `scheduled` ou `prn` | `invalid` |
| `schedule` (`scheduled`) | `{kind: "daily"\|"weekly", times, weekdays?}`, reusando `schedule.parse_schedule` com o índice 0 e recusando `monthly`/`once`; `times` de 1 a 12, sem repetir; `weekly` com pelo menos um dia | os da 011 (`no-times`, `duplicate-time`, `no-days`…); o campo é `schedule.times.1` etc. |
| `inRoutine` | bool; padrão `true` em `scheduled`, sempre `false` em `prn` | `invalid` |
| `prnWhen` (`prn`) | 1 a 500 | `required` |
| `prnLimit` | 0 a 500 (vazio = `null`) | `too-long` |
| `startsOn` | data; padrão hoje; pode ser passada (cadastro da admissão) | `invalid` |
| `endsOn` | `>= startsOn` | `before-start` |
| `guidance` | 0 a 500 | `too-long` |
| `prescriptionId` | uuid de receita viva do mesmo residente | `not-found` (no campo `prescriptionId`) |

O mesmo medicamento cadastrado duas vezes é aceito sem aviso, porque o contrato exclui alertas.

`rules.summary(state)` devolve `schedule.summarize_schedule(...)` ("Todos os dias às 08:00 e 20:00", "Sábado às 10:00") e `None` no `prn`. A "linha" da tela ("1 comprimido · oral · …") é montada no front.

## 3. Ações de ciclo de vida

Cada ação grava um evento em `care_events` com `template_name` = "nome concentração" da época e, quando há mudança de estado, um `MedChange` com só as chaves que mudaram.

| Ação | Estado novo | Evento | Sincronização (§5) |
| --- | --- | --- | --- |
| Criar | versão 1 | `medication_created` | `reconcile(after=now)` |
| Editar (`POST /medications/{id}`, corpo completo) | substitui tudo, menos `replaces/replacedBy` e `endedAt` | `medication_updated` | `reconcile(after=now)` |
| Encerrar em `on` | ver a tabela abaixo | `medication_ended` (`detail` = motivo) | ver a tabela abaixo |
| Agendamento off | `in_routine = false` | `medication_routine_off` | `close_today()` |
| Agendamento on | `in_routine = true` | `medication_routine_on` | `reconcile(after=now)` |
| Trocar dose a partir de `from` | antigo encerrado como "encerrar em `from`"; novo = cópia do antigo com `strength`, `dose` e, opcionalmente, `schedule`, `startsOn = from`, `replaces_id` | antigo `medication_replaced` (`detail` = motivo); novo `medication_created` (com o `requestId`) | antigo como no encerrar; novo `reconcile(after=now)` |

Encerrar em `on` (valor padrão: hoje; `on >= hoje`, senão `invalid-field on before-today`):

| `on` | Estado | Sincronização |
| --- | --- | --- |
| hoje | `ends_on = hoje`, `ended_at = now` | `close_today()` |
| depois de hoje | `ends_on = on - 1` | `reconcile(after=now)`: amanhã ainda não está gerado; nada muda hoje |

Regras:

- **Editar, encerrar, trocar ou ligar e desligar o agendamento de um medicamento `ended` ou `replaced`:** `409 medication-ended`. Isso inclui desligar a receita: uma receita ligada a um encerrado fica como documento histórico e não pode ser excluída (R-005).
- **Exceção (R-018, 2026-12-20):** o substituído cuja troca é para uma data futura continua em uso até o último dia: registra o "se necessário" e aceita **Encerrar** (até a data da nova dose).
- **"Se necessário":** a dose vale pelo horário em que foi dada, entre o início e o último dia do medicamento: antes do início, `400 {field: "givenAt", reason: "before-med-start"}`; depois do fim ou do encerramento, `409 medication-ended`.
- **Ligar ou desligar o agendamento de um `prn`:** `400 invalid-field {field: "inRoutine", reason: "prn"}`.
- **Trocar dose de um `prn`:** é permitido. O novo herda `kind: prn`, e o `schedule` é ignorado.
- **Ação que não muda nada** (ligar o que já está ligado, editar sem diferença): devolve `200` com a vista e não grava nada (como a 011).
- **Mudança de via** (FR-019, caso de borda): vale no próximo salvamento. A reserva de um cuidador em dose que virou restrita não é desfeita, mas o registro dele recebe `403`.

## 4. Vista do medicamento (`rules.view`)

As etiquetas (`tags`) são códigos, e o front as traduz:

| Código | Quando |
| --- | --- |
| `prn` | `kind == "prn"` |
| `outOfRoutine` | `scheduled` e `in_routine == false` e não `ended`/`replaced` |
| `startsOn` | `status == "future"` |
| `nurseOnly` | `route` fora das vias do cuidador (configuração) |
| `noPrescription` | `prescription_id is None` e o ator é gestor ou enfermeiro (FR-003) |
| `replaced` | `replaced_by_id` presente |

A aba (`GET /residents/{id}`) devolve todos os medicamentos do residente, com `group`. A ordem dentro do grupo é:

- `scheduled`: o primeiro horário do dia;
- `prn`: o nome;
- `ended`: `endsOn` decrescente.

O front só agrupa. A receita sai com `validity`, `inUse` (medicamentos não encerrados ligados) e `fileUrl`.

## 5. Sincronização com a Rotina (D-002)

Segue o mesmo padrão da 012: `TaskSync.ensure(now)` **antes** de gravar e a reconciliação **depois**. O serviço da medicação chama:

- `reconcile(med, after)`:
  - `desired = doses.desired_for(med, today, after=max(after, med.created_at), pauses)`, ou `[]` se o medicamento não gera hoje;
  - depois `tasks.reconcile_doses(med.id, after=after, now=now, ttl=LOCK_TTL, desired=desired)`.
- `close_today()`: `tasks.reconcile_doses(med.id, after=house_instant(today, 00:00), …, desired=[])`. Cancela as doses de hoje **pendentes ou atrasadas**, sem reserva ativa (FR-012/FR-013). As registradas não mudam.

O arquivamento do residente (FR-029) passa pelo gancho existente `ArchiveHook.after_archive` → `TaskSync.reconcile_resident`, que passa a chamar também as fontes de dose com `after=now` (logic/doses.md §1). A reativação gera de novo a partir do próximo horário.

## 6. Receitas

O envio é em dois passos (R-004):

1. `POST /api/medication/residents/{id}/prescription-files?requestId=<uuid>` com o corpo cru:
   - até 10 MB (`413 file-too-large` acima disso);
   - tipo detectado pelos bytes, como na 006 (`415 unsupported-type` fora de JPG, PNG ou PDF);
   - grava no `FileStorage` da 006 com a chave `residents/<rid>/<fileId>`;
   - devolve `201 {file: {id, contentType, size}}`, ou `200` no reenvio do mesmo `requestId`.
2. `POST /api/medication/residents/{id}/prescriptions` em JSON com `fileId` e os campos.

O nome do médico nunca vai na URL, que entra nos logs técnicos (Constitution I).

| Campo | Regra |
| --- | --- |
| `doctor` | 1 a 100 |
| `crm` | 0 a 30 |
| `issuedOn` | data, não futura |
| `validUntil` | `>= issuedOn` |
| `notes` | 0 a 500 |

Ações:

- **Excluir:** `409 prescription-in-use` com qualquer medicamento ligado, mesmo encerrado. Sem ligado, a exclusão é lógica e o arquivo deixa de ser servido (`404`). O objeto no armazenamento **não** é apagado (histórico; o backup dos arquivos segue a ADR-011).
- **Arquivo:** `GET /api/medication/prescriptions/{id}/file` serve aos três perfis (FR-003), com `Cache-Control: private, no-store`. A imagem abre `inline`, e o PDF abre como `attachment`.
- **Ligar e desligar:** pela edição do medicamento (`prescriptionId`), sempre com histórico.
