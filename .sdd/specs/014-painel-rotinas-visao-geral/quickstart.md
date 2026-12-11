# Quickstart: verificação do painel de rotinas (014)

## Pré-requisitos

- PostgreSQL de desenvolvimento (`docker compose -f docker-compose.dev.yml up -d db`), migrações até `0006` aplicadas e um gestor criado (ver `CLAUDE.md`, "Team access").
- `CARE_ENABLED=true` e `RESIDENTS_ENABLED=true` (o preview já liga os dois); `ACCESS_COOKIE_SECURE=false`, `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:8000`.
- Em Windows, `--loop app.loop:selector_loop_factory` ao subir o uvicorn com `DATABASE_URL`.
- Seed fictício: `scripts/dev/seed-access-e2e.py` (contas e catálogo) e, na Rotina, ao menos um residente com um cuidado agendado nas próximas horas.

## Checagens automáticas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_014_painel_rotinas_visao_geral.py --basetemp=.test-tmp/q1 -q
node scripts/check-contract-tests.cjs --slug 014-painel-rotinas-visao-geral
node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/q2
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

## Cenário ponta a ponta (preview local, três larguras: 390, 768, 1440)

1. Entre como gestor com Cuidados ligado e abra `/app`.
2. O painel "Rotinas · Hoje · HH:MM" aparece; **não** há "Localizar residente"; "Cadastrar residente" e "Residentes ativos" continuam.
3. Compare os quatro números com a Rotina de hoje (`/app/rotina`): Feitas = Concluídos, Abertas = Pendentes + Em atendimento, Em atraso = Atrasados, Não realizadas = Não realizados.
4. A soma das colunas do gráfico é igual à soma dos quatro números; a linha "agora" está na hora atual.
5. Toque em "Em atraso": só o vermelho listrado fica em destaque; toque de novo e volta. Toque numa coluna: a linha de detalhe mostra os números daquela hora.
6. Só com teclado: Tab chega ao gráfico (uma parada), setas movem entre horas, Enter seleciona.
7. Escolha "Ontem": título "Ontem · encerrado", sem linha "agora". Em Hoje, com tarefas de ontem atrasadas, o aviso "N de ontem ainda em atraso" leva a Ontem.
8. "Abrir a Rotina" (com atraso) abre `/app/rotina?data=…&mostrar=late` com o filtro Atrasados ativo.
9. Espere o horário de uma tarefa pendente + 30 min com o painel aberto: ela passa de Abertas para Em atraso em até 70 s, sem recarregar.
10. Pare o servidor ou derrube a rede por um instante: números antigos continuam com o aviso de que não foi possível atualizar; o resto da tela segue normal.
11. Entre como cuidador: o mesmo painel, sem nenhum nome ou foto.
12. Desligue `CARE_ENABLED`: a Visão geral volta a ser a da 009 (com "Localizar residente", sem painel).
13. Texto a 200% e rotação do celular: sem rolagem horizontal; alvos de toque de 44 px ou mais.

## Pre-acceptance (constitution)

- Nenhum segredo nem dado real nos arquivos, prints ou logs.
- Nenhuma migração nova; produção sem mudança.
- Evidência de E2E restaurada onde sobrescrita (`git checkout -- .sdd/specs/004-acesso-equipe`, etc.).
