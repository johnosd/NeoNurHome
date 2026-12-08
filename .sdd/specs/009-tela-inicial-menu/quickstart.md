# Quickstart — 009-tela-inicial-menu

## Pré-requisitos

- `.venv` e `frontend/node_modules` como no `CLAUDE.md`; PostgreSQL local para o fluxo real
  (`docker compose -f docker-compose.dev.yml up -d db`, migrações aplicadas). **Nenhuma migração
  nova** nesta feature.
- Contas fictícias: um gestor, um enfermeiro e um cuidador (`app.access.bootstrap` ou o seed do
  E2E de acesso).

## Checagens automatizadas

```powershell
Set-Location J:\NeoNurHome
npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_009_tela_inicial_menu.py --basetemp=.test-tmp/<nome-novo>
node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu
# travas de outras features que esta mexe por perto
node scripts/check-contract-tests.cjs --slug 004-acesso-equipe
node scripts/check-contract-tests.cjs --slug 006-residentes-cadastro-qr
node scripts/check-contract-tests.cjs --slug 008-residentes-celular
```

Gate completo: `typecheck`, `lint`, `test`, `build` do frontend; pytest inteiro (com
`TEST_DATABASE_URL` para o `PostgresLogsStore`); `ruff check`/`ruff format --check`;
`cd frontend; npm.cmd run test:e2e:access`.

## Cenário ponta a ponta (manual, prévia local)

1. Subir o app com banco (`--loop app.loop:selector_loop_factory` no Windows) e entrar como
   **gestor** em 1440 px: ver a barra lateral da captura, "Visão geral", "Cadastrar residente",
   "Localizar residente" e o total de ativos igual à aba Ativos da lista.
2. Configurações → Contas, Perfis de acesso e Logs; abas no topo das três telas.
3. Cadastrar um residente e alterar a acomodação; abrir Logs: a entrada e as duas alterações no
   topo; filtrar por Residentes e pelo residente; abrir o residente pelo link.
4. Abrir `/app/acessos`: cai em Logs com "Acessos".
5. 1024 px: trilho de ícones; 390 px: topo com marca e iniciais, barra Painel · Residentes · Mais;
   "Mais" com módulos acinzentados, Configurações, Alterar senha, página institucional e Sair;
   abrir "Cadastrar residente": a barra some; lista de residentes: o ＋ acima da barra.
6. Entrar como **cuidador**: sem Configurações, sem "Cadastrar residente"; `/app/logs` e
   `GET /api/logs` recusados.
7. `RESIDENTS_ENABLED=false`: menu sem Residentes, Visão geral só com título e aviso, Logs só com
   acessos.
8. Senha temporária: só a troca e "Sair", sem menu nem barra.

## Itens transversais (constitution)

- Teclado: Tab percorre menu, chip e folha "Mais"; desabilitados fora da ordem; Esc fecha menus.
- Zoom 200 % em 390 e 1440 px sem rolagem lateral; alvos de toque ≥ 44 px no celular.
- CSP: o símbolo da marca por `mask-image` é do próprio domínio (`img-src 'self'`); conferir no
  console que nada é bloqueado.
- Sem dado de residente em `/app` nos três perfis (SC-005).
- Celular real (recomendação, não gate): barra inferior com a área segura do iPhone/Android e o ＋.
