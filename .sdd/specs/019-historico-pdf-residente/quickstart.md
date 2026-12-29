# Verificação manual (019)

Pré-requisitos: `docker compose -f docker-compose.dev.yml up -d db`, `python -m app.db.migrate`,
build do frontend e uvicorn com `--loop app.loop:selector_loop_factory` (CLAUDE.md). Só dados
fictícios.

1. Como enfermeiro, registrar cuidados (um fora da faixa, um corrigido, um não realizado), uma
   dose não administrada, uma "se necessário" e um material.
2. Perfil → aba Relatório: "Últimos 7 dias"; conferir blocos, destaques e correções.
3. "Baixar PDF": abrir no computador e num celular; imprimir em preto e branco; conferir acentos,
   `▲ ▼ …`, "Página x de y" e que nenhum texto é cortado.
4. Menu → Relatórios: buscar por nome e por prontuário, inclusive um arquivado.
5. Como gestor, Logs: um evento por PDF, com período e blocos.
6. Como cuidador: sem aba, item "Relatórios" indisponível, `/app/relatorios` recusado.
7. `REPORTS_ENABLED=false`: menu volta a "Histórico" desabilitado.
8. Configuração: sem `report.logo` o PDF sai só com o nome.
9. Celular real (SC-001): da aba ao PDF em até 3 toques.
