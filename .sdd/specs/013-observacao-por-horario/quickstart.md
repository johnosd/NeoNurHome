# Quickstart: observação por horário (013)

## Pré-requisitos

- PostgreSQL local (`docker compose -f docker-compose.dev.yml up -d db`) e `python -m app.db.migrate` nos bancos `neonur_test`, `neonur_dev` e `neonur_e2e` (migração `0006`).
- `npm.cmd --prefix frontend run build`.

## Checagens automatizadas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_013_observacao_por_horario.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 013-observacao-por-horario
```

## Cenário ponta a ponta (prévia ou local, dados fictícios)

1. Como enfermeira, associe "Sinais vitais" a um residente às 10:00 e 20:00, com a observação "Aferir sentado.".
2. Na Rotina, abra o atendimento das 20:00 → **Editar** → "Hoje aferir deitado." → **Salvar observação**. O quadro mostra "Observação deste horário", o seu nome e a hora, e "substitui a observação do cuidado".
3. Abra o das 10:00: continua "Observações do cuidado: Aferir sentado.".
4. Entre como cuidador: o quadro aparece, sem **Editar**.
5. Conclua o das 20:00 e volte a abrir: a observação aparece só para leitura.
6. Em Configurações › Logs (gestor), filtre pelo residente: o evento mostra o texto anterior e o novo.
7. A 320 px com texto a 200%, só por teclado: **Editar** leva o foco ao campo; **Cancelar** e **Salvar** devolvem o foco ao quadro.

## Antes de publicar

- `0006` aplicada no banco da prévia **com autorização**, antes do push para `main`. Na produção, `0002` a `0006` só antes de uma promoção autorizada.
