# Dados (019)

Nada clínico novo. Migração `0011_reports.sql`:

- `report_events`, só de anexar (`care_append_only`, da 0003): `id` identity, `at` timestamptz,
  `actor_id` uuid → `access_accounts`, `actor_name`, `resident_id` uuid → `residents`,
  `date_from`, `date_to` date, `shift_name` text nulo, `blocks` jsonb (array), `request_id` uuid
  **único**. `add_event` = `INSERT … ON CONFLICT (request_id) DO NOTHING`.
- Índice `care_tasks (resident_id, day)` para o `ReportReader` (conferir antes se já existe).

Logs: origem nova `reports` (rank 4), tipo `report_generated`, `resident` preenchido,
`detail = {period: "17/12/2026 a 23/12/2026" | "Plantão Noturno de …", blocks: "Todos" | "Destaques, …"}`.
O prefixo do `id` da vista **não pode** ser `r` (residentes já usa): usar `g-<id>`.
`LogQuery.include_reports` (False com o módulo desligado); `kind=reports`.

Configuração:

- `REPORTS_ENABLED`: `true|false`; vazio = ligado na prévia, desligado em produção; outro valor
  recusa a partida citando só o nome.
- Conteúdo da instituição: chave de **topo** opcional `report: {logo: "brand/….png"}` em
  `content/*.json` (fora de `site`: não muda o hash de aprovação nem a resposta pública). Só PNG
  ou JPEG dentro do build estático; caminho inválido ou arquivo ausente → só o nome.

Reuso (dados-reuso.md): o evento tem autor, instante, residente, período e blocos estruturados.
