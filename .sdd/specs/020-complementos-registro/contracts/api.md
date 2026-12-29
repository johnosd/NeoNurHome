# API: 020 Complementos de registro

Convenções do projeto: erros por `JSONResponse` (`{"error": ..., "field"?, "reason"?}`), instantes `AAAA-MM-DDTHH:MM` no fuso da casa (medicação, cuidados) ou ISO completo (acesso), `requestId` em toda escrita assistencial, papel conferido **antes de ler o corpo**. Campos novos só aparecem quando a parte está ligada (D-009) e, nas respostas que os contratos travados comparam por igualdade, só quando têm valor.

## Medicação (US1) — `/api/medication`

### Medicamento (criar, editar, trocar)

Corpo: os campos da 017 mais `doseVariable` (bool, padrão `false`), `doseUnit`, `doseRule`. Com `doseVariable: true`, `dose` é ignorado e o servidor grava `"Dose variável (<unidade>)"`.

Erros novos: `400 invalid-field` com `field` `doseUnit` ou `doseRule` (`reason` `required` ou `too-long`).

Visão do medicamento (`medication`): ganha `doseVariable` (sempre) e, quando `true`, `doseUnit` e `doseRule`. O bloco `medication` da dose (`GET /doses/{taskId}`) e das linhas da Rotina ganha os mesmos três campos.

### Registro da dose, "se necessário" e correção

`POST /doses/{taskId}/record`, `POST /medications/{id}/prn`, `POST /administrations/{id}/correct`. Corpo novo:

| Campo | Quando | Regra |
| --- | --- | --- |
| `appliedDose` | `administered: true` (e sempre no prn) de medicamento de dose variável | obrigatório; texto ou número, `> 0`, até 2 casas, até `9999.99`. Em dose fixa: `400 field appliedDose reason not-variable` |
| `reason` | `administered: false` | obrigatório com `require_reason` ligado (D-007); um de `refused, away, hospital, asleep, held, out_of_stock, other`; com `administered: true`: `reason not-allowed` |
| `note` | como na 017 | continua obrigatória em todo "não" e no prn |

Ordem de validação: `administered` → `appliedDose` → `reason` → `note`. Erro: `400 {"error": "invalid-field", "field": "appliedDose"|"reason", "reason": "required"|"invalid"|"not-variable"|"not-allowed"}`.

Visão do registro (`record`, `previous[]`, `administration`): ganha, **só quando há valor**, `applied: {"amount": "4", "unit": "UI"}` (decimal canônico sem zeros à direita) e `reason: "hospital"`. A `snapshot` NÃO muda (o contrato 017 a compara por igualdade).

Linhas de dose da Rotina (`GET /api/care/routine`): ganham `doseRecord: {"applied"?, "reason"?}` quando o registro vigente tem um dos dois (D-012).

## Registro profissional (US2) — `/api/access`

- `GET /accounts`: cada conta ganha `registration: null | {"council", "number", "uf", "other"?, "label"}` (só com o recurso ligado).
- `POST /accounts`: aceita `registration` opcional (mesmo formato; inválido = `400 invalid-field`, nada criado).
- `PUT /accounts/{id}/registration` (só gestor; 403 antes do corpo): corpo `{"registration": {...} | null}` → `200 {"account": <conta>}`. Erros: `400 {"error": "invalid-field", "field": "council"|"other"|"number"|"uf"}`, `404 not-found`. Sem mudança: 200 e nada auditado. Com o recurso desligado: `404 not-found`.
- `GET /audit`: eventos `registration_changed` com `detail {"from": "COREN 123456 MG"|null, "to": ...}`.

## Prontuário (US2) — `/api/residents`

`recordNumber` (inteiro) na visão do residente e em cada item da lista, para qualquer perfil, quando o store numera. Não entra no objeto `existing` do `409 cpf-taken` (contrato 006 o compara por igualdade). `PATCH` com `data.recordNumber` continua `400 invalid-field` (não é item da ficha).

## Avaliação de enfermagem (US3) — `/api/residents/{residentId}/assessments`

| Rota | Quem | Resposta |
| --- | --- | --- |
| `GET ` | quem vê o item `nursingAssessment` | `200 {"assessments": [resumo], "permissions": {"canCreate"}}`, da mais recente para a mais antiga; item oculto: `403 {"error": "field-hidden", "field": "nursingAssessment"}` |
| `POST ` | gestor e enfermeiro (403 antes do corpo) | `201 {"assessment": <completa>}`; reenvio do `requestId`: `200` com a mesma |
| `GET /{id}` | idem ao `GET` da lista | `200 {"assessment": <completa>}` |
| `POST /{id}/correct` | gestor e enfermeiro | corpo `{"requestId", "version", "assessedOn", "data"}`; `200`; `409 assessment-changed` com `current` |

Corpo de criação: `{"requestId", "assessedOn": "AAAA-MM-DD", "data": {...}}` (logic/avaliacao.md §2). Erros: `400 invalid-field` (`field` = `assessedOn` com `reason` `required`/`invalid`/`future`, ou o caminho do campo, ex. `vitals.weight`, `medications.0.name`), `409 resident-archived` (cria; corrigir continua valendo), `404 not-found`.

Resumo: `{"id", "kind": "admission"|"reassessment", "assessedOn", "version", "by": {"name", "registration"?}, "at", "updatedAt", "updatedBy": {"name", "registration"?}}`. Completa: resumo + `data` + `versions: [{"version", "at", "by"}]` + `previous: {"id", "assessedOn", "data"} | null` (a avaliação imediatamente anterior na ordem, para comparar; FR-019) + `permissions {"canCorrect"}`. `by` é o autor da versão 1; `updatedBy`, o da vigente.

## Plantões (US4) — `/api/care`

- `GET /shifts` (só gestor) → `200 {"shifts": [{"key", "name", "start", "end"}], "version", "at", "by"}`; nunca configurado: `shifts: []`, `version: 0`.
- `PUT /shifts` (só gestor, 403 antes do corpo): `{"requestId", "version", "shifts": [{"name", "start", "end"}]}` → `200` (mesmo formato do GET, ordenado pelo início). Erros: `400 {"error": "invalid-shifts", "reason": "count"|"name"|"time"|"empty"|"gap"|"overlap", "at"?: "HH:MM", "shifts"?: [nomes]}`; `409 shifts-changed` com `current`. Lista vazia = "Remover todos".
- `GET /routine`: ganha `shifts` (a lista vigente; `[]` sem plantões) e, só com plantões, cada linha ganha `shift: {"key", "day": "AAAA-MM-DD"}` (o dia do plantão, que na madrugada é o anterior; FR-023).
- Recurso desligado (sem store): `GET/PUT /shifts` = `404 not-found` e a Rotina igual à de hoje.
