# API — `/api/care/*` (010)

Mesmas convenções de `/api/residents`. Todas as rotas exigem uma sessão pronta: sem ela, `401`, e com senha temporária, o bloqueio da 004. As escritas exigem `Origin` permitido (`403 origin-not-allowed`), porque `/api/care` entra em `INTERNAL_API`. Todas as respostas são `no-store`, e o 422 vem sem eco da entrada. Os erros vêm sempre por `JSONResponse`. Com o módulo desligado ou sem banco, qualquer rota responde `503 {"error":"care-unavailable"}`.

## Formas

```ts
Field = { key: string; label: string; type: 'text'|'textarea'|'integer'|'decimal'|'single'|'multiple'|'yesno'|'time';
          unit: string|null; group: string|null; required: boolean;
          min: number|null; max: number|null;           // só integer/decimal; senão null
          options: string[] }                            // só single/multiple; senão []
Definition = { name: string; description: string|null; fields: Field[] }
Template = Definition & { id: string; active: boolean; version: number; builtIn: boolean; used: boolean;
                          canDelete: boolean;            // canEdit && !used
                          updatedAt: string; updatedBy: string }
Version = { number: number; at: string; actorName: string; summary: Summary; definition?: Definition }
Summary = { created: true } | { added: string[]; removed: string[]; changed: string[];   // rótulos
                                reordered: boolean; renamed: boolean; description: boolean }
```

Na entrada, `definition` aceita os mesmos campos. `unit`, `group`, `required`, `min`, `max`, `options` e `description` podem faltar. `min`/`max` aceitam número ou texto com vírgula ou ponto. Configuração que não vale para o tipo é descartada sem erro (FR-015).

## Rotas

| Método e caminho | Quem | Corpo | Sucesso |
| --- | --- | --- | --- |
| `GET /api/care/templates` | todos | — | `200 {templates: Template[], permissions: {canEdit}}`; todos os não excluídos (ativos e inativos), por nome normalizado |
| `GET /api/care/templates/{id}` | todos | — | `200 {template}` |
| `POST /api/care/templates` | gestor, enfermeiro | `{requestId, definition}` | `201 {template}`; reenvio do mesmo `requestId`: `200 {template}` (o mesmo) |
| `PUT /api/care/templates/{id}` | gestor, enfermeiro | `{requestId, version, definition}` | `200 {template, changed}`; sem mudança: `changed:false`, mesma versão; reenvio: `200` sem nova versão |
| `POST /api/care/templates/{id}/deactivate` | gestor, enfermeiro | `{requestId}` | `200 {template}`; já inativo: `200`, sem evento |
| `POST /api/care/templates/{id}/activate` | gestor, enfermeiro | `{requestId}` | `200 {template}`; já ativo: `200`, sem evento |
| `POST /api/care/templates/{id}/delete` | gestor, enfermeiro | `{requestId}` | `200 {deleted: true}`; reenvio: `200` |
| `GET /api/care/templates/{id}/versions` | todos | — | `200 {versions: Version[]}` (sem `definition`, da mais recente à mais antiga) |
| `GET /api/care/templates/{id}/versions/{n}` | todos | — | `200 {version: Version}` (com `definition`) |

`requestId` é um UUID gerado pela tela a cada intenção de salvar. A tela o reutiliza só ao repetir exatamente o mesmo envio, como na 008 (R-009).

## Erros

| Código | HTTP | Corpo extra | Quando |
| --- | --- | --- | --- |
| `forbidden` | 403 | — | cuidador em qualquer escrita (checado antes de validar a entrada) |
| `not-found` | 404 | — | modelo inexistente ou excluído; versão inexistente |
| `invalid-field` | 400 | `field`, `reason` | entrada inválida (ver `logic/catalog.md`, tabela de motivos); `field` é o caminho (`name`, `fields`, `fields.2.max`, `fields.0.options`, `requestId`) |
| `name-taken` | 409 | — | nome normalizado igual ao de outro modelo não excluído |
| `template-changed` | 409 | `version` (atual) | `PUT` com versão desatualizada |
| `template-in-use` | 409 | — | exclusão de modelo usado |
| `care-unavailable` | 503 | — | módulo desligado ou sem banco |

## `/api/access/me` (alteração)

Ganha `modules: { care: boolean }`, que é `true` só quando o serviço de cuidados está ligado e disponível. A tela decide o menu só por esse campo. Sessão sem `modules` vale como `care: false`; o contrato 009 conta com isso.

## `/api/logs` (alteração)

- `kind` aceita `care`.
- Os eventos do catálogo vêm com `kind: "care"`, `id: "c-<n>"`, `type` (um dos 5 `template_*`), `actor.name` (`"Sistema"` nos modelos prontos), `resident: null`, `changes: {}`, `detail: {}` e `template: {id, name, version}`.
- Os eventos das outras origens vêm com `template: null`.
- Com o módulo desligado, os eventos de cuidados não aparecem.
