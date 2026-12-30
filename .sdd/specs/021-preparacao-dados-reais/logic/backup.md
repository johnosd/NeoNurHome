# Lógica: cópia, conferência e restauração dos arquivos

Módulo `backend/app/backup/`. `archive.py` tem as regras sobre o Protocol `ObjectBox`; `gcs.py` é o único que conhece o fornecedor; `watch.py` tem a regra do vigia (pura); `__main__.py` é a linha de comando.

## 1. Organização do cofre

| Prefixo | Conteúdo |
| --- | --- |
| `objects/<chave original>/<execução>` | O arquivo. `<execução>` = `AAAAMMDDTHHMMSS` em UTC |
| `points/<execução>.json` | O inventário da execução (data-model.md) |
| `drills/<AAAA-MM-DDTHHMMSS>.json` | Resultado de um teste de restauração |

**Por que o sufixo da execução:** com a retenção de 30 dias, uma cópia que chegou errada não pode ser apagada nem sobrescrita. A próxima execução grava outra, com outro nome. Sem o sufixo, um único arquivo ruim deixaria todos os pontos incompletos por 30 dias.

## 2. `run_backup(source, vault, now)`

```text
arquivos = source.listing()
cofre    = índice de objects/ por (chave, tamanho, crc32c)
para cada arquivo fora do índice:
    copia para objects/<chave>/<execução>
    ObjectMissing -> foi apagado durante a cópia: sai deste ponto, sem erro
relê o cofre (nunca confiar no retorno da cópia)
entradas = arquivos cujo (chave, tamanho, crc32c) está no índice relido
completo = todas as entradas presentes
grava points/<execução>.json com `complete`
se completo: limpeza
```

- Zero arquivos na origem é **completo com total 0**.
- `now` vem de quem chama. Nunca `datetime.now()` dentro da regra.

## 3. Limpeza (o ponto que mais se erra)

1. Só roda depois de uma execução **completa**.
2. Corte por **dia de calendário**: some o ponto cujo dia é anterior a `hoje - 30`. Comparar instantes perderia o ponto do 30º dia quando a execução atrasa alguns minutos.
3. Um objeto some se **nenhum ponto completo restante** o cita **e** ele tem 30 dias ou mais. A idade evita a recusa da política de retenção e protege cópias de execuções incompletas.
4. Uma recusa ao apagar não derruba a execução: vira aviso com a contagem.

## 4. `restore(vault, target, cited, at)`

- Destino com qualquer objeto: `TargetNotEmpty`, antes de copiar.
- **Procurar cada chave citada em todos os pontos completos**, a partir do primeiro ponto em `at` ou depois, e em seguida os demais por proximidade. Usar só um ponto falha: o backup do banco sai por volta de 00:00 e a cópia dos arquivos às 03:00. Um arquivo apagado entre os dois está no banco e só existe em pontos anteriores.
- `missing`: citado e sem cópia. Os demais são restaurados mesmo assim.
- `extra`: no primeiro ponto em `at` ou depois, e não citado. Só informa.
- O cofre nunca muda.

**Chaves citadas pelo banco:**

```sql
SELECT object_key FROM resident_files
UNION
SELECT 'residents/' || resident_id || '/' || id FROM med_prescription_files;
```

Depois da cópia, o teste confere no destino o `crc32c` do inventário e se os primeiros bytes correspondem ao `content_type` gravado (SC-001: "existem e abrem"). A detecção de tipo já existe no módulo de residentes: reusar.

## 5. Vigia (`watch.py`)

`problems(now, files_at, database_at, drill_at) -> list[str]`, pura:

| Código | Condição |
| --- | --- |
| `files-backup-late` | sem ponto completo, ou o último tem mais de 25 h |
| `database-backup-late` | sem backup **automático** `SUCCESSFUL`, ou o último terminou há mais de 25 h |
| `restore-drill-due` | sem teste, ou o último tem 90 dias ou mais; só às segundas-feiras, no `check` da manhã |

25 h, e não 26: sem a cópia das 03:00, a conferência das 05:00 encontra o último ponto com quase 26 h e já avisa. Para o banco, que termina por volta de 00:30, o aviso sai na mesma conferência, até cerca de 29 h depois do último backup (R-007 do plano). Horários (São Paulo): banco por volta de 00:00, cópia às 03:00, vigia às 05:00 e 17:00. O backup do banco já chegou a começar às 02:37: a folga até as 05:00 é proposital.

O vigia sempre grava `backup-check` ao terminar, com ou sem problema. É a ausência **dessa** linha que dispara o segundo alerta.

## 6. Logs

Uma linha JSON por evento: `event`, `severity` e **contagens**. Nunca chave de objeto, id de residente, nome de arquivo ou URL. `severity=ERROR` só no que deve virar e-mail: `backup-incomplete`, `backup-failed` e os códigos do vigia.
