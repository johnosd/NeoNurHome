# Lógica — semântica do `ResidentsStore` e dos arquivos (006)

O fake travado `backend/tests/contracts/residents_fakes_006.py` é a especificação executável; o `PostgresResidentsStore` (`backend/app/residents/postgres.py`) tem de passar nos mesmos casos (`backend/tests/test_residents_store_conformance.py`, mesmo padrão da 004: `memory` e `postgres`, este só com `TEST_DATABASE_URL`, ignorado com motivo sem ela).

## Regras gerais (iguais às da 004)

- Uma transação por operação; mudança e evento do histórico juntos. Erro ao gravar o evento desfaz a mudança.
- Tempo sempre da aplicação (`now` / `event.at`), nunca `now()` do SQL.
- Mesmo pool do acesso (`AccessRuntime`), `dict_row`, `timezone=UTC`. A URL do banco nunca em log.
- `request_id` duplicado (violação de `resident_history.request_id`) → `RequestReplayed(record)` com o evento existente, e nada muda (o `INSERT` do evento vem **primeiro** na transação para falhar antes de qualquer efeito, ou a transação é desfeita).

## Operações

- `create_resident`: `INSERT residents (..., version=1)`; `UniqueViolation` em `residents_cpf_unique` → buscar o dono do CPF e levantar `CpfTaken(existente)`. O evento recebe o `resident_id` novo.
- `update_resident`: `SELECT … FOR UPDATE` do residente; inexistente → `ResidentNotFound`; versão diferente → `VersionConflict(atual)`; `UPDATE … SET version = version + 1`; CPF repetido → `CpfTaken`. Duas edições com a mesma versão: a segunda espera a trava e encontra a versão nova → conflito (FR-036).
- `add_file`: `SELECT … FOR UPDATE` do residente (serializa a contagem); `replace=True` apaga os metadados da categoria e os devolve; senão conta e levanta `FileLimit` no limite.
- `remove_file`: apaga o metadado e grava o evento; o serviço apaga o objeto **depois** do commit.
- `get_hidden`: `SELECT role, item FROM resident_visibility`; `set_visibility`: `INSERT … ON CONFLICT DO NOTHING` (ocultar) ou `DELETE` (mostrar), mais o evento.
- `list_history(None, …)`: só `visibility_changed`.

## Ordem banco × armazenamento (consistência sem transação distribuída)

Envio (serviço):

1. Autorizar, validar categoria, nome, tamanho (lendo até `limite + 1`) e tipo pelos bytes.
2. `find_request(requestId)` → se existe, devolver o arquivo registrado (200).
3. `file_id = uuid4()`, `key = object_key(resident_id, file_id)`; `files.put(key, …)` (nunca sobrescreve).
4. `store.add_file(...)`. Se falhar (limite, residente sumiu, replay em corrida, banco fora): `files.delete(key)` e responder o erro correspondente.
5. Com `replace` (foto), apagar do armazenamento os objetos devolvidos.

Remoção: `store.remove_file` (commit) e então `files.delete(key)`. Falha ao apagar o objeto depois do commit deixa um **órfão** (objeto sem metadado, nunca servido): registrar em log (sem chave completa nem dados) e seguir. Órfãos são aceitos nesta fase; limpeza fica para a feature de backup de arquivos (R-004).

Leitura: autorizar → metadado → `files.get(key)`; `StoredFileMissing` → `404 not-found` e log de aviso.

## Tipos aceitos (pelos bytes)

| Categoria | Aceita | Limite |
| --- | --- | --- |
| `photo`, `admissionPhotos` | JPEG, PNG, WebP | 8 MB |
| `documents`, `admissionContracts` | JPEG, PNG, WebP (8 MB) e PDF (10 MB) | por tipo |

Assinaturas: JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`; WebP `52 49 46 46 ?? ?? ?? ?? 57 45 42 50`; PDF `25 50 44 46 2D`. Corpo vazio → `invalid-file-type`.
