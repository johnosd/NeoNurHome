# Handoff: 021-preparacao-dados-reais

## Contexto

- Repositório `J:\NeoNurHome`, branch `feature/019-relatorio`. Nada da 021 foi commitado. Stack: FastAPI + psycopg 3, React/Vite, scripts PowerShell e Bash.
- Próximo comando: `/sdd-execute 021-preparacao-dados-reais`. Backlog: **Planejada** (0/47).
- Nada foi criado na nuvem no plano. Tudo que muda nuvem ou GitHub tem **[AUT]** nas tasks e pede autorização **naquele momento**, mesmo que já esteja descrito (FR-024).

## O que a feature entrega

- **US1 (P1):** cópia diária dos arquivos por 30 dias, ensaio de restauração junto com o banco e e-mail se falhar ou não rodar.
- **US2 (P1):** senha de 8 ou mais, recusa de senhas óbvias. Senha antiga fora da regra precisa ser trocada ao entrar.
- **US3 (P1):** teste do banco **atual**. O usuário escolheu **não** ampliar; se reprovar, parar e perguntar.
- **US4 (P1):** produção com os cinco módulos ligados. Espera a aprovação do PDF pelo cliente.
- **US5 e US6 (P2):** o gestor da casa cria as contas pela tela que já existe; piloto com 2 ou 3 residentes.
- **US7 (P3):** aviso de sistema fora do ar e lembrete do ensaio a cada 3 meses.

## Leitura obrigatória, em ordem

1. `spec.md`: requisitos e decisões de 2026-12-30.
2. `plan.md`: D-001 a D-013, riscos R-001 a R-010, testes.
3. `tasks.md`: 11 fases, T001 a T047.
4. `logic/backup.md`: cofre, limpeza, restauração e vigia.
5. `logic/passwords.md`: regra, interruptor, troca forçada e textos.
6. `contracts/interfaces.md`: linha de comando, `release.sh`, `provision.ps1`.
7. `data-model.md` e `research.md`: recursos na nuvem e o que está "a confirmar".
8. `quickstart.md` e `.planning/memory/constitution.md`.

## Testes de contrato

- `backend/tests/contracts/test_021_preparacao_dados_reais.py` (5 casos: us1 ×2 na Phase 2, us2 ×2 na Phase 3, us4 na Phase 5) e `real_data_fakes_021.py`. **Não editar.**
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_021_preparacao_dados_reais.py --basetemp=.test-tmp/<novo>`.
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 021-preparacao-dados-reais`.
- Trava que esta feature pode quebrar: **004** (usa senha de 7 caracteres com `AccessSettings` direto).
- US3 sem contrato: o resultado depende da nuvem.

## Stubs criados

- `backend/app/access/password_rules.py`: tipos e Protocol prontos; `weakness` com `NotImplementedError`.
- `backend/app/backup/archive.py`: tipos, exceções e `ObjectBox` prontos; `run_backup`, `load_points` e `restore` com `NotImplementedError`.
- `AccessSettings.strong_passwords`, padrão `False`. Ninguém o lê ainda.

## Armadilhas já mapeadas

- **Padrão de `AccessSettings` não muda** (6, sem checagem): só `from_env` liga a regra, senão a 004 quebra.
- **Nunca `set_password` com o hash antigo** para forçar a troca: desfaz uma troca simultânea.
- **`access_audit.type` tem CHECK no banco:** tipo novo exigiria migração. Usar o `detail`.
- **Cópia errada não pode ser apagada por 30 dias** (retenção): por isso o nome leva a execução.
- **Limpeza por dia de calendário**, e só depois de cópia completa.
- **Restaurar por um ponto só perde arquivos** apagados entre o backup do banco e a cópia.
- **`med_prescription_files` não tem `object_key`:** a chave é `residents/<resident_id>/<id>`.
- **`python -m app.backup` na imagem precisa de `PYTHONPATH=/app/backend`.**
- **Credencial local:** a biblioteca do Google não usa o login do `gcloud`. Passar `BACKUP_ACCESS_TOKEN`, para não usar por engano a credencial de outra conta.
- **Imagem do job:** sem a tag `prod-backup`, a limpeza de imagens a apaga.
- **Orçamento:** é achado pelo nome fixo `NeoNurHome landing 15-75-150`.
- **Ensaio:** o script atual cria um backup na hora e só conta 3 tabelas da prévia. O novo usa o último automático, então a origem pode ter mais linhas que a cópia.
- **`release.sh`:** a lista de origens tem vírgulas; o separador `^@^` precisa continuar. `find_bash` em `test_release_script.py` é usado pelo contrato: não renomear.
- **Conta do `gcloud`:** só a do cliente. Os scripts já recusam outra.
- **Nunca** nome, e-mail, senha ou chave de arquivo em log, evidência ou repositório.

## Pendências do Analyze

- **A1 (HIGH):** as emendas das ADRs 001, 010 e 011 e da constitution ainda não existem. Fazer a T001 primeiro, com aprovação do usuário.
- **A2 (HIGH):** o custo atual já passa do teto vigente e a casa ainda não concordou com R$ 220. As Phases 1 a 6 não gastam nada; a Phase 7 cria recursos pagos. Pedir a concordância já.
- **A3 (MEDIUM):** preço dos alertas e alerta de ausência não confirmados em fonte única. Resolver na T014 e na T031.
- **A4 (MEDIUM):** o SC-004 mede 95% das ações somadas, o que pode esconder uma ação rara e lenta. O relatório mostra também por ação; levar ao usuário se alguma passar de 2 s.
- **A5 (LOW):** o aviso de falta de backup do banco pode sair até cerca de 29 h depois do último (R-007).
- **A6 (LOW):** o perfil cuidador só é visto na produção com a primeira conta real (T041).

## Gate de pronto

- 5/5 contratos verdes; travas 001 a 021 íntegras; suíte completa do `CLAUDE.md`, com partes independentes em paralelo.
- `quickstart.md` com resultados em `evidence.md`.
- São **gate**, e não recomendação: ensaio de restauração, capacidade aprovada, 7 dias de cópia e a liberação registrada pelo usuário.
- Docs no fim: `CLAUDE.md`, `README.md`, `infra/README.md`, backlog.
