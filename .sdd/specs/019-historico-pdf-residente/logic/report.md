# Regras do documento (019)

Fonte visual e de redação: `.docs/prototipos/relatorio-residente/index.html` (funções `chunks`,
`highlights`, `reportUnits`) e os prints. Portar as regras para Python; os textos saem de lá.

## 1. Uma só montagem (FR-020, FR-023)

`builder.build(source) -> dict` é puro e produz o documento de `contracts/api.md`. A tela só
desenha esse documento; o PDF renderiza o mesmo. **Nenhuma regra, total ou formatação no
frontend.** `service.py` junta a fonte (lida com um único `now`) e chama o builder.

## 2. Fonte de cada dado

| Dado | De onde | Cuidado |
| --- | --- | --- |
| Tarefas e doses previstas | `ReportReader.tasks` | antes, `care.tasks.sync.ensure(now)` (como o resumo da 014) |
| Correções de cuidado | `ReportReader.corrections` (lote) | todas: cada campo usa a última correção que mudou ELE; `before` dela é o valor anterior imediato |
| Medidas | `ReportReader.observations` | só vigentes; `alert`, `range_*` e `unit` são a foto da época |
| Rótulos e tipos dos campos | `care.get_version(template_id, template_version)` + `Catalog.resolve` se houver variáveis | cache por (modelo, versão) |
| Rotina não gerada | `care.tasks.sync.state.not_generated(dia)` | só dias até hoje; pausa geral não marca |
| Medicamentos | `MedicationStore.list_for_resident` | vigência: reusar `medication/rules.py` (`status`, `closed`, `in_use_until`), nunca reimplementar |
| Registros de dose | `administrations_for_resident(since, until)` | o filtro é por `given_at`, que na dose da Rotina é o instante do registro: pedir `[início − 1 dia, fim + 3 dias)` e casar por `task_id`. Devolve também os substituídos (`replaced_by_id`) |
| Materiais | `SupplyStore.current_uses(resident_id=…)` | traz anulados: filtrar `voided`; o anterior vem de `get_use(replaces_id)` |
| Avaliações | `AssessmentStore.list_for_resident` (`current.data.vitals`); nas corrigidas, `versions` até a vigente | pular se `nursingAssessment` estiver oculto para o perfil (`hidden_for`) |
| Autor | `AccessStore.get_account` (nome, perfil) + `RegistrationStore.at(conta, instante do último registro dela no documento)` | |
| Plantão | `ShiftStore.current` + `shifts.window(shift, dia)` | |

Não chamar `TaskService.routine` por dia (lê todos os residentes) nem estender `TaskStore`,
`MedicationStore` ou `SupplyStore` (Protocols congelados por contratos).

## 3. Período

- `from`/`to` `AAAA-MM-DD`; erro `400 invalid-field` com `field`: `from` (formato, ano antes de 1900, invertido,
  mais de 93 dias contando os dois), `to` (formato, futuro).
- Plantão: `shift=<chave>&from=<dia em que começa>`; `to` ignorado; chave desconhecida →
  `field=shift`. Filtro por instante: tarefa por `scheduled_at`, "se necessário" por `given_at`,
  material por `used_at`; avaliação entra se `assessed_on` = dia do plantão. Colunas da grade:
  as datas que a janela toca.
- Dia: tarefa e dose prevista = `task.day`; "se necessário" e fora da Rotina = dia local de
  `given_at`; material = dia local de `used_at`.

## 4. Situação da célula

| Tarefa | Cuidado | Dose |
| --- | --- | --- |
| `completed` | `R` | `A` |
| `skipped` | `N` | `NA` |
| `cancelled` | não existe no relatório | idem |
| `pending` e `window_open(task, now)` | `…` | `…` |
| `pending` e janela fechada | `SR` | `SR` |
| dia não gerado (coluna inteira) | `RNG` | `RNG` |
| sem tarefa | vazio | vazio |

Corrigido: texto com `*` (`R*`, `NA*`) e `note` "* corrigido: antes …; por XX em dd/mm às HH:MM".
`sub` = iniciais (na dose variável, `4 UI · XX`). Fora da vigência: célula vazia com `tone: out`.

Trechos (`chunks`): corta antes do dia 1 e do dia 16, e nunca passa de 16 colunas. Cada trecho é
uma tabela `care-grid`/`dose-grid`; só entram linhas com tarefa no trecho.

Trecho com dia sem Rotina gerada (`RNG`): as doses que existiriam no dia (`medication/doses.py:occurrences`,
a partir da criação do medicamento) ganham linha. Cuidados sem tarefa nenhuma no trecho: unidade `empty`
com `RNG` e os dias, nunca "Nenhum cuidado previsto".

- Cuidado: uma linha por (associação, horário) → `"HH:MM · Nome"`; pontual →
  `"HH:MM · Nome (pontual)"`, e duas pontuais iguais no mesmo dia e horário são duas linhas.
  Ordem: horário, nome.
- Dose: uma linha por (medicamento, horário, concentração, dose). Os dados vêm da cópia do
  registro; células sem registro (`SR`, `…`) usam a linha mais recente daquele medicamento e
  horário. `sub` da linha = "dose, via".

## 5. Blocos

Ordem: `highlights`, `measures`, `care`, `medication`, `supplies`, `authors`. `authors` sempre
entra (mesmo sem linhas). Bloco de módulo desligado não existe (`measures`/`care` = Cuidados).
`empty: true` e `blocks: []` só quando não há **nenhum** registro no período em nenhum módulo,
independentemente dos blocos escolhidos.

- **Destaques:** unidade `cards` (contagens dos blocos incluídos) e tabela `highlights` ordenada
  por dia e hora; sem itens, unidade `empty` "Nenhuma exceção registrada no período" (sem
  tabela). "Fora da faixa" segue o que o documento mostra: com `care`, todos os números; só com `measures`, os
  que têm variável (o campo livre não aparece ali). Itens de cuidado exigem `care`; de dose,
  `medication`. O detalhe usa só o valor **vigente** (o anterior fica na nota das medições e
  grades). "Em aberto" nunca entra. Intercorrência = observação **vigente** com
  `variable == "intercorrencias"` e texto (código do catálogo, nunca o rótulo).
- **Medições:** variáveis numéricas com ao menos um valor, na ordem do catálogo;
  `pressao_sistolica`/`pressao_diastolica` juntas na coluna `"PA mmHg"` (`120/80`; só uma: valor
  com o rótulo). A tabela leva no máximo 6 variáveis: acima disso vira faixas "(1 de N)", a
  primeira com todos os atendimentos, a observação e a nota. Faixa do resumo = a da última medição
  da Rotina; unidade = a do catálogo. Resumo por variável (sistólica e diastólica separadas). Número em pt-BR
  (vírgula), valor como gravado; média com 1 casa; "Última" pela `measured_at`, com `sub`
  dd/mm HH:MM; fora da faixa: `▲ 38,4` / `▼ 34,0` e `tone: alert`. Tabela por atendimento:
  "Dia" e "Hora" previstas, ordem (dia, hora). Sem variáveis ligadas: unidade `empty`.
- **Correções de dose** (Phase 8): "se necessário" corrigida para "não administrou" é destaque e contagem
de não administrada, nunca de "se necessário". A linha do detalhamento leva a quantidade aplicada
vigente antes do motivo. No "se necessário", a nota traz o horário anterior; o serviço busca o
registro substituído mesmo fora do período. Material: a nota traz o horário (e o dia) anterior
quando mudou. Avaliação de enfermagem: compara as versões e cada medida (e o dia) leva a nota da última
correção que mudou ela (só texto não apaga a marca); a hora é a da versão 1.
- **Correções em cadeia** (Phase 11): um campo corrigido não perde a marca quando outra correção muda
outro campo; as notas saem juntas, da mais nova para a mais antiga. Correção que apagou todos os valores
continua nos registros descritivos ("Sem valores"). A nota de dose traz a quantidade e o motivo anteriores.
- **Se necessário** é o registro sem tarefa e sem `scheduled_at`: nunca decidir pelo tipo atual do
medicamento, que pode ser editado depois (R-010).

**Cuidados** (cabeçalho das grades: "qui 10/12"; a intercorrência entra sempre nos registros
  descritivos e, sem o bloco Medições, nada se omite): grade(s), legenda, tabela `care-records`: todo atendimento com algum campo que
  **não** foi para Medições (não numérico, numérico sem variável, observação) e todo não
  realizado ("Motivo: …"). Número com a unidade do campo e ▲/▼ pelo `alerts` da tarefa.
- **Medicamentos:** `current-meds` (vigentes em `to`; a janela do plantão usa o dia inicial),
  grade(s), `dose-exceptions` (NA, SR, corrigidas, "se necessário"), `off-routine`
  (`task_id` nulo com `scheduled_at`; hoje sem origem no sistema, R-010). "Dada às" traz o dia quando não é o previsto. Motivo: `REASON_LABEL` + " — " + nota. A nota de correção diz o
  resultado anterior ("antes Administrado").
- **Materiais:** `supply-totals` (`["Material","Total no período"]`, texto = quantidade, `sub` =
  unidade) e `supply-days`. Nunca ler `unit_price_cents`.

**PDF:** o texto passa por `pdf._drawable`: o que a fonte não desenha vira "[símbolo]" (nunca some).

**Leitura coerente:** `service.document` relê as versões das tarefas depois de juntar a fonte e, se alguma
mudou, lê tudo de novo (até 3 vezes).

## 6. Autores

Iniciais = primeira letra da primeira e da última palavra do nome (uma palavra: uma letra).
Repetidas: a ordem por (nome sem maiúsculas, id) dá `AL`, `AL2`… Calcular depois de saber todos
os autores dos blocos incluídos, e usar o mesmo mapa nas células, linhas e legenda. Perfil com
os rótulos já usados no app ("Gestor", "Enfermeiro", "Cuidador").
