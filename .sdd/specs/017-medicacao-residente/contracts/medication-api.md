# Contrato: API da medicação (`/api/medication/*`) e mudanças na Rotina

As convenções são as da 010 a 015:

- sessão pelas dependências do acesso (sem sessão, `401`, mesmo com o módulo desligado);
- `/api/medication` entra em `INTERNAL_API` (`access/routes.py`): `Origin`, `no-store` e `422` sem eco;
- erros sempre por `JSONResponse` `{error, ...extra}`; nunca `HTTPException`;
- escritas sem modelo Pydantic no corpo: o JSON só é lido **depois** da permissão (como a 011);
- datas `YYYY-MM-DD`; instantes `YYYY-MM-DDTHH:MM` no fuso da casa (`task_service.moment`);
- com o módulo desligado, toda rota `/api/medication/*` responde `404 {"error":"not-found"}`.

## Códigos de erro

| Código | HTTP |
| --- | --- |
| `forbidden` | 403 |
| `not-found` | 404 |
| `invalid-field` (`field`, `reason`) | 400 |
| `file-too-large` | 413 |
| `unsupported-type` | 415 |
| `medication-changed`, `prescription-changed`, `administration-changed` | 409 |
| `medication-ended` | 409 |
| `prescription-in-use` | 409 |
| `resident-archived` | 409 |
| `task-taken` (`holder`, `since`), `task-closed`, `window-closed` | 409 |
| `residents-unavailable`, `files-unavailable` | 503 |

Em `/api/care/tasks/{id}/(complete|skip|undo-skip|correct|cancel|note)` sobre uma dose: `409 medication-dose`.

## Vistas

`MedicationView`:

```json
{
  "id": "uuid", "version": 1, "residentId": "uuid",
  "name": "Losartana potássica", "strength": "50 mg", "form": "comprimido",
  "route": "oral", "dose": "1 comprimido", "kind": "scheduled",
  "schedule": {"kind": "daily", "times": ["08:00", "20:00"], "weekdays": []},
  "summary": "Todos os dias às 08:00 e 20:00",
  "inRoutine": true, "prnWhen": null, "prnLimit": null,
  "startsOn": "2026-12-07", "endsOn": null, "endedAt": null, "endReason": null,
  "guidance": null, "prescriptionId": null,
  "status": "active", "group": "scheduled",
  "tags": ["noPrescription"],
  "replaces": null,
  "replacedBy": null,
  "today": [{"time": "08:00", "taskId": "uuid", "status": "done"}],
  "lastDose": null, "dosesToday": 0,
  "createdBy": {"name": "Enfermeira"}, "createdAt": "2026-12-07T09:00",
  "updatedBy": {"name": "Enfermeira"}, "updatedAt": "2026-12-07T09:00"
}
```

Sobre os campos:

- `replaces` e `replacedBy` têm a forma `{id, name, strength, startsOn, endsOn}`.
- `status`: `future`, `active`, `ended` ou `replaced`.
- `group`: `scheduled`, `prn` ou `ended`.
- `inUseUntil`: `YYYY-MM-DD` no substituído que ainda vale (troca agendada), senão `null` (R-018).
- `tags`: lista de `prn`, `outOfRoutine`, `startsOn`, `nurseOnly`, `noPrescription` e `replaced` (logic/lifecycle.md §4).
- `today` só vem nos `scheduled` com `inRoutine`.
- `lastDose` e `dosesToday` só vêm no `prn`.
- `routineOff {by:{name}, at}`: quem desativou o agendamento (só nos `scheduled` desativados e não encerrados).

`PrescriptionView`:

```json
{"id":"uuid","version":1,"doctor":"Dr. Paulo Mendes","crm":"CRM-SP 123456",
 "issuedOn":"2026-12-02","validUntil":"2027-03-02","notes":null,
 "validity":{"state":"valid|expiring|expired|none","days":3},
 "inUse":3,"file":{"contentType":"image/jpeg","size":123456},
 "fileUrl":"/api/medication/prescriptions/<id>/file",
 "createdBy":{"name":"…"},"createdAt":"…"}
```

`AdministrationView`:

```json
{"id":"uuid","medicationId":"uuid","taskId":"uuid|null","outcome":"given|not_given",
 "note":null,"by":{"name":"Ana Cuidadora"},"at":"2026-12-07T10:05",
 "givenAt":"2026-12-07T10:05","scheduledAt":"2026-12-07T10:00|null",
 "snapshot":{"name":"Losartana potássica","strength":"50 mg","form":"comprimido","route":"oral","dose":"1 comprimido"},
 "corrected": false}
```

`DoseView`:

```json
{"taskId":"uuid","date":"2026-12-07","time":"10:00","status":"pending|late|in_progress|done|skipped|cancelled",
 "version":3,
 "resident":{"id":"uuid","name":"Rui Fictício","photo":"…|null","room":"…|null"},
 "medication":{"id":"uuid","name":"…","strength":"…","form":"…","route":"…","dose":"…","guidance":null,"nurseOnly":false},
 "holder":null,"mine":false,
 "record": null,
 "previous": [],
 "permissions":{"mayRecord":true,"canStart":true,"canRecord":true,"canCorrect":false,"canRelease":false}}
```

- `room` é a acomodação do residente; vem `null` quando o perfil não vê o item no cadastro (006).
- `mayRecord` é a regra da via para quem pediu (a linha de dose da Rotina traz o mesmo em `medication.mayRecord`; a previsão de dias futuros não o traz).
- `record` é a `AdministrationView` vigente, ou `null`.
- `previous` traz as `AdministrationView` substituídas, da mais recente à mais antiga.
- `canRecord` = (pendente, atrasada ou em atendimento minha), janela aberta, dia não futuro e `may_record`.
- `canCorrect` = há `record`, (autor ou sênior), `may_record`, janela de correção aberta.

## Rotas

| Método e caminho | Quem | Corpo | Resposta |
| --- | --- | --- | --- |
| `GET /api/medication/residents/{rid}` | os três | — | `200 {resident:{id,name,archived}, today:{recorded,total,late}, medications:[MedicationView], prescriptions:[PrescriptionView], permissions:{canEdit, caregiverRoutes:[...]}}` |
| `POST /api/medication/residents/{rid}/medications` | gestor, enfermeiro | `{requestId, name, strength, form, route, dose, kind, schedule?, inRoutine?, prnWhen?, prnLimit?, startsOn?, endsOn?, guidance?, prescriptionId?}` | `201 {medication}`; reenvio `200` |
| `GET /api/medication/medications/{id}` | os três | — | `200 {medication}` |
| `POST /api/medication/medications/{id}` | gestor, enfermeiro | os campos do cadastro, completos, mais `requestId` e `version` | `200 {medication}` |
| `POST /api/medication/medications/{id}/replace` | gestor, enfermeiro | `{requestId, version, from, strength, dose, schedule?, reason?, prescriptionId?, inRoutine?}` (sem o campo, o novo herda; `prescriptionId: null` = sem receita) | `201 {medication: novo, replaced: antigo}`; reenvio `200` |
| `POST /api/medication/medications/{id}/end` | gestor, enfermeiro | `{requestId, version, on?, reason?}` (no substituído em uso, `on` até a data da nova dose) | `200 {medication}` |
| `POST /api/medication/medications/{id}/routine` | gestor, enfermeiro | `{requestId, version, enabled}` | `200 {medication}` |
| `POST /api/medication/medications/{id}/prn` | pela via | `{requestId, givenAt?, note}` (`givenAt` dentro do período do medicamento) | `201 {administration}`; reenvio `200` |
| `GET /api/medication/medications/{id}/history` | os três | — | `200 {events:[{type, at, by:{name}, detail, changes:{campo:{before,after}}|null, administration: AdministrationView|null}]}`, do mais recente ao mais antigo |
| `POST /api/medication/residents/{rid}/prescription-files?requestId=` | gestor, enfermeiro | bytes crus | `201 {file:{id,contentType,size}}`; reenvio `200` |
| `POST /api/medication/residents/{rid}/prescriptions` | gestor, enfermeiro | `{requestId, fileId, doctor, crm?, issuedOn, validUntil?, notes?}` | `201 {prescription}` |
| `POST /api/medication/prescriptions/{id}` | gestor, enfermeiro | `{requestId, version, fileId, doctor, crm?, issuedOn, validUntil?, notes?}` | `200 {prescription}` |
| `POST /api/medication/prescriptions/{id}/delete` | gestor, enfermeiro | `{requestId, version}` | `200 {prescription}`; `409 prescription-in-use` |
| `GET /api/medication/prescriptions/{id}/file` | os três | — | bytes, com `Cache-Control: private, no-store`; `404` se a receita foi excluída |
| `GET /api/medication/doses/{taskId}` | os três | — | `200 {dose}` |
| `POST /api/medication/doses/{taskId}/record` | pela via | `{requestId, administered, note?}` | `200 {dose}` |
| `POST /api/medication/administrations/{id}/correct` | autor ou gestor e enfermeiro; pela via | `{requestId, administered, note?, givenAt?}` (`givenAt` só no prn) | `200 {administration, dose|null}` |
| `GET /api/medication/residents/{rid}/grid?month=YYYY-MM` | os três | — | `200 {month, days, today, resident:{id,name,photo,room}, rows:[{medicationId,name,strength,dose,time,kind,ended,endsOn,cells:[{day, mark, count?, taskId?, administrationId?, entries?}]}]}` (`entries`: AdministrationView + `canCorrect`) |

O cuidador recebe `403` nas rotas de cadastro **antes** de o corpo ser lido.

## Mudanças em rotas existentes

- **`GET /api/access/me`:** `modules` ganha `"medication": true` **só quando ligado**. Com o módulo desligado, a chave não aparece: o contrato travado 010 compara `modules` por igualdade com `{"care": true}` e `{"care": false}` (R-002).
- **`GET /api/care/routine`:**
  - linhas `kind: "medication"` com o bloco `medication` (logic/doses.md §2);
  - `counts` inclui as doses;
  - com o módulo desligado, as doses não aparecem.
- **`GET /api/care/routine/summary`:** conta as doses com o módulo ligado (FR-027).
- **`POST /api/care/tasks/{id}/start`** em dose: `403` sem `may_record`.
- **`GET /api/care/residents/{id}/records`** (aba Cuidados): nunca traz doses.
- **`GET /api/logs`:**
  - os eventos novos saem com `source: "care"`, com `care.name` = o nome da época e `care.id` nulo;
  - o filtro por residente vale para eles;
  - com a medicação desligada, os eventos com `medication_id` ou `prescription_id` são ocultados (`LogQuery.include_medication`, padrão `True`; o PostgreSQL filtra por essas colunas).
