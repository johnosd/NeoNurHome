# API `/api/reports/*` (019)

Convenções das features 010–018: sessão antes de tudo, `/api/reports` em `INTERNAL_API`
(`Origin`, `no-store`, 422 sem eco), erros por `JSONResponse` `{error, field?}`, sem corpo
Pydantic, **papel conferido antes de ler o corpo** (cuidador: `403 forbidden`). Módulo desligado:
`404 not-found`, e `modules.reports` não aparece em `/api/access/me` (ligado: `true`).

| Rota | Entrada | Resposta |
| --- | --- | --- |
| `GET /api/reports/residents?q=` | nome (sem acento/maiúscula) ou nº de prontuário exato | `{residents: [{id, name, recordNumber, archived}]}` (ativos e arquivados, por nome) |
| `GET /api/reports/options` | | `{today, blocks: [{key,label}], shifts: [{key,name,start,end}]}` |
| `GET /api/reports/residents/{id}` | `from`, `to`, `blocks?` (CSV), `shift?` | documento |
| `POST /api/reports/residents/{id}/pdf` | `{requestId, from, to, blocks?, shift?}` | `application/pdf`, `Cache-Control: no-store`, `Content-Disposition: attachment; filename="relatorio-<prontuário>-<nome-sem-acentos>-<from>-<to>.pdf"` |

`blocks`: chaves `highlights, measures, care, medication, supplies`. Ausente = todos os
disponíveis. Presente sem nenhum de `measures, care, medication, supplies` (ou lista vazia, ou
chave desconhecida) → `400 invalid-field field=blocks`. Residente inexistente → `404`.

O `POST` monta o documento, renderiza o PDF e **só então** chama `ReportStore.add_event` (um
erro na geração não deixa evento). Repetir o mesmo pedido (mesmo `requestId`, autor, residente,
período, plantão, blocos e dia) devolve o PDF sem novo evento; reusar o `requestId` para outro
pedido grava outro evento (R-009).

## Documento

```json
{
  "resident": {"id": "…", "name": "…", "recordNumber": 17, "archived": false},
  "institution": {"name": "…", "logo": "/brand/…png | null"},
  "period": {"from": "2026-12-07", "to": "2026-12-07", "label": "07/12/2026 a 07/12/2026"},
  "generatedAt": "2026-12-07T09:00",
  "generatedBy": {"name": "Ana Lima", "registration": "COREN 1 SP"},
  "availableBlocks": ["highlights", "measures", "care", "medication", "supplies"],
  "empty": false,
  "blocks": [{"key": "care", "title": "Cuidados", "note": "…", "units": []}]
}
```

`generatedBy.registration` e `period.shift {key,name,start,end}` só quando há. `empty: true` →
`blocks: []` (a tela e o PDF mostram "Nenhum registro neste período").

Unidades (na ordem de exibição):

- `{type: "cards", key: "counts", cards: [{key, title, text}]}`
- `{type: "table", key, title?, note?, columns: [string], rows: [[cell]]}`
- `{type: "empty", text}` · `{type: "legend", text}`

`cell = {text, sub?, note?, tone?}`; `tone` ∈ `ok | alert | warn | info | out | ng`.

Chaves de tabela e colunas:

| Bloco | `key` | Colunas |
| --- | --- | --- |
| highlights | `highlights` | Dia e hora · O quê · Detalhe · Autor |
| measures | `summary` | Variável · Faixa · Medições · Mínimo · Máximo · Média · Última · Fora da faixa |
| measures | `measures` | Dia · Hora · (uma por variável, "Nome unidade"; "PA mmHg") · Observação · Autor |
| care | `care-grid` | Horário e item · dd/mm… |
| care | `care-records` | Dia · Hora · Cuidado · Situação · Registro · Autor |
| medication | `current-meds` | Medicamento · Forma e via · Dose · Horários · Vigência |
| medication | `dose-grid` | Horário e item · dd/mm… |
| medication | `dose-exceptions` | Dia · Prevista · Dada às · Medicamento · Situação · Motivo ou observação · Autor |
| medication | `off-routine` | Dia · Administrações (hora · autor) · No dia |
| supplies | `supply-totals` | Material · Total no período |
| supplies | `supply-days` | Dia · Usos (hora · material · quantidade · autor) · No dia |
| authors | `authors` | Iniciais · Nome · Perfil · Registro profissional |

"Dia e hora" = `"seg 07/12 10:00"`; "O quê" ∈ `Fora da faixa, Não realizado, Sem registro, Não
administrado, Se necessário, Intercorrência, Rotina não gerada`. "Prevista" no "se necessário" é
`se necessário`. Sem autor: `—`.
