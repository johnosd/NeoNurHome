# Evidências: 021 preparação para dados reais

Só data, contagem e tempo. Sem nome, identificador de residente, e-mail ou senha.

## T032: ensaio de restauração com a prévia

- **Data:** 2026-12-31, das 07:01 às 07:24 (horário de São Paulo), pela conta da casa.
- **Autorização:** do usuário, no momento da execução.
- **Comando:** `.\infra\restore-drill.ps1 -Environment preview -Execute`
- **Resultado:** aprovado.

| Item | Valor | Limite |
| --- | --- | --- |
| Cópia automática do banco | 2026-12-31, 02:21 | - |
| Ponto dos arquivos | 2026-12-31, 03:00 | até 24 h (SC-002) |
| Arquivos recuperados, com conteúdo e tipo conferidos | 5 de 5 | 100% (SC-001) |
| Arquivos faltando, sobrando ou ilegíveis | 0, 0 e 0 | 0 |
| Migrações no banco recuperado | 11 | - |
| Residentes fictícios e registros | 4 e 392 | - |
| Tabelas divergentes | 0 | 0 |
| Tempo até a conferência terminar | 21 minutos | 4 horas (SC-002) |

O banco e o cofre temporários foram apagados. Conferido depois na lista da nuvem, e não só pela mensagem do script.

O comando terminou com código de saída 1, apesar da aprovação. A causa era do script: vazava o código da última conferência da limpeza, que falha de propósito quando o banco temporário já não existe. Corrigido em `infra/restore-drill.ps1`.

O ensaio com os dados da produção é outro passo e tem autorização própria.

## T033: teste de capacidade na nuvem

- **Data:** 2026-12-31, das 07:01 às 07:49; 10 minutos medidos, até 07:42. Pela conta da casa, com autorização do usuário.
- **Comando:** `.\infra\load-test.ps1 -Execute`
- **Estrutura:** temporária, com o mesmo tipo de banco (`db-f1-micro`) e a imagem da prévia (`sha256:26b5f3b7…`).
- **Resultado:** aprovado (SC-004).

| Ação | Amostras | Falhas | p50 | p95 | Máximo |
| --- | --- | --- | --- | --- | --- |
| Entrar | 33 | 0 | 1,13 s | 1,50 s | 2,58 s |
| Abrir a Rotina | 179 | 0 | 0,48 s | 0,84 s | 1,38 s |
| Registrar cuidado | 189 | 0 | 1,02 s | 2,08 s | 3,59 s |
| Registrar dose | 133 | 0 | 0,88 s | 1,78 s | 2,31 s |
| Abrir o perfil | 152 | 0 | 0,29 s | 0,79 s | 8,76 s |
| PDF de um mês | 15 | 0 | 5,46 s | 9,18 s | 9,18 s |
| **Veredito** | 701 | 0 | - | 1,31 s (limite 2 s) | PDF 9,18 s (limite 10 s) |

Picos: processador do banco 18%, conexões 8 de 25, memória do sistema 45%, 2 instâncias do sistema. Memória do banco: cerca de 42% em uso e no mínimo 47% livre. O script imprime 100%, mas esse indicador também marca 100% no banco em uso, quase parado; vale a medida por componente.

Pouca folga: o PDF e o p95 de registrar cuidado, visto isolado. A abertura de perfil de 8,76 s é um caso único, sem causa apurada.

## T037: banco da produção

- **Data:** 2026-12-31, 07:46 (migrações) e das 07:49 às 07:50 (backup sob demanda, concluído).
- **Desvio:** migrações aplicadas por engano, antes da autorização e do backup; o usuário decidiu mantê-las. Relato em `tasks.md`, Phase 9.
- **Conferência em sessão somente leitura:** 11 migrações, 1 conta (a que já existia), 0 residentes, 0 arquivos, 0 modelos de cuidado, 0 tarefas, 0 medicamentos, 0 materiais, 0 relatórios.
- **Site:** 200 na página inicial e na entrada logo depois das migrações, e 30 de 30 respostas certas durante o backup. Não houve monitoramento durante as migrações.

## T038 e T039: publicação e volta na produção

- **Data:** 2026-12-31, das 07:56 às 08:02, com autorização do usuário.

| Passo | Execução do `Release` | Resultado | Site durante a troca |
| --- | --- | --- | --- |
| Publicar `93690f8` | `52952024722` | Concluído | 96 respostas certas, 0 falhas |
| Voltar a `51fe00d` | `52952310649` | Concluído: 41 s no processo, 77 s do disparo ao fim (limite de 5 minutos) | 64 e 0 |
| Publicar `93690f8` de novo | `52952550419` | Concluído | 100 e 0 |

- **Conferido depois:** versão `93690f8` no domínio oficial; página inicial, entrada e aviso de privacidade em 200; área da equipe recusa sem sessão (401); nenhum erro de servidor.
- **Contagens iguais às de antes:** 1 conta; 0 residentes, arquivos, modelos de cuidado, tarefas, medicamentos, materiais e relatórios.
- **Menu:** conferido pelo usuário com a `admin` (Residentes, Cuidados, Rotina, Materiais e Relatórios), sem relato de problema. A senha tinha sido esquecida; o próprio usuário a redefiniu com `infra/db.ps1 -ResetPassword`.

## T031: quarto aviso (conferência não rodou)

- Aviso aberto no Monitoring em 2026-12-31 às 20:54 (outro às 21:55), fechado em 2027-01-01 às 05:03.
- E-mail confirmado pelo usuário em 2027-01-01. Com os três anteriores, os quatro avisos chegaram.
- Agendamento `neonurhome-backup-check` de volta a 05:00 e 17:00 em 2027-01-01.

## T040: ensaio de restauração com a produção

Em 2027-01-01, autorizado pelo usuário, pela conta da casa. Aprovado.

| Item | Valor |
| --- | --- |
| Backup do banco usado | automático de 2027-01-01, 00:30 |
| Ponto dos arquivos | 2027-01-01, 03:00 |
| Arquivos restaurados / faltando / sobrando / ilegíveis | 0 / 0 / 0 / 0 |
| Migrações | 11 |
| Residentes / registros | 0 / 55 |
| Tabelas divergentes | 0 |
| Tempo | 20,9 minutos |

- A produção ainda não tem arquivos: este ensaio prova o banco. A recuperação de arquivos foi provada com a prévia (T032).
- Resultado no cofre em `drills/2027-01-01T114101.json`. Instância e bucket temporários apagados e conferidos na nuvem.
