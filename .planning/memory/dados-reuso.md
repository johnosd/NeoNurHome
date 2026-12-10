# Dados pensados para reuso — 10/12/2026

- **Regra do usuário:** todo dado gravado deve ser desenhado pensando no reuso futuro: relatórios, acompanhamento ao longo do tempo, variáveis para modelos de IA e contexto para chat generativo. Vale para `sdd-specify`, `sdd-plan`, `sdd-execute`, `sdd-adhoc` e `sdd-bugfix`.
- **Na spec e no plano**, registrar em poucas linhas como o dado novo poderá ser consultado depois:
  - tipo explícito e unidade;
  - autor e instante real;
  - versão do que estava valendo (ex.: a versão do modelo de cuidado);
  - nada sobrescrito sem histórico (tabelas só de anexar, eventos em `care_events`).
- **Preferir dados estruturados** e com significado estável a texto livre. Texto livre serve de contexto, mas não vira variável sem tratamento.
- **Estado atual da Rotina (012), conferido em 10/12/2026:**
  - cada atendimento é uma linha de `care_tasks`;
  - `values` e `alerts` ficam em JSONB, pela chave estável do campo (`f-` + 8 hex);
  - os números ficam em texto canônico (`"38.2"`);
  - o significado de cada chave vem de `care_template_versions` (só de anexar);
  - correções em `care_task_corrections` (antes/depois) e eventos em `care_events`, ambas só de anexar.

  Nada se perde, mas relatórios entre modelos diferentes precisam de códigos padronizados por campo, e os valores precisam ser "achatados" numa visão de leitura (ideias registradas no backlog).
- **LGPD:** os registros de cuidado são dados de saúde (sensíveis). Usar como contexto de IA, sobretudo num serviço externo, exige antes uma ADR (base legal, fornecedor, desidentificação, visibilidade por perfil da 006).
