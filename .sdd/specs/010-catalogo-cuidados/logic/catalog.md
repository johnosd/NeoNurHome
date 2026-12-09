# Lógica — catálogo de cuidados (servidor)

O fake travado `backend/tests/contracts/care_fakes_010.py` é a especificação executável do store. Este arquivo explica o porquê e as regras do serviço e de `definitions.py`.

## 1. Partida e habilitação (`runtime.py`)

- `CareSettings.enabled` injetado vale primeiro. Sem ele, vale `CARE_ENABLED` (`true`/`false`; outro valor recusa a partida com `CareConfigError("CARE_ENABLED deve ser true ou false")`). Sem a variável, o módulo fica ligado na prévia e desligado na produção.
- O store é o injetado ou o `PostgresCareStore(access.pool)`. Sem nenhum dos dois, `CareRuntime(None)` e todas as rotas respondem 503.
- O relógio é o de `access.settings.clock`, como nos residentes.
- A partida **não** fala com o banco: nada de semente aqui. O esquema desatualizado já é recusado pelo `AccessRuntime` (latest = `0003_care`).
- `main.py` passa `care.enabled` a `build_logs_runtime` (`care_enabled`). `/api/access/me` lê `request.app.state.care` e devolve `modules.care = runtime.service is not None`.

## 2. Modelos prontos uma única vez (FR-033)

- O conteúdo exato vem de FR-034. `seed.seed_definitions()` monta os dados crus com chaves legíveis e passa cada um por `parse_definition`, a mesma régua da API. As chaves são `temperature`, `heartRate`, `respiratoryRate`, `saturation`, `systolic`, `diastolic` e assim por diante, em camelCase e únicas no modelo.
- `CareService._ready()` roda antes de toda operação, inclusive leitura. Ele chama `store.seed([...])` uma vez por processo, guardando um flag em memória depois de a chamada voltar, com `True` ou `False`. Todos os modelos prontos usam `NewTemplate(..., built_in=True, at=clock(), actor_name="Sistema")`.
- No PostgreSQL, uma transação faz `INSERT INTO care_catalog_seed ... ON CONFLICT DO NOTHING RETURNING`. Só se a linha entrou é que grava os 10 modelos, as versões 1 e os eventos `template_created` com `actor_id NULL`. Duas instâncias ao mesmo tempo gravam uma vez só. Excluir ou editar um modelo pronto não o recria, porque o marcador já existe.

## 3. `definitions.py`: validação e normalização

A ordem importa (o contrato 3 depende dela):

1. `name`: texto, espaços internos reduzidos a um e bordas removidas. Vazio dá `name/required`; acima de 100 caracteres dá `name/too-long`.
2. `description`: texto ou nulo, só com as bordas removidas. Vazio vira `None`; acima de 500 dá `description/too-long`.
3. `fields`: lista. Vazia ou ausente dá `fields/no-fields`; acima de 40 dá `fields/too-many-fields`. Nenhum campo é olhado antes disso.
4. Cada campo `i`, nesta ordem:
   - `key` deve casar com `^[A-Za-z][A-Za-z0-9_-]{0,47}$`, senão `fields.i.key/invalid-key`;
   - `label` é obrigatório, com até 100 caracteres;
   - `type` precisa ser um dos 8 tipos, senão `fields.i.type/invalid-type`;
   - `unit` tem até 30 caracteres e `group` até 80; os dois são opcionais e vazio vira `None`;
   - `required` é booleano.
5. Números (`integer`/`decimal`): `min` e `max` são opcionais e aceitam número ou texto com vírgula. O valor é convertido por `Decimal(str(v).replace(',', '.'))` e precisa ser finito, com módulo até 99999999,99, senão `invalid`. Tipo inteiro com casas decimais dá `not-integer`; mais de 2 casas dá `decimal-places`. Por fim, `min > max` dá **`fields.i.min/min-max`**.
6. Escolhas (`single`/`multiple`):
   - cada alternativa passa pela mesma limpeza de texto. Vazia dá `option-empty` e acima de 80 caracteres dá `too-long`;
   - alternativas repetidas, comparadas pelo `name_key` (sem acento nem maiúsculas), dão `option-duplicate`;
   - fora de 2 a 30 alternativas dá `options-count`;
   - o `field` desses erros é sempre `fields.i.options`.
7. Chave repetida na lista dá `fields.i.key/duplicate-key`, apontando para a segunda ocorrência.
8. Descarte (FR-015): fora de número, `min`/`max` = `None`; fora de escolha, `options` = `()`. Nos tipos `yesno` e `time` não há configuração extra.

`name_key(s)`: aplica NFKD, remove as marcas combinantes, faz `casefold()` e reduz os espaços. Por exemplo, `" sinais VÍTAIS "` vira `"sinais vitais"`.

Tabela de motivos (`reason`), que a tela traduz: `required`, `too-long`, `invalid`, `invalid-key`, `duplicate-key`, `invalid-type`, `not-integer`, `decimal-places`, `min-max`, `option-empty`, `option-duplicate`, `options-count`, `no-fields`, `too-many-fields`.

## 4. Versões (FR-026 a FR-028, FR-031)

- `same_content(a, b)` compara `(name, description, fields)` com `Decimal` por valor (35 == 35.0). Quando é igual, o serviço devolve `changed: false` sem chamar o store.
- Ordem no `PUT`, que é traiçoeira:
  1. confere permissão;
  2. confere o formato do `requestId`;
  3. **`find_request(requestId)`**: se o pedido já foi aplicado, devolve o estado atual com `200` (reenvio depois de sucesso não vira conflito);
  4. busca o modelo (`404`);
  5. valida a definição (`400`);
  6. compara a versão: se divergir, `409 template-changed` com a `version` atual;
  7. se não mudou nada, devolve `changed:false`;
  8. chama `save_version` (que ainda trata `VersionConflict`, `NameTaken` e `RequestReplayed` em corrida).
- `summarize(before, after)` compara os campos por `key`:
  - `added` são os rótulos novos e `removed` os que saíram;
  - `changed` são os rótulos (da versão nova) dos campos comuns com qualquer atributo diferente, **sem contar a posição**;
  - `reordered` indica se a ordem relativa dos campos comuns mudou;
  - `renamed` e `description` indicam mudança no nome e na descrição;
  - a versão 1 tem o resumo `{"created": true}`.
- No PostgreSQL, `save_version` roda numa transação: `SELECT ... FOR UPDATE` do modelo, confere a versão, `UPDATE` do modelo, `INSERT` da versão e do evento. A violação do índice de nome vira `NameTaken`, e a do `request_id` vira `RequestReplayed`, que exige **ler o evento antes**, como na 006.

## 5. Situação e exclusão (FR-029, FR-030)

- Ativar e desativar não mudam a versão. Se o modelo já está na situação pedida, nada é gravado (nem evento) e a resposta é `200`. Em reenvio, a resposta é o estado atual.
- A exclusão é lógica (`deleted_at = at`). O modelo some da lista e de `get_template`, e `/versions` responde `404`. O nome fica livre, porque o índice é parcial. Versões e eventos ficam preservados.
- `used` só vem do store e é sempre falso no PostgreSQL nesta feature (R-010). Com `used`, o store levanta `TemplateInUse`, e o serviço responde `409 template-in-use`.
- Ordem no `delete`: permissão, `requestId`, `find_request` (reenvio dá `200 {deleted:true}` mesmo com o modelo já excluído), busca (`404`) e então o store.

## 6. Permissões (FR-004)

`EDITORS = {gestor, enfermeiro}`. O cuidador lê tudo (lista, modelo, versões). Em qualquer escrita, o serviço responde `forbidden` **antes** de olhar o corpo. A view leva `canDelete = can_edit and not used`, e a lista leva `permissions.canEdit`. Nada do que é escondido na tela é permissão: o servidor decide.

## 7. Logs (FR-032)

`LogsService` recebe `care_enabled`. Desligado, a consulta vai com `include_care=False`. `_view` acrescenta `"template": dict(entry.care) if entry.source == "care" else None`. O cursor já aceita o rank 2, porque `SOURCE_RANK` inclui `care`. O formato do `id` (`c-<n>`) vem da primeira letra da origem. A tela de Logs ganha o filtro "Cuidados" e frases para os 5 tipos, em `logText.ts`.
