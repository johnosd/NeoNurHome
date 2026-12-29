# Lógica: registro profissional (US2)

## 1. Validação (`access/registrations.py:parse_registration`)

| Campo | Normalização | Regra | Erro (`field`) |
| --- | --- | --- | --- |
| `council` | maiúsculas, aparado | em `COUNCILS` | `council` |
| `other` | maiúsculas, aparado | só e obrigatório com `OUTRO`; `^[A-Z0-9]{2,12}$` | `other` |
| `number` | maiúsculas, aparado | `^[A-Z0-9-]{1,20}$` (sem espaço) | `number` |
| `uf` | maiúsculas, aparado | em `app.residents.catalog.UFS` | `uf` |

Ordem: council → other → number → uf. `null` = remover. Corpo que não é objeto nem `null`: `field: "registration"`.

Rótulo (`Registration.label`): `"<conselho> <número> <UF>"`, com a sigla de `other` no lugar de `OUTRO` ("COREN 123456 MG", "CRFA 9876 SP").

## 2. Escrita

`AccessService.set_registration(actor, account_id, raw)`: `_manager(actor)` (a dependência `ManagerPrincipal` já recusa antes do corpo) → conta existe (`404`) → `parse_registration` → `store.set(...)` com `AuditEvent("registration_changed", now, actor_id, target_id, detail={"from": rótulo_antigo, "to": rótulo_novo})`. Igual ao vigente: nada grava. Qualquer conta (inclusive a própria e inativas) pode ter registro.

`POST /accounts` com `registration`: valida ANTES de criar a conta; grava o registro logo depois, com o evento (duas escritas: conta e registro; se a segunda falhar, a conta fica sem registro e o gestor completa; R-011).

`public_detail` (routes.py) precisa deixar passar `from`/`to` deste tipo (são rótulos, não segredo).

## 3. Leitura e cópia do momento (FR-009, D-004)

- Contas: `registration_json(current[id])`.
- Avaliação de enfermagem: o serviço copia `label()` do registro vigente do autor para `actor_registration` da versão (fica gravado, como o nome).
- Cuidado, dose e material: nenhuma coluna nova. O relatório (019) resolve com `RegistrationStore.at(actor_id, instante_do_registro)`; o PostgreSQL faz isso numa consulta por lista (`DISTINCT ON (account_id)` com `at <= instante`, ou `LATERAL`).
- O registro **não** entra em `by` das respostas da 012/017/018 (o contrato 012 compara `by == {"name": …}`).
