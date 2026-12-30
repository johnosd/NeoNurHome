# Data Model: 021 Preparação para dados reais

**Nenhuma migração nova.** A produção recebe as já existentes, `0002` a `0011`.

## Ponto de recuperação (`points/<execução>.json`, no cofre)

```json
{
  "version": 1,
  "at": "2027-01-10T06:00:03+00:00",
  "complete": true,
  "entries": [
    { "key": "residents/<rid>/<fid>", "stored": "objects/residents/<rid>/<fid>/20270110T060003", "size": 48211, "crc32c": "AAAAAA==" }
  ]
}
```

Só de criar. Validade: 30 dias de calendário (logic/backup.md §3).

## Teste de restauração (`drills/<AAAA-MM-DDTHHMMSS>.json`, no cofre do ambiente)

`version`, `at`, `environment`, `databaseBackupAt`, `filesPointAt`, `restored`, `missing`, `extra`, `unreadable` (o tipo não confere com o conteúdo), `migrations`, `residents`, `records`, `brokenTables` (tabelas de registro que voltaram incompletas), `minutes` e `ok`. A hora no nome é necessária: a retenção impede regravar, e um teste refeito no mesmo dia precisa contar. Só um teste com `ok: true` zera o prazo de 90 dias. A evidência também vai para `evidence.md`, sem ids. O ponto e o teste não citam pessoas; as chaves do ponto têm ids internos de residentes e ficam só no cofre.

A rotina de limpeza não mexe em `drills/`.

## Recursos na nuvem

| Recurso | Produção | Prévia |
| --- | --- | --- |
| Cofre | `app-casa-repouso-arquivos-copia` | `app-casa-repouso-arquivos-teste-copia` |
| Job de cópia | `neonurhome-backup` | `neonurhome-backup-preview` |
| Vigia | `neonurhome-backup-check` | não tem |
| Identidade | `run-backup` | `run-backup-preview` |

- Leitura no bucket de origem (`storage.objectViewer`) e `storage.objectUser` no próprio cofre. `run-backup` também tem `cloudsql.viewer`, para o vigia ler a lista de backups.
- Identidades separadas por ambiente (ADR-011 §3). Nenhuma acessa o banco nem seus segredos.
- `run-prod` e `run-preview` não recebem papel nos cofres (FR-004).
- As duas cópias nascem juntas (T030). A prévia tem a sua porque a produção começa sem arquivos: é nela que a cópia e o primeiro ensaio têm conteúdo, fictício, para conferir.

## Conta de acesso

Sem coluna nova. `must_change_password` passa a ser ligado também na entrada (logic/passwords.md §4).
