"""`LogsStore` sobre PostgreSQL: uma consulta sobre `access_audit`, `resident_history`,
`care_events`, `supply_events` (018) e `report_events` (019).

Só leitura, no pool do acesso. A ordem é (at, origem, id) decrescente e o cursor é estritamente
menor (logic/logs.md). Todo valor vai por parâmetro nomeado.
"""

from psycopg_pool import AsyncConnectionPool

from app.logs.store import LogEntry, LogQuery

_QUERY = """
SELECT * FROM (
  SELECT 'access' AS source, 0 AS rank, au.id, au.at, au.type,
         au.actor_id::text AS actor_id, au.target_id::text AS target_id,
         actor.full_name AS actor_name, actor.username AS actor_username,
         target.username AS target_username,
         NULL::text AS resident_id, NULL::text AS resident_name,
         au.detail, '{}'::jsonb AS changes, NULL::jsonb AS care, NULL::jsonb AS task,
         NULL::jsonb AS supply
    FROM access_audit au
    LEFT JOIN access_accounts actor ON actor.id = au.actor_id
    LEFT JOIN access_accounts target ON target.id = au.target_id
   WHERE %(want_access)s::boolean
  UNION ALL
  SELECT 'residents', 1, h.id, h.at, h.type,
         h.actor_id::text, NULL::text,
         h.actor_name, NULL::text,
         NULL::text,
         h.resident_id::text, r.data->>'name',
         '{}'::jsonb, h.changes, NULL::jsonb, NULL::jsonb, NULL::jsonb
    FROM resident_history h
    LEFT JOIN residents r ON r.id = h.resident_id
   WHERE %(want_residents)s::boolean
  UNION ALL
  SELECT 'care', 2, c.id, c.at, c.type,
         c.actor_id::text, NULL::text,
         c.actor_name, NULL::text,
         NULL::text,
         c.resident_id::text, cr.data->>'name',
         CASE WHEN c.type = 'task_note_changed'
                THEN jsonb_build_object('before', n."before", 'after', n."after")
              -- 020: a dose aplicada ("4 UI") ou o código do motivo, do próprio registro
              WHEN m.applied_amount IS NOT NULL THEN jsonb_build_object('reason',
                replace(trim_scale(m.applied_amount)::text, '.', ',') || ' ' || m.applied_unit)
              WHEN m.reason IS NOT NULL THEN jsonb_build_object('reason', m.reason)
              WHEN c.detail IS NULL THEN '{}'::jsonb
              -- 015: nome da variável na época
              WHEN c.variable_code IS NOT NULL THEN jsonb_build_object('variable', c.detail)
              ELSE jsonb_build_object('reason', c.detail) END,
         '{}'::jsonb,
         CASE WHEN c.template_name IS NULL THEN NULL
              ELSE jsonb_build_object('id', c.template_id::text, 'name', c.template_name,
                                      'version', c.version) END,
         CASE WHEN t.id IS NULL THEN NULL  -- 013: dia e horário do atendimento (FR-007)
              ELSE jsonb_build_object('date', t.day::text,
                                      'time', to_char(t."time", 'HH24:MI')) END,
         NULL::jsonb
    FROM care_events c
    LEFT JOIN residents cr ON cr.id = c.resident_id
    LEFT JOIN care_tasks t ON t.id = c.task_id
    LEFT JOIN care_task_notes n ON n.request_id = c.request_id  -- 013: antes e depois
    LEFT JOIN med_administrations m ON m.request_id = c.request_id  -- 020: a dose registrada
   WHERE %(want_care)s::boolean
     AND (%(want_medication)s::boolean
          OR (c.medication_id IS NULL AND c.prescription_id IS NULL))
  UNION ALL
  -- 018: materiais (cadastro e usos); o nome do material é o da época do evento
  SELECT 'supplies', 3, s.id, s.at, s.type,
         s.actor_id::text, NULL::text,
         s.actor_name, NULL::text,
         NULL::text,
         s.resident_id::text, sr.data->>'name',
         CASE WHEN s.detail IS NULL THEN '{}'::jsonb
              ELSE jsonb_build_object('reason', s.detail) END,
         '{}'::jsonb, NULL::jsonb, NULL::jsonb,
         jsonb_build_object('itemId', s.item_id::text, 'name', s.item_name)
    FROM supply_events s
    LEFT JOIN residents sr ON sr.id = s.resident_id
   WHERE %(want_supplies)s::boolean
  UNION ALL
  -- 019: geração de PDF do relatório; o texto é montado pelo serviço
  SELECT 'reports', 4, p.id, p.at, 'report_generated',
         p.actor_id::text, NULL::text,
         p.actor_name, NULL::text,
         NULL::text,
         p.resident_id::text, pr.data->>'name',
         jsonb_build_object('from', p.date_from::text, 'to', p.date_to::text,
                            'shift', p.shift_name, 'blocks', p.blocks),
         '{}'::jsonb, NULL::jsonb, NULL::jsonb, NULL::jsonb
    FROM report_events p
    LEFT JOIN residents pr ON pr.id = p.resident_id
   WHERE %(want_reports)s::boolean
) e
WHERE (%(since)s::timestamptz IS NULL OR e.at >= %(since)s::timestamptz)
  AND (%(until)s::timestamptz IS NULL OR e.at <= %(until)s::timestamptz)
  AND (%(resident)s::text IS NULL OR e.resident_id = %(resident)s::text)
  AND (%(account)s::text IS NULL
       OR e.actor_id = %(account)s::text OR e.target_id = %(account)s::text)
  AND (%(before_at)s::timestamptz IS NULL
       OR (e.at, e.rank, e.id)
          < (%(before_at)s::timestamptz, %(before_rank)s::int, %(before_id)s::bigint))
ORDER BY e.at DESC, e.rank DESC, e.id DESC
LIMIT %(limit)s
"""


class PostgresLogsStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def list_logs(self, query: LogQuery) -> list[LogEntry]:
        before = query.before
        parameters = {
            "want_access": query.kind in ("all", "access"),
            "want_residents": query.include_residents and query.kind in ("all", "residents"),
            "want_care": query.include_care and query.kind in ("all", "care"),
            "want_medication": query.include_medication,
            "want_supplies": query.include_supplies and query.kind in ("all", "supplies"),
            "want_reports": query.include_reports and query.kind in ("all", "reports"),
            "since": query.since,
            "until": query.until,
            "resident": query.resident_id,
            "account": query.account_id,
            "before_at": before.at if before else None,
            "before_rank": before.rank if before else None,
            "before_id": before.id if before else None,
            "limit": query.limit,
        }
        async with self._pool.connection() as conn:
            cursor = await conn.execute(_QUERY, parameters)
            rows = await cursor.fetchall()
        return [
            LogEntry(
                source=row["source"],
                id=row["id"],
                at=row["at"],
                type=row["type"],
                actor_id=row["actor_id"],
                actor_name=row["actor_name"],
                actor_username=row["actor_username"],
                target_username=row["target_username"],
                resident_id=row["resident_id"],
                resident_name=row["resident_name"],
                detail=row["detail"],
                changes=row["changes"],
                care=row["care"] or {},
                task=row["task"] or {},
                supply=row["supply"] or {},
            )
            for row in rows
        ]
