# Contrato da API — residentes (006)

Base: `/api/residents`. Fixado pelos testes travados `backend/tests/contracts/test_006_residentes.py`. Convenções herdadas da 004 (`contracts/access-api.md` da 004):

- sessão pelo cookie `__session`; conta precisa estar ativa e sem troca de senha pendente (senão `401 unauthenticated` / `403 password-change-required`), conferido a cada requisição;
- todo método não seguro (`POST`, `PATCH`, `PUT`, `DELETE`) exige `Origin` em `ACCESS_ALLOWED_ORIGINS`, conferido **antes** de qualquer regra (`403 origin-not-allowed`): o guarda `access_guard` passa a cobrir `/api/residents/`;
- respostas com `Cache-Control: no-store` e `X-Robots-Tag: noindex, nofollow`;
- erros sempre `{"error": "<código>"}` por `JSONResponse` (nunca `HTTPException`), com campos extras só onde indicado; um `422` de validação vira `{"error": "invalid-request"}` **sem ecoar a entrada** (CPF, saúde);
- módulo desligado (produção sem `RESIDENTS_ENABLED=true`) ou sem banco: `503 residents-unavailable`; anexos sem armazenamento configurado: `503 files-unavailable`;
- ids inválidos ou desconhecidos: `404 not-found`, sem detalhe.

Perfis: **gestor** e **enfermeiro** cadastram, editam, anexam, arquivam e leem o histórico; **cuidador** só lê, vê e baixa o QR (`403 forbidden` no resto). Visibilidade: logic/visibility-and-history.md.

## Visão do residente (`ResidentView`)

```json
{
  "id": "uuid", "version": 3, "archived": false, "name": "Maria da Silva",
  "photo": "/api/residents/<id>/files/<fileId>" ,
  "data": { "name": "Maria da Silva", "room": "12", "contacts": [{"id": "uuid", "name": "…", "phone": "…", "primary": true}] },
  "hidden": ["cpf", "rg", "…"],
  "files": { "admissionPhotos": [FileView], "documents": [FileView], "admissionContracts": [FileView] },
  "qrUrl": "https://<primeira origem>/app/residentes/<id>",
  "createdAt": "ISO", "createdBy": {"name": "…"}, "updatedAt": "ISO", "updatedBy": {"name": "…"},
  "permissions": {"canEdit": true, "canArchive": true, "canViewHistory": true}
}
```

- `photo` é `null` sem foto. `data` omite itens ocultos (e, nos responsáveis, os subcampos ocultos); `hidden` lista os itens ocultos para o perfil (vazio para o gestor). `files` omite categorias ocultas. `name` e `photo` nunca são ocultos.
- `FileView`: `{"id", "category", "name", "contentType", "size", "uploadedAt", "uploadedBy": {"name"}, "url": "/api/residents/<id>/files/<fileId>"}`. Nunca a chave do objeto nem o bucket.

## Rotas

| Método e caminho | Quem | Corpo / parâmetros | Sucesso | Erros |
| --- | --- | --- | --- | --- |
| `GET /api/residents?status=active\|archived` | todos | `status` padrão `active` | `200 {"residents": [{"id","name","archived","photo"}], "permissions": {"canCreate"}}` em ordem alfabética (casefold) | |
| `POST /api/residents` | gestor, enfermeiro | `{"requestId": uuid, "data": {…}}` | `201 {"resident"}`; mesmo `requestId` já aplicado: `200` com o mesmo residente | `400 invalid-field` + `field`; `403 field-hidden` + `field`; `409 cpf-taken` + `existing {id,name,archived}` |
| `GET /api/residents/{id}` | todos | | `200 {"resident"}` | `404 not-found` |
| `PATCH /api/residents/{id}` | gestor, enfermeiro | `{"requestId", "version", "data": {chaves a mudar}}` | `200 {"resident"}` (versão + 1); replay: `200` atual | `400 invalid-field`; `403 field-hidden`; `409 resident-changed` + `resident` (visão atual); `409 cpf-taken` |
| `POST /api/residents/{id}/archive` / `reactivate` | gestor, enfermeiro | `{"requestId", "version"}` | `200 {"resident"}` | `409 resident-changed` |
| `GET /api/residents/{id}/history?before=&limit=` | gestor, enfermeiro | `limit` 1–200, padrão 50 | `200 {"events": [HistoryView], "next": id\|null}` do mais recente ao mais antigo | `403 forbidden` |
| `POST /api/residents/{id}/files?category=&name=&requestId=` | gestor, enfermeiro | corpo bruto do arquivo | `201 {"file": FileView}`; replay: `200` mesmo arquivo | `400 invalid-file-type`, `400 file-too-large`, `400 invalid-field` (`name`/`category`), `403 field-hidden` + `field` = categoria, `409 file-limit`, `503 files-unavailable` |
| `GET /api/residents/{id}/files/{fileId}` | quem vê a categoria | | bytes; imagem `inline`, PDF `attachment`; `private, no-store` | `403 field-hidden` + `field`; `404 not-found` |
| `DELETE /api/residents/{id}/files/{fileId}` | gestor, enfermeiro (categoria visível) | `?requestId=` opcional | `204` | `403`, `404 not-found` |
| `GET /api/residents/{id}/qr.png` | todos | | `200 image/png`, `Content-Disposition: attachment; filename="qr-residente.png"` | `404 not-found` |
| `GET /api/residents/visibility` | gestor | | `200 {"items": [{"key","label","section"}], "hidden": {"enfermeiro": [...], "cuidador": [...]}, "changes": [VisibilityChange]}` | `403 forbidden` |
| `PUT /api/residents/visibility` | gestor | `{"requestId","role","item","visible"}` | `200` (mesma forma do `GET`) | `400 invalid-role` (gestor ou desconhecido), `400 invalid-item` (desconhecido, `name`, `photo`) |

- `category=photo` é a foto de identificação: substitui a anterior (o objeto antigo é apagado depois da transação). A remoção da foto usa `DELETE` do arquivo atual.
- `name` do arquivo: até 200 caracteres, sem barras nem caracteres de controle (saneado); obrigatório.
- `HistoryView`: `{"id", "at", "type", "actor": {"name"}, "changes": {item: {"before", "after"} | "hidden"}}`. Item oculto para o perfil aparece como a string `"hidden"`, sem valores; em `contacts`, os subcampos ocultos são removidos de `before` e `after`. Eventos de anexo de categoria oculta saem com `changes = {"<categoria>": "hidden"}`.
- `VisibilityChange`: `{"at", "actor": {"name"}, "role", "item", "visible"}`, as 50 mais recentes.
- Páginas (servidor, herdadas da 004): `/app/residentes`, `/app/residentes/novo`, `/app/residentes/{id}`, `/app/residentes/{id}/editar`, `/app/residentes/{id}/qr` e `/app/equipe/visibilidade` exigem sessão; sem ela, `302 /entrar?retorno=<caminho>`.
