# Interfaces: 021 Preparação para dados reais

## API de acesso (rotas da 004, sem rota nova)

`POST /api/access/password`, `POST /api/access/accounts` e `POST /api/access/accounts/{id}/password` ganham três recusas, todas `400 {"error": "<código>"}`: `password-username`, `password-sequence` e `password-common`. `password-too-short` passa a valer abaixo de 8. A senha nunca volta na resposta.

`POST /api/access/login` não muda de forma. `mustChangePassword` pode vir `true` para uma conta antiga.

## Linha de comando da cópia

```text
python -m app.backup run                       # cópia do dia
python -m app.backup check [--now <instante>]    # vigia; --now só para simular um aviso
python -m app.backup restore --at <instante ISO> --target <bucket> --keys-stdin
```

| Variável | Uso |
| --- | --- |
| `BACKUP_SOURCE`, `BACKUP_VAULT` | buckets de origem e cofre; iguais: recusa |
| `BACKUP_SQL_INSTANCE` | `projeto:região:instância`, só no `check` |

Saída `0` = concluído; `1` = incompleto, com problema ou com faltantes; `2` = configuração inválida. As mensagens citam o **nome** da variável, nunca o valor. `restore` recusa como destino a origem, o cofre e qualquer bucket com objetos.

## Publicação (`release.sh`, chamado pelo `release.yml`)

| Variável | Regra |
| --- | --- |
| `MODULES` | lista separada por vírgula de `residents`, `care`, `medication`, `supplies`, `reports` |
| `FILES_BUCKET` | obrigatória com `MODULES`; nome terminado em `-teste` é recusado na produção |

- Os cinco `*_ENABLED` saem sempre explícitos (`true` ou `false`), com `FILES_STORAGE=gcs`.
- Recusas antes de qualquer chamada: `invalid-modules`, `missing-files-bucket`, `test-bucket-in-production`, `modules-without-database`.
- Sem `MODULES`, o comportamento é o de hoje. No ensaio (`rehearsal`) as duas são descartadas, como as do banco.

## Provisionamento (`provision.ps1`, dry-run sem `-Execute`)

| Etapa | O que faz |
| --- | --- |
| `sql-retention` | 30 cópias do banco |
| `backup` | cofres, identidades, papéis, jobs, agendamentos e tag `prod-backup` |
| `monitoring -AlertEmail <e-mail>` | canal, métrica do vigia, dois alertas da cópia e verificação externa do sistema |
| `budget -BudgetAmount 220BRL` | passa a **atualizar** o orçamento que já existe |

O e-mail é informado na hora e nunca vai para o repositório.
