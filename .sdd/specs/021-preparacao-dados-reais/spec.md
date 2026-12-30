# Feature Specification: Preparação para dados reais em produção

**Feature Branch:** `021-preparacao-dados-reais`  
**Created:** 2026-12-30  
**Status:** Especificada

## Context

As features 006 a 020 estão prontas e publicadas só na prévia, com dados fictícios. A produção (`51fe00d`, 2026-12-07) tem a landing e o login, sem nenhum módulo de cuidado. A casa ainda não pode usar o sistema com residentes reais porque faltam garantias que o projeto já assumiu:

- **Cópia de segurança dos arquivos.** O termo (§4) e o contrato v2.2 pedem backup diário de **dados e fotos** e um teste de restauração antes da entrega. A [ADR-011](../../adr/ADR-011-firebase-storage-no-lugar-cloudflare.md) §7 proíbe guardar arquivo assistencial real até o backup de arquivos ser definido.
- **Senha.** A [ADR-010](../../adr/ADR-010-autenticao-prpria-por-usurio-senha.md) aceitou 6 caracteres como risco, a rever antes de haver dados de residentes.
- **Capacidade e custo.** O banco é o menor tipo oferecido, e o custo nunca foi medido contra o teto de R$ 150/mês.
- **Migrações e publicação.** A produção não tem as migrações `0002` a `0011`, e o sistema se recusa a subir com o banco desatualizado.
- **Contas.** A única conta da produção é `admin`, que não identifica uma pessoa.

**O que foi lido na nuvem em 2026-12-30 (sem alterar nada):**

| Item | Situação |
| --- | --- |
| Banco `neonurhome-db` | `db-f1-micro`, uma zona, 10 GB, proteção contra exclusão. A mesma instância atende produção e prévia |
| Backup do banco | Diário e concluído nos últimos 5 dias, com 14 cópias e recuperação de até 7 dias |
| Arquivos da produção | Vazio, sem cópia separada nem versões. Há só a recuperação padrão de itens apagados, por 7 dias, no próprio local |
| Arquivos da prévia | Cerca de 0,6 MB, fictícios, na mesma situação |
| Servidor de produção | 1 instância sempre ligada, sem as variáveis que ligam os módulos |

**Custo de tabela em São Paulo** (catálogo de preços do Google, 2026-12-30, 730 h/mês, sem impostos, tráfego, cópias e uso acima do mínimo):

| Parte | Hoje (`db-f1-micro`) | `db-g1-small` | 1 CPU dedicada, 3,75 GB |
| --- | --- | --- | --- |
| Banco | R$ 75 | R$ 250 | R$ 483 |
| Disco de 10 GB | R$ 17 | R$ 17 | R$ 17 |
| Servidor mínimo | R$ 90 | R$ 90 | R$ 90 |
| **Total** | **R$ 182** | **R$ 357** | **R$ 589** |

A produção de hoje, portanto, **já passa do teto de R$ 150** pelo preço de tabela, mesmo sem ampliar o banco.

## Scope

### Included

- Cópia diária dos arquivos dos residentes, separada do original, e retenção de 30 dias para arquivos e banco.
- Teste de restauração do banco **junto com** os arquivos, antes do primeiro dado real e a cada 3 meses.
- Aviso por e-mail ao mantenedor quando uma cópia falhar ou não rodar, ou quando o sistema ficar fora do ar.
- Nova regra de senha: mínimo de 8 caracteres e recusa de senhas óbvias.
- Teste de capacidade do banco atual com o porte da casa, e medição do custo real contra o novo teto.
- Migrações `0002` a `0011` na produção, publicação da versão atual e todos os módulos ligados: residentes, cuidados, medicação, materiais e relatórios.
- Roteiro para o gestor da casa criar as contas reais, e a conta `admin` reservada para emergência.
- Piloto com 2 ou 3 residentes reais antes de liberar para a casa toda.
- Registro da decisão sobre a retenção do registro de acessos.

### Out of Scope

- **Ampliar o banco agora.** Só acontece se o teste de capacidade reprovar, com nova decisão do usuário.
- Banco em duas zonas, outra região ou garantia contratual de disponibilidade.
- Importação de contas por lista, recuperação de senha por e-mail e segundo fator de acesso.
- Rotina para apagar o registro de acessos.
- Importação de residentes ou digitação dos dados reais pelo desenvolvedor (o cadastro é da instituição, termo §4).
- Tela de backup ou de restauração no sistema.
- Telas novas: só mudam textos e mensagens da regra de senha.
- **Pendências oferecidas e não escolhidas em 2026-12-30**, que continuam no backlog: aviso de privacidade citando a consulta de CEP, aceite do escopo pela casa, revogação das chaves antigas do R2 e medições em celular real das features anteriores.

## Clarifications

### Sessão 2026-12-30

- Q: Qual tamanho de banco a produção deve ter? → A: **Manter `db-f1-micro` e medir.** Só amplia se não aguentar. Novo teto sugerido na opção escolhida: R$ 220/mês.
- Q: Por quantos dias guardar as cópias? → A: **30 dias, para banco e arquivos.**
- Q: Qual a regra da senha? → A: **8 caracteres e recusa de senhas óbvias** (comuns, sequências e o próprio nome de usuário). O bloqueio após 5 erros continua.
- Q: Até onde a entrega vai na produção? → A: **Tudo ligado, com relatórios.** Isso exige a aprovação do modelo do PDF pelo cliente antes da publicação.
- Q: Como criar as contas reais? → A: **O gestor da casa cria pela tela que já existe**, com um roteiro curto.
- Q: O que fazer com a conta `admin`? → A: **Só para emergência**, com senha nova. Cada gestor usa a conta com o próprio nome.
- Q: Para qual porte testar o banco? → A: **30 residentes e 10 pessoas ao mesmo tempo**, com um ano de histórico fictício.
- Q: Quem recebe os avisos de falha? → A: **Só o mantenedor (o usuário).**
- Q: Como a casa começa a usar? → A: **Piloto com 2 ou 3 residentes**, cerca de uma semana, com o papel em paralelo.
- Q: Por quanto tempo guardar o registro de acessos? → A: **Guardar tudo por enquanto**, com revisão junto da casa em 12 meses.
- Q: Com que frequência repetir o teste de restauração? → A: **A cada 3 meses**, e após mudança importante.
- Q: Quais pendências antigas também entram? → A: nenhuma foi marcada; ficam fora do escopo.

## User Scenarios & Testing

### User Story 1 - Recuperar registros e fotos depois de uma perda (Priority: P1)

O mantenedor consegue recuperar o banco e os arquivos dos residentes de um mesmo dia, dentro dos últimos 30 dias, e é avisado quando uma cópia não foi feita.

**Why this priority:** sem isso, nenhum dado real pode entrar (Constitution V, ADR-001, ADR-011 §7, termo §4).

**Independent Test:** com arquivos fictícios, fazer a cópia, apagar e trocar arquivos no original, restaurar tudo em destino isolado e conferir registros, arquivos e vínculos.

**Acceptance Scenarios:**

1. **Given** arquivos novos no dia, **When** a cópia diária termina, **Then** cada arquivo existe também na cópia separada, e o resultado (data, quantidade e situação) fica registrado.
2. **Given** um arquivo apagado do original há 20 dias, **When** o mantenedor restaura um ponto anterior à exclusão, **Then** o arquivo volta com conteúdo idêntico.
3. **Given** um ponto de recuperação do banco e dos arquivos, **When** o teste de restauração roda em destino isolado, **Then** cada arquivo citado no banco restaurado existe e abre, e a produção e a prévia não mudam.
4. **Given** uma cópia que falhou, terminou incompleta ou não rodou, **When** passa o horário esperado, **Then** o mantenedor recebe um e-mail sem nome de residente nem nome de arquivo.
5. **Given** o sistema em uso normal, **When** ele grava ou apaga um arquivo, **Then** não consegue alterar nem apagar a cópia de segurança.

### User Story 2 - Senhas difíceis de adivinhar (Priority: P1)

Quem cria ou troca uma senha precisa usar pelo menos 8 caracteres e não pode escolher uma senha óbvia.

**Why this priority:** a senha é a única proteção dos dados de saúde, e a revisão é condição da ADR-010.

**Independent Test:** na prévia, tentar senhas curtas, comuns, em sequência e iguais ao usuário nas duas telas que definem senha, e depois usar uma senha aceita.

**Acceptance Scenarios:**

1. **Given** a troca de senha, **When** a pessoa digita 7 caracteres, **Then** o sistema recusa e informa o mínimo de 8.
2. **Given** a troca de senha, **When** a pessoa digita `12345678`, uma senha comum ou o próprio nome de usuário, **Then** o sistema recusa e explica o motivo em uma frase simples.
3. **Given** o gestor criando ou redefinindo uma conta, **When** a senha temporária não cumpre a regra, **Then** a conta não é gravada e a mensagem é a mesma.
4. **Given** uma conta antiga com senha fora da regra nova, **When** a pessoa entra com a senha correta, **Then** precisa escolher outra senha antes de continuar.
5. **Given** uma frase longa com espaços e acentos, **When** é usada como senha, **Then** é aceita, sem exigência de maiúscula, número ou símbolo.

### User Story 3 - Saber se a estrutura atual aguenta e quanto custa (Priority: P1)

O usuário recebe uma resposta clara, com números, sobre o banco atual suportar a casa e sobre o custo caber no novo teto.

**Why this priority:** a decisão de manter o banco menor só vale se for comprovada antes dos dados reais.

**Independent Test:** rodar o cenário da casa com dados fictícios e comparar os números com os limites do SC-004.

**Acceptance Scenarios:**

1. **Given** 30 residentes e um ano de histórico fictícios, **When** 10 pessoas registram e consultam ao mesmo tempo durante uma troca de plantão, **Then** o relatório do teste traz tempos, erros e folga de memória e conexões, com "aprovado" ou "reprovado".
2. **Given** um teste reprovado, **When** o resultado sai, **Then** a publicação para e o usuário decide entre corrigir, repetir ou ampliar o banco, com o custo de cada opção.
3. **Given** o teste terminado, **When** os dados fictícios são removidos, **Then** não sobra nenhum registro do teste na produção.
4. **Given** o custo do mês acima dos limites combinados, **When** o limite é atingido, **Then** o usuário recebe um aviso.

### User Story 4 - Produção com todos os módulos (Priority: P1)

A equipe encontra na produção os mesmos módulos já validados na prévia, sem interrupção da landing nem perda da conta existente.

**Why this priority:** é o que torna o sistema utilizável pela casa.

**Independent Test:** depois da publicação, conferir a versão, a landing, a entrada e cada módulo com uma conta de gestor, sem cadastrar residente real.

**Acceptance Scenarios:**

1. **Given** um backup recente do banco, **When** as migrações `0002` a `0011` são aplicadas, **Then** todas ficam registradas, a conta existente continua igual e a versão antiga segue no ar.
2. **Given** as migrações aplicadas e o PDF aprovado pelo cliente, **When** a versão validada na prévia é publicada, **Then** residentes, cuidados, medicação, materiais e relatórios aparecem conforme o perfil de quem entra.
3. **Given** uma falha na conferência após publicar, **When** o retorno é acionado, **Then** a versão anterior volta a atender com o banco já migrado.
4. **Given** qualquer condição obrigatória pendente (FR-023), **When** alguém tenta liberar o uso com dados reais, **Then** a lista de liberação mostra o que falta e a liberação não é registrada.
5. **Given** o cuidador na produção, **When** abre o sistema, **Then** vê exatamente o que o perfil dele permite na prévia (sem preços e sem relatórios).

### User Story 5 - Cada pessoa com a própria conta (Priority: P2)

O gestor da casa cria as contas da equipe sozinho, seguindo um roteiro, e a conta `admin` fica guardada para emergência.

**Why this priority:** a autoria dos registros depende de contas individuais. Só faz sentido depois da produção pronta.

**Independent Test:** o gestor segue o roteiro para criar uma conta de cada perfil, e cada pessoa entra e troca a senha.

**Acceptance Scenarios:**

1. **Given** a conta `admin`, **When** o gestor da casa recebe a própria conta com nome, **Then** ele passa a criar as demais pelo roteiro, sem ajuda do desenvolvedor.
2. **Given** uma conta de enfermeiro, **When** é criada, **Then** o roteiro orienta a preencher o registro profissional, que sai nos registros e no PDF.
3. **Given** pelo menos dois gestores com conta própria, **When** a `admin` recebe senha nova e é guardada, **Then** deixa de ser usada no dia a dia, e qualquer uso aparece no registro de acessos.
4. **Given** uma pessoa que saiu da equipe, **When** o gestor desativa a conta, **Then** o acesso cai na próxima ação dela.

### User Story 6 - Começar com poucos residentes (Priority: P2)

A casa usa o sistema com 2 ou 3 residentes reais por cerca de uma semana, com o papel em paralelo, e depois decide se amplia.

**Why this priority:** reduz o risco de erro de cadastro ou de medicação na estreia.

**Independent Test:** ao fim do piloto, comparar o papel com o relatório do sistema para os mesmos residentes e dias.

**Acceptance Scenarios:**

1. **Given** todas as condições do FR-023 cumpridas, **When** o usuário registra a liberação, **Then** a casa cadastra os residentes do piloto.
2. **Given** o piloto em andamento, **When** papel e sistema divergem, **Then** vale o papel, e a divergência é anotada sem dado pessoal e classificada por gravidade.
3. **Given** o fim da semana, **When** não há divergência grave em aberto, **Then** o usuário e a casa decidem ampliar, prolongar ou interromper, e a decisão fica registrada.

### User Story 7 - Manter a proteção depois da entrega (Priority: P3)

O mantenedor repete o teste de restauração a cada 3 meses e sabe quando o sistema sai do ar.

**Why this priority:** a proteção inicial perde valor se ninguém conferir depois.

**Independent Test:** simular uma indisponibilidade e uma data de teste vencida e conferir os avisos.

**Acceptance Scenarios:**

1. **Given** 3 meses desde o último teste de restauração, **When** a data chega, **Then** o mantenedor é lembrado.
2. **Given** o sistema fora do ar, **When** a verificação externa falha de forma contínua, **Then** o mantenedor recebe um e-mail em até 10 minutos.

### Edge Cases

- **Foto trocada ou apagada entre as cópias:** um arquivo criado e apagado no mesmo dia pode não entrar na cópia diária; a perda máxima aceita é de 24 horas.
- **Banco restaurado para um horário e arquivos para outro:** o teste lista arquivos citados que faltam e arquivos sem registro, sem apagar nada automaticamente.
- **Primeiro dia sem nenhum arquivo:** a cópia termina com sucesso e quantidade zero; isso é diferente de não ter rodado.
- **Cópia iniciada duas vezes no mesmo dia:** não duplica nem corrompe o ponto de recuperação.
- **Residente cujos arquivos foram excluídos:** eles ainda existem na cópia por até 30 dias, e o prazo precisa ser informado à casa.
- **Migração que falha no meio:** as anteriores ficam aplicadas, a que falhou é desfeita, a versão antiga segue no ar e a publicação para.
- **Retorno depois de já haver dados reais:** volta a versão, nunca o banco. Restaurar o banco apagaria registros novos e exige decisão própria.
- **Teste de capacidade na mesma instância da produção:** acontece antes de qualquer dado real, em banco separado do da produção.
- **Todos os gestores sem acesso:** a `admin` resolve. Se também ela estiver perdida, resta o comando do desenvolvedor.
- **PDF não aprovado a tempo:** a publicação espera. Publicar sem relatórios exige nova decisão do usuário.
- **Senha recusada no celular:** o texto digitado não é apagado do outro campo, e a mensagem diz o que mudar.

## Requirements

### Functional Requirements

**Cópias e restauração**

- **FR-001:** O sistema DEVE copiar todos os dias, sem ação humana, todos os arquivos dos residentes da produção para um local separado do original.
- **FR-002:** Deve ser possível recuperar os arquivos como estavam em qualquer um dos últimos 30 dias, inclusive os que foram apagados ou trocados nesse intervalo.
- **FR-003:** O backup diário do banco DEVE passar de 14 para 30 cópias, e a recuperação para um horário exato dos últimos 7 dias DEVE continuar.
- **FR-004:** O sistema em execução NÃO DEVE ter permissão para alterar ou apagar as cópias. Elas DEVEM ser privadas e ficar no Brasil.
- **FR-005:** Uma cópia só DEVE ser dada como concluída depois de conferidas a quantidade e a integridade dos arquivos. O registro do resultado NÃO DEVE conter dado pessoal.
- **FR-006:** O mantenedor DEVE receber e-mail quando a cópia do banco ou dos arquivos falhar, terminar incompleta ou não rodar em 26 horas.
- **FR-007:** DEVE existir um procedimento de restauração conjunta, em destino isolado, que confira registros, arquivos e vínculos, meça o tempo e apague o que criou ao terminar.
- **FR-008:** Esse procedimento DEVE ser executado com sucesso antes do primeiro dado real, a cada 3 meses e após mudança importante no banco ou nas cópias, com evidência registrada.

**Senha**

- **FR-009:** Toda senha nova, inclusive a temporária e a criada por comando, DEVE ter de 8 a 128 caracteres.
- **FR-010:** O sistema DEVE recusar senhas comuns, sequências e repetições simples (como `12345678` e `aaaaaaaa`) e senhas iguais ao nome de usuário, sem diferenciar maiúsculas de minúsculas.
- **FR-011:** O sistema NÃO DEVE exigir combinação de tipos de caractere nem troca periódica.
- **FR-012:** A mensagem de recusa DEVE dizer o motivo e nunca repetir a senha. A conferência NÃO DEVE enviar a senha a serviço externo nem gravá-la em registro.
- **FR-013:** Quem entrar com senha correta fora da regra nova DEVE trocá-la antes de usar o sistema.
- **FR-014:** O bloqueio de 15 minutos após 5 erros e a resposta única de falha DEVEM continuar iguais.

**Capacidade e custo**

- **FR-015:** O banco atual DEVE ser testado com 30 residentes, um ano de histórico e 10 pessoas simultâneas, só com dados fictícios e sem tocar no banco da produção.
- **FR-016:** O teste DEVE cobrir pelo menos: entrar, abrir a Rotina, registrar cuidado, registrar dose, abrir o perfil e gerar o PDF de um mês.
- **FR-017:** Se o teste reprovar, a publicação DEVE parar até nova decisão do usuário. A ampliação NÃO DEVE ser automática.
- **FR-018:** O teto de infraestrutura DEVE passar para R$ 220/mês, com os avisos de gasto ajustados, depois da concordância da casa.
- **FR-019:** O custo real DEVE ser medido na fatura do primeiro mês completo de uso e comparado ao teto.

**Produção**

- **FR-020:** As migrações `0002` a `0011` DEVEM ser aplicadas na produção depois de um backup sob demanda concluído e antes da publicação.
- **FR-021:** A versão publicada DEVE ser a mesma validada na prévia, com residentes, cuidados, medicação, materiais e relatórios ligados e com os arquivos no local privado da produção.
- **FR-022:** A configuração que liga os módulos DEVE sobreviver às próximas publicações e DEVE ser possível voltar à versão anterior sem desfazer as migrações.
- **FR-023:** O primeiro dado real só DEVE entrar depois de o usuário registrar a liberação, com todas estas condições cumpridas: cópia e restauração conferidas (FR-008), nova regra de senha ativa, capacidade aprovada, teto aceito pela casa, modelo do PDF aprovado pelo cliente, versão conferida na produção e contas individuais do piloto criadas.
- **FR-024:** Cada mudança na nuvem ou no GitHub DEVE ter autorização do usuário no momento em que for feita, inclusive as já descritas nesta spec.
- **FR-025:** A conferência da produção NÃO DEVE deixar residente, cuidado ou conta fictícia no banco real.

**Contas e início do uso**

- **FR-026:** DEVE existir um roteiro em português simples para o gestor da casa criar contas, escolher o perfil, preencher o registro profissional, entregar a senha temporária e desativar quem saiu.
- **FR-027:** Cada pessoa DEVE ter a própria conta. A `admin` DEVE receber senha nova e ficar reservada para emergência depois que houver dois gestores com conta própria.
- **FR-028:** Nomes, contatos e senhas da equipe NÃO DEVEM entrar no repositório, nas evidências nem nas conversas de desenvolvimento.
- **FR-029:** O uso DEVE começar com 2 ou 3 residentes, por cerca de uma semana, com o papel em paralelo, e só ampliar com decisão registrada.
- **FR-030:** O registro de acessos DEVE ser mantido por inteiro, com revisão do prazo junto da casa até 2027-12-30.

**Acompanhamento**

- **FR-031:** O mantenedor DEVE receber e-mail quando o sistema de produção ficar fora do ar. O aviso NÃO DEVE conter dado pessoal.
- **FR-032:** O mantenedor DEVE ser lembrado da data do próximo teste de restauração.

### Key Entities

- **Ponto de recuperação:** o estado do banco ou dos arquivos em um dia, com data, quantidade, situação e validade de 30 dias.
- **Teste de restauração:** data, pontos usados, conferências, tempos, resultado e data do próximo.
- **Lista de liberação:** as condições do FR-023, cada uma com situação, evidência e data, e a decisão do usuário.
- **Teste de capacidade:** cenário, números medidos, limites e resultado.
- **Registro do piloto:** divergências sem dado pessoal, gravidade, situação e decisão final.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Em um teste de restauração, 100% dos arquivos citados no banco recuperado existem e abrem com conteúdo idêntico ao original.
- **SC-002:** Nenhuma perda possível passa de 24 horas de arquivos. O sistema completo é recuperado em até 4 horas, com o tempo medido no teste.
- **SC-003:** A cópia diária é concluída em 7 dias seguidos antes do primeiro dado real, e uma falha provocada gera e-mail no prazo do FR-006.
- **SC-004:** No teste de capacidade, 95% das ações terminam em até 2 segundos, o PDF de um mês sai em até 10 segundos e nenhuma ação falha por falta de recurso.
- **SC-005:** 100% das senhas de uma lista de teste com casos curtos, comuns, em sequência e iguais ao usuário são recusadas, e as frases longas são aceitas.
- **SC-006:** A landing não fica fora do ar durante as migrações e a publicação, e a volta à versão anterior leva até 5 minutos.
- **SC-007:** O gestor da casa cria uma conta em até 3 minutos, só com o roteiro.
- **SC-008:** Durante o piloto, 100% dos registros têm como autor uma pessoa identificada, e nenhum é feito pela `admin`.
- **SC-009:** O piloto termina sem divergência grave em aberto entre o papel e o sistema.
- **SC-010:** O custo do primeiro mês completo fica em até R$ 220.

## Assumptions

- O total de R$ 182/mês é preço de tabela. Impostos, tráfego, cópias e uso acima do mínimo podem elevá-lo; a folga até R$ 220 é de cerca de R$ 38.
- `db-f1-micro` não tem garantia de disponibilidade do Google. Ao escolher mantê-lo, o usuário aceita esse limite; o `db-g1-small` também usa CPU compartilhada.
- Os limites do SC-002, do SC-004 e do SC-006, o prazo de 26 horas (FR-006) e a troca forçada de senhas antigas (FR-013) são propostas desta spec, sem pergunta específica na entrevista.
- A casa tem até 30 residentes e até 10 pessoas usando ao mesmo tempo. Se for maior, o teste precisa mudar.
- A senha de emergência da `admin` fica com a direção da casa, em local seguro fora do sistema.
- A NIST pede 15 caracteres para senha como única proteção. A escolha de 8 é um risco aceito, reduzido pela recusa de senhas óbvias e pelo bloqueio por erros.
- A aprovação do PDF e a concordância com o novo teto dependem do cliente e podem atrasar a publicação, sem impedir o trabalho das histórias 1 a 3.

## Dependencies

- **Decisões a registrar antes ou durante o plano (`sdd-adr`):** ADR-011 §7 (backup de arquivos), ADR-010 (senha e retenção do registro de acessos) e ADR-001 (30 cópias e teto de R$ 220). O teto também aparece nas restrições da [constitution](../../../.planning/memory/constitution.md).
- **Do cliente:** aprovação do modelo do PDF (019), concordância com o teto, gestores que terão conta e residentes do piloto.
- **Do usuário:** autorização de cada passo na nuvem e no GitHub, e o e-mail que receberá os avisos.
- **Features:** 004 (contas e senha), 006 a 020 (módulos a publicar) e 002 (publicação e retorno).
- **Contratos travados:** a mudança de senha não pode exigir edição dos testes da 004.

## References

- [Roteiro da infraestrutura](../../../infra/README.md) e [ensaio de restauração do banco](../../../infra/restore-drill.ps1), executado em 2026-12-06 só para o banco.
- [ADR-001](../../adr/ADR-001-aplicacao-unificada-no-cloud-run.md), [ADR-002](../../adr/ADR-002-testes-locais-implantacao-verificavel.md), [ADR-007](../../adr/ADR-007-publicacao-landing-previa-por-link.md), [ADR-010](../../adr/ADR-010-autenticao-prpria-por-usurio-senha.md), [ADR-011](../../adr/ADR-011-firebase-storage-no-lugar-cloudflare.md) e [ADR-012](../../adr/ADR-012-implantacao-isolada-por-instituicao.md).
- [Termo de escopo v1.1](../../../.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md) §4 e §8, e [contrato v2.2](../../../.docs/onboarding/Contrato_Casa_Belotti_Fase_1.html) (retenção proposta de 30 dias).
- [Preços do Cloud SQL](https://cloud.google.com/sql/pricing); os valores de São Paulo vieram do catálogo de preços do Google em 2026-12-30.
- [NIST SP 800-63B-4, senhas](https://pages.nist.gov/800-63-4/sp800-63b/passwords), consultada por busca; confirmar a redação final no plano.
