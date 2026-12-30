# Research: 021 Preparação para dados reais

Consultas de 2026-12-30. O que não foi confirmado em fonte oficial está marcado como **a confirmar**.

## R1. Como copiar os arquivos

**Decisão:** rotina própria `python -m app.backup`, na mesma imagem do sistema, executada por um Cloud Run Job e acionada pelo Cloud Scheduler. Ela copia só o que falta para um bucket separado e grava um **ponto** (inventário) por execução.

**Justificativa:**
- As chaves dos arquivos são UUIDs e nunca são sobrescritas (`if_generation_match=0` em `residents/files.py`). Copiar só o que falta e guardar um inventário por dia basta para recuperar qualquer dia.
- A conferência (FR-005) e a ligação com o banco (FR-007) precisam de código nosso de qualquer forma.
- A ADR-004 pede uma rotina com entrada própria, que outro agendador possa chamar.
- `Blob.rewrite` copia dentro do Google, sem baixar o arquivo; `crc32c` e `size` vêm na listagem ([cliente Python do Cloud Storage](https://github.com/googleapis/python-storage/blob/main/docs/storage/blob.rst)). Arquivo grande pode exigir repetir com `token`.

**Alternativas:** Storage Transfer Service (não gera inventário por dia nem confere com o banco); só versionamento no bucket original (um erro ou uma permissão a mais atinge original e cópia juntos); GitHub Actions (daria ao repositório acesso a dado de saúde).

## R2. Proteger a cópia

**Decisão:** bucket com **política de retenção de 30 dias, não travada**, e recuperação de itens apagados (soft delete) desligada nele. Identidade própria `run-backup`; a do sistema (`run-prod`) não recebe papel nenhum nesse bucket.

**Justificativa:** com a política, apagar ou sobrescrever um objeto com menos de 30 dias é recusado, até para a rotina ([usar políticas de retenção](https://docs.cloud.google.com/storage/docs/using-bucket-lock)). Sem travar, o dono ainda pode remover a política, por exemplo para atender um pedido de exclusão. O soft delete viria ligado com 7 dias ([soft delete](https://docs.cloud.google.com/storage/docs/soft-delete)) e levaria o prazo de 30 para 37 dias; `0` o desliga.

**Alternativas:** política travada (irreversível, impediria atender a casa); só permissão (um erro da rotina poderia apagar tudo).

## R3. Perceber que a cópia NÃO rodou

**Decisão:** um segundo job, `check`, às 05:00 e às 17:00 (São Paulo). Ele confere se há ponto de arquivos completo e backup do banco recentes e grava um erro estruturado se faltar algo. Dois alertas: um pelo erro no log, outro pela **ausência do próprio `check` por 14 h**.

**Justificativa:** a ausência máxima que o Cloud Monitoring aceita é **23h30** ([metric absence](https://docs.cloud.google.com/monitoring/alerts/metric-absence)). Um alerta de "26 h sem cópia" não pode ser criado, e um de 23h30 sobre uma rotina diária dispararia todos os dias.

## R4. Custo do acompanhamento

**Confirmado em 2026-12-30** na [página de preços](https://cloud.google.com/products/observability/pricing): os alertas só passam a ser cobrados a partir de 2027-09-01, a US$ 0,35 por mês por métrica citada, e os baseados em verificação de disponibilidade são isentos. As verificações usadas aqui (3 regiões a cada 5 minutos, cerca de 26 mil por mês) cabem na franquia de 1 milhão. Até setembro de 2027 os avisos custam zero; depois, cerca de US$ 1 por mês. O texto abaixo é o da consulta anterior.

A página de preços lista valores por alerta que mudaram em 2026 (US$ 0,10 por condição ou US$ 0,35 por métrica citada, conforme a versão) e 1 milhão de verificações de disponibilidade grátis por projeto ([preços](https://cloud.google.com/products/observability/pricing)). Estimativa: menos de R$ 10/mês para 3 alertas, 3 agendamentos (as cópias da produção e da prévia e o vigia, este com dois horários) e cerca de 4 execuções curtas por dia. **A confirmar** na calculadora antes da T014 e na fatura (FR-019).

## R5. Imagem usada pelos jobs

**Decisão:** publicar os jobs por digest e marcar a imagem com a tag `prod-backup`.

**Justificativa:** `registry-cleanup-policy.json` apaga imagens com mais de 1 dia fora das 10 mais recentes, exceto as com tag iniciada por `preview`, `prod` ou `previous`. Sem a tag, a imagem do job sumiria depois de alguns commits. Não encontrei confirmação de que o Cloud Run guarda uma cópia própria para jobs.

## R6. Lista de senhas comuns

**Decisão:** arquivo de texto na imagem (`backend/app/access/common_passwords.txt`), em minúsculas, só com senhas de 8 ou mais caracteres: a parte aplicável de uma lista pública com licença permissiva (SecLists, MIT) somada a termos brasileiros. Sem consulta externa (FR-012).

**Justificativa:** a [NIST](https://pages.nist.gov/800-63-4/sp800-63b/passwords) pede comparação da senha inteira com uma lista de senhas comuns, sem regra de composição. Ela também pede 15 caracteres para senha como única proteção: a escolha de 8 é risco aceito pelo usuário (spec, Assumptions).

**Alternativas:** serviço de senhas vazadas (rede externa no login); biblioteca de força de senha (dependência nova, nota difícil de explicar à equipe).

## R7. Onde medir a capacidade

**Decisão:** instância temporária do mesmo tipo (`db-f1-micro`) e serviço temporário com a mesma configuração da produção, apagados no fim.

**Justificativa:** produção e prévia dividem a mesma instância, e várias tabelas só aceitam inclusão: dados de teste ali não sairiam. O temporário custa centavos e não deixa resíduo.

**Duração:** 10 minutos medidos. O `db-f1-micro` usa CPU compartilhada com rajadas; um teste de 1 minuto mostraria um desempenho que não se mantém.
