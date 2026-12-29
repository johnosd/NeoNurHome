# Lógica: avaliação de enfermagem (US3)

## 1. Fonte da redação

A redação de grupos, campos e opções é a do **protótipo aprovado** (`.docs/prototipos/complementos-registro/index.html`, constante `G`, 2026-12-27), que refina o FR-018 (ex.: "Linfonodos palpáveis", "Hérnia: Não/Sim", dieta com a sigla explicada, MMSS/MMII com a força e os achados). O esquema vive em `backend/app/residents/assessment_schema.py` (dados puros) e é **espelhado** em `frontend/src/features/residents/assessment/schema.ts`; `backend/tests/test_assessment_schema_mirror.py` confere chaves, tipos e opções, como o `test_residents_catalog_mirror.py` faz com a ficha.

## 2. Formato de `data`

Objeto de seções; seção ausente ou vazia = não avaliada. Toda chave desconhecida é recusada (`invalid-field` com o caminho). Tipos:

| Tipo | JSON | Regra |
| --- | --- | --- |
| `num` | número ou texto com ponto | dentro dos limites da tabela §3; volta como texto canônico ("72.5") |
| `one` | texto | uma das opções |
| `many` | lista de textos | opções sem repetição, na ordem do esquema |
| `side` | lista ⊂ `["Direito", "Esquerdo"]` | |
| `text` | texto | até 200 caracteres |
| `area` | texto | até 2000 caracteres |
| `date` | `AAAA-MM-DD` | não futura |
| `list` | lista de objetos | até 30 itens; colunas texto até 100 (grau da úlcera: `I`–`IV`); item sem nenhuma coluna preenchida é descartado |

Um subcampo condicional (`when` no protótipo) só é aceito quando a condição vale; se não vale, é **descartado** (não é erro), para a tela poder trocar a opção sem limpar.

Seções e chaves (protótipo → API):

| Seção (`data.<chave>`) | Campos |
| --- | --- |
| `vitals` | `weight`, `height`, `systolic`, `diastolic`, `heartRate`, `pulse`, `respiratoryRate`, `temperature` (todos `num`) |
| `nutrition` | `status` (one), `notes` (text) |
| `consciousness` | `level` (one), `notes` (text) |
| `speech` | `status` (one) |
| `headNeck` | `skull` (one) + `skullDetail` (text, se Abaulamentos); `scalp` (many); `vision` (one) + `visionSide` (side, se Diminuída) + `visionOther` (text); `pupils` (one) + `pupilsSide` (side, se Miose/Midríase); `nose` (many); `mouth` (many); `tongue` (one); `oralMucosa` (one); `neck` (one) + `neckDetail` (text, se Linfonodos palpáveis); `earPinna` (one); `hearing` (one) + `hearingSide` (side, se Diminuída) + `hearingOther` (text) |
| `skin` | `color`, `hydration`, `jaundice`, `cyanosis` (one); `lesions` (many); `notes` (text); `pressureUlcers` (list: `site`, `grade`); `dressings` (list: `description`, `region`, `aspect`, `type`) |
| `cardio` | `auscultation` (one) + `murmur` (text, se Com sopro); `ictus` (one); `perfusion` (one) + `perfusionWhere` (text, se Diminuída); `pulse` (many) |
| `respiratory` | `breathSounds` (one) + `breathSoundsWhere` (text, se MV−); `expansion` (one); `pattern` (one); `cough` (many); `adventitious` (many) + `adventitiousWhere` (text, se algum) |
| `gastro` | `abdomen` (many); `bowelSounds` (one); `hernia` (one) + `herniaWhere` (text, se Sim); `percussion` (one); `pain` (one); `diet` (one); `stools` (many) |
| `genitourinary` | `findings` (many) + `svdDate` (date, se SVD); `notes` (text) |
| `locomotor` | `upperStrength` (one) + `upper` (many) + `upperDetail` (text); `lowerStrength` (one) + `lower` (many) + `lowerDetail` (text); `notes` (text) |
| `dependency` | `eating`, `bathing`, `dressing`, `stairs`, `walking`, `bedMobility`: inteiro 0–3 (a tela mostra "0 Independente"… "3 Dependente"; sem soma) |
| `medications` | list: `name` (obrigatório no item), `dose`, `schedule`, `notes` (até 500) |
| `notes` | area |

## 3. Medidas para a série (FR-020, D-008)

| Campo | `variable_code` | Unidade | Limites aceitos |
| --- | --- | --- | --- |
| `weight` | `peso` | kg | 1–400, 1 casa |
| `height` | `altura` | m | 0.30–2.50, 2 casas |
| `systolic` | `pressao_sistolica` | mmHg | 30–300, inteiro |
| `diastolic` | `pressao_diastolica` | mmHg | 20–200, inteiro |
| `heartRate` | `frequencia_cardiaca` | bpm | 20–250, inteiro |
| `pulse` | `pulso` | bpm | 20–250, inteiro |
| `respiratoryRate` | `frequencia_respiratoria` | ipm | 1–80, inteiro |
| `temperature` | `temperatura` | °C | 30.0–45.0, 1 casa |

Os códigos são constantes (`peso` é o do script de pré-configuração; os demais, os da 015). `altura` e `pulso` não são variáveis do catálogo: a medida fica na série mesmo assim (sem FK). PA só com sistólica E diastólica (uma sem a outra: `invalid-field vitals.diastolic` ou `vitals.systolic`, `reason paired`). `measured_at` = meio-dia da data da avaliação no fuso da casa, com `date_only` na visão (o relatório mostra só a data).

## 4. Tipo, ordem e comparação

- Ordem da lista: `(assessed_on, created_at, id)` decrescente. A última dessa ordem (a mais antiga) é `admission`; as outras, `reassessment` (FR-013). O tipo é recalculado a cada leitura.
- `previous` de uma avaliação = a imediatamente mais antiga na mesma ordem (ou `null`). A tela de **nova** reavaliação usa a mais recente da lista como "anterior".
- Comparação (tela): campo diferente do anterior ganha "mudou"; "Igual à anterior" copia a seção inteira (é a confirmação do FR-019). Nada é copiado sem esse clique.

## 5. Permissões e visibilidade

- Criar e corrigir: `actor.can_edit` (gestor, enfermeiro), conferido **antes** de ler o corpo (`read_body` depois do papel, como a 011).
- Ler: o item `nursingAssessment` não pode estar oculto para o perfil (`hidden_for(role, store.get_hidden())`); oculto = `403 field-hidden` na lista e no detalhe.
- O item entra em `catalog.ITEMS` na seção `health` ("Avaliações de enfermagem") e em `CONFIGURABLE`, NÃO em `DEFAULT_HIDDEN`, nem em `KNOWN` da validação da ficha, nem em `completion.COUNTED` (R-005). Espelhar em `catalog.ts`.
- Residente arquivado: lê e corrige; não cria (`409 resident-archived`).
- Evento: `assessment_recorded`/`assessment_corrected` em `resident_history` com `changes = {"nursingAssessment": {"before": …, "after": {"assessedOn", "version"}}}`; nunca os valores clínicos no histórico.
