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

  Nada se perde, mas relatórios entre modelos diferentes precisavam de códigos padronizados e de uma visão achatada: é o que a 015 entregou.
- **Porta de leitura para relatórios (015, conferida em 11/12/2026):**
  - consultar a visão `care_observation_series`, nunca `care_observations` nem `care_tasks.values`: só ela aplica "vigente" e "variável em vigor" (vínculos refeitos);
  - identificar a medida por `variable_code` (`temperatura`, `pressao_sistolica`…), nunca pela chave do campo nem pelo nome;
  - `measured_at` é quando foi medido e não muda na correção; `recorded_at` é quando a linha foi gravada;
  - `unit`, `range_*` e `alert` são a fotografia do momento. Mudar a faixa não reescreve alertas antigos;
  - o PostgreSQL pode ligar o JIT em consultas que abrem jsonb e custar centenas de ms: medir com `EXPLAIN ANALYZE` (R-009 da 015).
- **Medicação (017, conferida em 12/12/2026):**
  - consultar a visão `med_administration_series` (só os registros vigentes), não `med_administrations` direto, que guarda também os substituídos por correção;
  - cada registro leva a cópia de nome, concentração, forma, via e dose do momento; o medicamento atual pode ter mudado depois;
  - `given_at` é quando foi dado (informado no "se necessário"), `recorded_at` é quando foi gravado, `scheduled_at` é o previsto (nulo no "se necessário");
  - a visão não é exposta por rota.
- **Materiais (018, conferida em 22/12/2026):**
  - consultar a visão `supply_use_series` (só usos vigentes e não anulados), não `supply_uses` direto, que guarda também os substituídos e os anulados;
  - cada uso leva a cópia do material (nome, código, categoria, unidade) e o preço unitário do momento; `value_cents` = quantidade × preço da época, nunca o preço atual;
  - `used_at` é quando foi usado (decide o dia e o período no fuso da casa) e `recorded_at` quando foi gravado; `corrected` diz se a linha substituiu outra;
  - o `item_code` opcional é a chave para ligar a um ERP terceiro; a visão não é exposta por rota;
  - dinheiro é custo da casa e não vai ao cuidador em nenhuma resposta.
- **LGPD:** os registros de cuidado são dados de saúde (sensíveis). Usar como contexto de IA, sobretudo num serviço externo, exige antes uma ADR (base legal, fornecedor, desidentificação, visibilidade por perfil da 006).
