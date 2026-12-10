# Quickstart: Rotina (012)

## Pré-requisitos

- Todos os comandos rodam a partir de `J:\NeoNurHome`, com o drive em **maiúscula**: o Vitest falha a partir de `j:\`.
- Banco local:
  ```powershell
  docker compose -f docker-compose.dev.yml up -d db
  ```
- Migrações aplicadas (inclui a `0005`):
  ```powershell
  $env:PYTHONPATH='backend'
  $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'
  python -m app.db.migrate
  ```
  Repita com `neonur_test` e `neonur_e2e`.
- Contas fictícias de gestor, enfermeiro e dois cuidadores. O seed do E2E já cria essas contas.

## Checagens automatizadas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_012_rotina_cuidados.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 012-rotina-cuidados
foreach ($s in '009-tela-inicial-menu','010-catalogo-cuidados','011-associacao-cuidados') { node scripts/check-contract-tests.cjs --slug $s }
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/dev; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/dev
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; $env:E2E_ACCESS_PORT='8791'; npx.cmd playwright test -c playwright.access.config.ts
```

Os testes de conformidade com PostgreSQL só valem com `TEST_DATABASE_URL`. Pulados, eles **não** contam como aprovados.

## Cenário ponta a ponta (local, dados fictícios)

1. **Associar:** entre como enfermeira e associe "Sinais vitais" a um residente, com horários daqui a 1 h e daqui a 2 h.
2. **Entrada do cuidador:** saia e entre como cuidador, sem `retorno`. A primeira tela deve ser a **Rotina**, com as duas linhas.
3. **Concluir com alerta:** inicie a primeira linha. Ela fica Em atendimento em seu nome. Preencha a temperatura 38,2 e conclua. O alerta deve aparecer ao lado do campo, e a linha deve ficar Concluído com alerta.
4. **Reserva:** abra a segunda linha em outra janela, como o segundo cuidador, e confirme "Em atendimento por …". Feche o popup clicando fora: a reserva deve ser liberada e o rascunho mantido. Reabra e confira que o rascunho continua lá.
5. **Não realizado:** marque a segunda linha como Não realizado com o motivo "Outro". O sistema deve pedir a observação.
6. **Correção:** como enfermeira, corrija a temperatura para 36,2. O alerta deve sumir, e o histórico deve mostrar 38,2 → 36,2.
7. **Outras datas:** no seletor, amanhã deve mostrar a previsão sem Iniciar, e ontem deve mostrar o que foi feito.
8. **Mudança na associação:** pause a associação no perfil do residente. As pendentes futuras devem ficar Canceladas e a concluída deve continuar igual.
9. **Registros e Logs:** confira os registros na aba Cuidados do residente. Como gestor, confira os eventos `task_*` em Configurações › Logs, com o filtro do residente.

## Itens da constitution antes do aceite

- **Permissão no servidor:** cuidador sem Liberar alheia, sem Corrigir alheia e sem desfazer o Não realizado de outro, conforme os contratos.
- **Integridade:** eventos e correções só de anexar, `requestId` sem duplicar e versão otimista na correção.
- **Acessibilidade:**
  - a 320 px com texto a 200%;
  - só por teclado, com foco preso no popup e devolvido à linha;
  - alerta escrito em texto, não só por cor.
- **Banco:**
  - a `0005` aplicada na prévia **antes** do push para `main`, com autorização (R-001);
  - a produção segue sem `0002` a `0005`.
- **Celular real (recomendado, não é gate):**
  - SC-001: até 60 s para registrar "Sinais vitais";
  - teclado numérico nos campos;
  - área segura da barra inferior com o novo item.
