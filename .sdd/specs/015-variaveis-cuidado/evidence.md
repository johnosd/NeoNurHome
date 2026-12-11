# Evidências — 015-variaveis-cuidado

## Protótipo (T001)

- `.docs/prototipos/variaveis-cuidado/index.html`, capturas em `prints/` (2026-12-11).
- Aprovação do usuário: **2026-12-11** ("APROVO").

## Phase 1 (2026-12-11)

- Servidor com PostgreSQL local: 829 passaram, nenhum pulado; falham só os 5 contratos da 015, ainda sem implementação.
- Conformidade dos stores: 24/24, em três execuções seguidas.
- Limite: nada foi aplicado na prévia nem na produção.

## Phase 2 (2026-12-11)

- Contrato `us1` verde; servidor com 875 testes verdes em PostgreSQL local, nenhum pulado.
- Servidor real (uvicorn, banco `neonur_e2e`, contas fictícias): 31 variáveis, campos dos modelos prontos com a variável, cuidador 403.
- Lista de variáveis: de cerca de 270 ms para 4,5 ms com o JIT desligado nessa consulta. Medido na máquina local, não na nuvem.

## Phases 3 a 7 (2026-12-11, máquina local)

- Contratos da 015: 5/5. Servidor: 895 testes com PostgreSQL, nenhum pulado. Vitest: 664. E2E de acesso: 92/92 em 4,1 min.
- Cenário do quickstart no servidor real, com contas e residentes fictícios, conferido por SQL na visão `care_observation_series`:
  - temperatura corrigida de 38,2 para 36,8 no lugar original da série; faixa nova (38,5) sem alerta, sem versão nova do cuidado;
  - visão em colunas com a FC removida do formulário: 72, 72 e vazio;
  - "residentes com pressão alta na semana": 2, igual à contagem manual (Maria 150, João 141; Eva 120 fora);
  - campo livre "Peso do dia" ligado a "Peso": o registro anterior (61) e o novo (62) na mesma série.
- Capturas das telas reais em `screenshots/e2e/`, comparadas com o protótipo aprovado.

## Não comprovado

- Publicada na prévia em 2026-12-11 com a 014: commit `fd8f808`, CI `48849173366` verde (checks, dois jobs de navegador e deploy), revisão `neonurhome-preview-00029-5x6`. Conferidos só a versão, as páginas públicas e o 401 sem sessão; as telas com login na prévia ainda não foram percorridas. Produção: nada.
- Celular real e leitor de tela real: não conferidos (recomendação).
- As faixas do catálogo inicial são exemplos e ainda não foram validadas pela enfermagem.
