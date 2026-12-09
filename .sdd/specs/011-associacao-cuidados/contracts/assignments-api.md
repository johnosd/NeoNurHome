# API — associações de cuidado (011)

Mesmas convenções de `/api/care` (010): sessão pronta obrigatória (`401` sem ela), escritas com `Origin` permitido (`403 origin-not-allowed`), respostas `no-store`, erros sempre por `JSONResponse`. Módulo de cuidados desligado ou sem banco: `503 {"error":"care-unavailable"}`. Módulo de residentes desligado: `503 {"error":"residents-unavailable"}`.

**Permissão antes do corpo:** em toda escrita, cuidador recebe `403 {"error":"forbidden"}` antes de qualquer leitura ou validação do JSON.

## Formas

```ts
Schedule = { kind: 'daily'|'weekly'|'monthly'|'once'; times: string[];   // "HH:MM", crescentes, sem repetir
             weekdays: number[]; monthDays: number[]; onDate: string|null }  // vazios fora do tipo
Assignment = {
  id: string; residentId: string;
  template: { id: string; name: string; version: number; latestVersion: number; active: boolean };
  startsOn: string; endsOn: string|null; notes: string|null;          // datas "YYYY-MM-DD"
  pausedOn: string|null; resumeOn: string|null; ended: boolean;
  status: 'future'|'active'|'paused'|'ended';
  schedules: Schedule[];
  summary: string;                     // logic/schedule.md §3
  next: string[];                      // até 5, "YYYY-MM-DDTHH:MM" no fuso da casa
  version: number; updatedAt: string; updatedBy: string }
```

Na entrada, um horário aceita `H:MM` ou `HH:MM` (normalizado para `HH:MM`); a ordem dos dias e horários não importa (o servidor ordena). Campos que não valem para o tipo são descartados sem erro.

## Rotas

| Método e caminho | Quem | Corpo | Sucesso |
| --- | --- | --- | --- |
| `GET /api/care/residents/{residentId}/assignments` | todos | — | `200 {assignments: Assignment[], permissions: {canEdit}}` (não excluídas, por criação) |
| `POST /api/care/residents/{residentId}/assignments` | gestor, enfermeiro | `{requestId, templateId, startsOn?, endsOn?, notes?, schedules}` | `201 {assignment}`; reenvio: `200` com a mesma |
| `GET /api/care/assignments/{id}` | todos | — | `200 {assignment}` |
| `PUT /api/care/assignments/{id}` | gestor, enfermeiro | `{requestId, version, startsOn, endsOn, notes, schedules}` | `200 {assignment}` |
| `POST /api/care/assignments/{id}/pause` | gestor, enfermeiro | `{requestId, version, resumeOn?}` | `200 {assignment}` (pausa hoje) |
| `POST /api/care/assignments/{id}/resume` | gestor, enfermeiro | `{requestId, version}` | `200 {assignment}` |
| `POST /api/care/assignments/{id}/end` | gestor, enfermeiro | `{requestId, version}` | `200 {assignment}` (encerra agora) |
| `POST /api/care/assignments/{id}/reopen` | gestor, enfermeiro | `{requestId, version}` | `200 {assignment}` |
| `POST /api/care/assignments/{id}/update-version` | gestor, enfermeiro | `{requestId, version}` | `200 {assignment}` (versão atual do modelo) |
| `POST /api/care/assignments/{id}/delete` | gestor, enfermeiro | `{requestId}` | `200 {deleted: true}`; reenvio: `200` |

Reenvio de um `requestId` já aplicado: `200` com o estado atual, sem nova versão nem evento.

## Erros

| Código | HTTP | Corpo extra | Quando |
| --- | --- | --- | --- |
| `forbidden` | 403 | — | cuidador em qualquer escrita |
| `not-found` | 404 | — | residente, associação ou modelo inexistente (ou excluído) |
| `invalid-field` | 400 | `field`, `reason` | entrada inválida (logic/schedule.md §2) |
| `already-assigned` | 409 | — | residente já tem associação a esse modelo |
| `template-unavailable` | 409 | — | modelo desativado ao criar |
| `assignment-changed` | 409 | `version` (atual) | versão desatualizada |
| `resident-archived` | 409 | — | escrita em residente arquivado |
| `care-unavailable` / `residents-unavailable` | 503 | — | módulo desligado |

## Alterações em superfícies existentes

- **Catálogo (010):** a visão do modelo ganha `usedBy: number` (associações não excluídas). `POST /templates/{id}/delete` passa a responder `409 template-in-use` quando `usedBy > 0`.
- **Logs (009/010):** eventos `assignment_*` com `kind: "care"`, `template {id, name, version}` e `resident {id, name}` (nome atual do cadastro). Só o gestor.
