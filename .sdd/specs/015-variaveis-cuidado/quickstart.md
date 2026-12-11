# Quickstart — variáveis de cuidado

## Preparar

```powershell
docker compose -f docker-compose.dev.yml up -d db
$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'
.\.venv\Scripts\python.exe -m app.db.migrate          # deve aplicar a 0007
npm.cmd --prefix frontend run build
$env:APP_STAGE='preview'; $env:ACCESS_COOKIE_SECURE='false'; $env:ACCESS_ALLOWED_ORIGINS='http://127.0.0.1:8000'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --loop app.loop:selector_loop_factory
```

Só residentes e contas fictícios.

## Cenário

1. **Gestor**, Cuidados → variáveis: 31 variáveis, com o aviso de que as faixas são exemplos.
2. Abrir "Sinais vitais" e "Controle diário": os campos de medida vêm da variável, sem edição de unidade e faixa. A versão dos modelos não mudou.
3. Criar "Peso" (decimal, kg) a partir do editor e usar num cuidado novo. Adicionar "Peso" de novo: recusado.
4. Associar "Sinais vitais" a um residente e concluir na Rotina com temperatura 38,2.
5. Mudar a máxima da Temperatura para 38,5. Concluir outro atendimento com 38,2: sem alerta. O primeiro continua com alerta.
6. Corrigir o primeiro para 36,8.
7. Remover a FC de "Sinais vitais", atualizar a versão da associação e concluir de novo.
8. Num cuidado com campo livre já preenchido, ligá-lo a uma variável, com a confirmação de unidade.
9. Configurações › Logs: os eventos das variáveis e do vínculo.
10. **Enfermeiro**: escolhe variáveis e usa campo livre, mas não cria. **Cuidador**: não vê o catálogo.

## Conferir no banco

```sql
SELECT measured_at, value_number, unit, range_max, alert
  FROM care_observation_series WHERE variable_code = 'temperatura' ORDER BY measured_at;

SELECT count(DISTINCT resident_id) FROM care_observation_series
 WHERE variable_code = 'pressao_sistolica' AND alert = 'high' AND measured_at >= now() - interval '7 days';
```

Esperado: 36,8 no lugar do 38,2 do passo 4, no mesmo instante; o 38,2 do passo 5 sem alerta e com `range_max` 38,5. A consulta em colunas está em `logic/observations.md` §5: a FC vem vazia depois do passo 7.

## Transversais

- 390, 768 e 1440 px, teclado, leitor de tela e texto a 200%.
- `CARE_ENABLED=false`: nada da feature aparece nem responde.
- Nenhuma resposta da API traz observações.
- Celular real: recomendado, não é gate.
