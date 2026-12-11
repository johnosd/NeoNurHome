# Feature Specification: Painel de rotinas na Visão geral

**Feature Branch:** `014-painel-rotinas-visao-geral`  
**Created:** 2026-12-11  
**Status**: Convergida

## Context

A Visão geral (009) mostra hoje só duas ações ("Cadastrar residente" e "Localizar residente") e o número de residentes ativos. Quem abre o painel (gestor, enfermeiro ou cuidador) não sabe, de relance, **como está a produção do dia** nem **se há atrasos**: precisa entrar na Rotina (012) e ler linha por linha.

Esta feature acrescenta à Visão geral um painel compacto "Rotinas", pensado para ser lido em poucos segundos:

- quatro números grandes: **Feitas**, **Abertas**, **Em atraso** e **Não realizadas**;
- uma etiqueta de veredito ("3 em atraso" ou "Sem atrasos");
- **um único gráfico** de colunas por hora, que mostra onde a produção está (verde), o que falta (azul), onde houve atraso (vermelho listrado) e o que não foi feito (cinza);
- um filtro simples, **Hoje | Ontem**.

Com o painel, o "Localizar residente" sai desta tela (decisão do usuário em 2026-12-11; a busca continua na lista de Residentes, no menu).

O desenho foi construído com o usuário em três rodadas de protótipo em 2026-12-11. A versão escolhida é `.docs/prototipos/visao-geral-rotinas-v3/` (as pastas `visao-geral-rotinas/` e `visao-geral-rotinas-v2/` foram descartadas). Depois da escolha, o usuário pediu o **quarto número** "Não realizadas"; o protótipo v3 foi atualizado com ele (o desenho final do quarto número aguarda confirmação do usuário).

Achado de contrato (2026-12-11): o contrato travado da 009 (`frontend/tests/contracts/009-tela-inicial-menu.test.tsx`) exige, na Visão geral, o link "Localizar residente" e o texto "Residentes ativos". Esse contrato roda com sessão **sem** `modules` (= Cuidados desligado). Por isso o painel e a remoção do "Localizar residente" valem **só com Cuidados ligado**; com Cuidados desligado a tela fica exatamente como a 009 a definiu, sem editar o contrato.

Regra do usuário (2026-12-10): todo dado novo deve pensar no reuso (`.planning/memory/dados-reuso.md`). Esta feature **não grava dado novo**: lê as tarefas que a Rotina já guarda.

## Scope

### Included

- Painel "Rotinas" na Visão geral (`/app`), com Cuidados ligado e o módulo de residentes ligado, para **todos os perfis**.
- Quatro números: Feitas, Abertas, Em atraso e Não realizadas, do dia escolhido.
- Etiqueta de veredito: "N em atraso" ou "Sem atrasos".
- Um gráfico de colunas por hora, empilhadas por situação, com a linha "agora" no dia de hoje.
- Filtro Hoje | Ontem.
- Destaque de uma situação no gráfico ao tocar no número; detalhe de uma hora ao tocar na coluna.
- Atualização automática enquanto a tela está aberta.
- (P2) Aviso em Hoje quando há tarefas de ontem ainda em atraso.
- Linha de rodapé com as canceladas (fora da conta) e o link "Abrir a Rotina".
- Remoção do "Localizar residente" da Visão geral quando o painel aparece. "Cadastrar residente" e "Residentes ativos" continuam.
- Cálculo no servidor, com as mesmas regras de situação da Rotina (012).
- (P2) O link "Abrir a Rotina" abre a Rotina já no dia escolhido e, havendo atraso, já filtrada por "Atrasados".

### Out of Scope

- Detalhe por cuidado, por residente ou por profissional (a Rotina e os Logs continuam sendo o lugar disso).
- Qualquer nome, foto ou dado identificável de residente no painel.
- Períodos além de Hoje e Ontem (por exemplo, 7 dias) e comparações entre dias.
- Alertas ou notificações de atraso; limites configuráveis que mudem a cor.
- Mudar as regras de situação da Rotina (atraso de 30 minutos, janela de registro, reserva).
- Gravar dado novo, tabela nova ou migração.
- Medicação, insumos e histórico/relatórios (próximas entregas).
- Mudar a Visão geral com Cuidados desligado.
- Exportar ou imprimir o painel.

## Clarifications

### Sessão 2026-12-11

- Q: O que conta como "Abertas"? → A: Pendentes + em atendimento. As atrasadas ficam à parte, em "Em atraso", de modo que Feitas + Abertas + Em atraso + Não realizadas fecham o total do dia.
- Q: Onde ficam as não realizadas e as canceladas? → A: "Não realizadas" é o **quarto número** e também aparece em cinza no topo das colunas do gráfico. As **canceladas** (atividade pontual cancelada, rotina de residente arquivado) ficam **fora da conta**, numa linha pequena no rodapé.
- Q: Quem vê o painel? → A: Todos os perfis (gestor, enfermeiro e cuidador). O painel mostra só contagens.
- Q: E rotinas fora de 6h–22h? → A: O eixo mostra 6h–22h no mínimo e se estende só quando existir rotina fora desse intervalo; nenhuma rotina fica fora do gráfico.
- Q: Como o painel se mantém atualizado? → A: Automaticamente a cada minuto, enquanto a aba está visível, e ao voltar para ela.
- Q: O link "Abrir a Rotina" abre filtrado por atraso? → A: Sim, como P2 desta feature (hoje o filtro da Rotina é só interno e não vem pela URL).
- Q: Em Hoje, como não esconder atrasos que ficaram de ontem? → A: Aviso discreto "N de ontem ainda em atraso", que leva para Ontem (FR-024, P2). Confirmado por "siga" do usuário em 2026-12-11, junto com o tratamento do contrato 009 abaixo.
- Q: O que acontece com o contrato travado da 009, que exige "Localizar residente"? → A: O painel vale só com Cuidados ligado; desligado, a tela continua como a 009. O contrato não é editado. (Decisão registrada no Context; o usuário deve confirmar.)

## User Scenarios & Testing

### User Story 1 - Saber de relance como está a produção e se há atrasos (Priority: P1)

Ao abrir a Visão geral, o gestor ou o enfermeiro vê o painel "Rotinas" de hoje: quatro números, a etiqueta de veredito e o gráfico por hora. Em poucos segundos sabe quanto já foi feito, quanto falta e se há atraso.

**Why this priority:** é o motivo da feature; sozinha já entrega valor.

**Independent Test:** com tarefas de hoje em todas as situações, abrir `/app` e conferir que os quatro números e as colunas batem com a Rotina do mesmo dia e que a etiqueta reflete os atrasos.

**Acceptance Scenarios:**

1. **Given** Cuidados ligado e tarefas de hoje (algumas feitas, abertas, atrasadas e não realizadas), **When** a pessoa abre `/app`, **Then** vê "Rotinas · Hoje", os quatro números, a etiqueta "N em atraso" e o gráfico com uma coluna por hora.
2. **Given** nenhuma tarefa atrasada hoje, **When** abre `/app`, **Then** a etiqueta diz "Sem atrasos" e "Em atraso" mostra 0.
3. **Given** hoje sem nenhuma tarefa, **When** abre `/app`, **Then** os números mostram 0, não há etiqueta de veredito e o gráfico mostra "Nenhuma rotina agendada."
4. **Given** uma tarefa pendente passa de 30 minutos do horário, **When** o painel atualiza, **Then** ela sai de "Abertas" e entra em "Em atraso" (mesma regra da Rotina).
5. **Given** o perfil cuidador, **When** abre `/app`, **Then** vê o mesmo painel, sem nome nem foto de residente.
6. **Given** uma tarefa às 5h30 ou às 23h, **When** o painel carrega, **Then** o eixo se estende para incluí-la.

---

### User Story 2 - Tela enxuta, sem busca de residente, e igual à 009 com Cuidados desligado (Priority: P1)

Com o painel, a Visão geral deixa de ter o "Localizar residente"; ficam o título, "Cadastrar residente" (conforme a permissão), o número de residentes ativos e o painel. Com Cuidados desligado, nada muda.

**Why this priority:** é parte do pedido do usuário e protege o contrato travado da 009.

**Independent Test:** com Cuidados ligado, `/app` não tem "Localizar residente" e tem o painel; com Cuidados desligado, o contrato 009 passa sem alteração.

**Acceptance Scenarios:**

1. **Given** Cuidados ligado, **When** abre `/app`, **Then** não há o link "Localizar residente", e "Cadastrar residente" aparece só para quem pode cadastrar.
2. **Given** Cuidados desligado, **When** abre `/app`, **Then** a tela é a da 009 (com "Localizar residente" e sem painel).
3. **Given** Cuidados ligado e a contagem de residentes indisponível, **When** abre `/app`, **Then** o painel continua funcionando e a contagem informa que não está disponível (009 FR-016).
4. **Given** um celular de 390 px, **When** abre `/app`, **Then** os números ficam em 2×2, o gráfico logo abaixo, sem rolagem horizontal, com a barra inferior da 012 (Painel · Rotina · Mais).

---

### User Story 3 - Manter o painel atualizado sem recarregar (Priority: P2)

A linha "agora" avança e os atrasos aparecem sozinhos enquanto a tela está aberta.

**Independent Test:** com o relógio simulado, avançar 31 minutos além do horário de uma tarefa pendente e ver o painel passar a mostrar o atraso no próximo ciclo, sem recarregar a página.

**Acceptance Scenarios:**

1. **Given** o painel aberto e visível, **When** passa 1 minuto, **Then** ele busca os números de novo.
2. **Given** a aba escondida, **When** volta a ficar visível, **Then** atualiza na hora e retoma o ciclo; escondida, não busca.
3. **Given** uma atualização falha depois de uma carga boa, **When** o erro ocorre, **Then** os números anteriores continuam, com o aviso "Não foi possível atualizar" e o horário da última atualização, e tenta de novo no ciclo seguinte.
4. **Given** a primeira carga falha, **When** o painel abre, **Then** mostra o erro com "Tentar novamente", e o resto da tela (título, "Cadastrar residente", contagem) continua normal.

---

### User Story 4 - Ver ontem (Priority: P2)

Com o filtro Ontem, o painel mostra os números e o gráfico do dia anterior (encerrado, sem linha "agora"), incluindo o que ainda ficou atrasado.

**Independent Test:** com tarefas de ontem em várias situações, alternar Hoje | Ontem e conferir os números contra a Rotina de ontem.

**Acceptance Scenarios:**

1. **Given** o painel em Hoje, **When** escolhe Ontem, **Then** o título mostra "Ontem · encerrado", os números e as colunas passam a ser os de ontem e some a linha "agora".
2. **Given** tarefas de ontem ainda atrasadas e dentro da janela de registro, **When** vê Ontem, **Then** elas contam em "Em atraso".
3. **Given** a pessoa em Ontem, **When** a página atualiza automaticamente, **Then** continua em Ontem.
4. **Given** Hoje e 2 tarefas de ontem ainda atrasadas, **When** abre `/app`, **Then** vê "2 de ontem ainda em atraso" ao lado da etiqueta, e ativá-lo troca para Ontem. Os números de Hoje não mudam.

---

### User Story 5 - Destacar uma situação e ver o detalhe de uma hora (Priority: P2)

Tocar em um número destaca aquela situação no gráfico; tocar em uma coluna mostra, numa linha, os números daquela hora.

**Independent Test:** tocar em "Em atraso" e ver só as partes vermelhas em destaque; tocar numa coluna e ler "15h: 4 feitas, 3 abertas, 0 em atraso, 0 não realizadas".

**Acceptance Scenarios:**

1. **Given** o painel, **When** toca em um número, **Then** as demais situações ficam esmaecidas no gráfico e o botão fica marcado como pressionado; tocar de novo limpa.
2. **Given** o painel, **When** toca (ou ativa pelo teclado) uma coluna, **Then** a linha de detalhe mostra os números daquela hora, também para leitor de tela.
3. **Given** uma coluna selecionada, **When** troca Hoje | Ontem, **Then** a seleção é limpa.

---

### User Story 6 - Ir à Rotina já no dia e no filtro certos (Priority: P2)

"Abrir a Rotina" leva à Rotina do dia escolhido; havendo atraso, já filtrada por "Atrasados".

**Independent Test:** com atraso, clicar no link e ver a Rotina com o filtro "Atrasados" ativo; sem atraso, ver a Rotina sem filtro.

**Acceptance Scenarios:**

1. **Given** atraso hoje, **When** clica em "Abrir a Rotina", **Then** abre `/app/rotina` do dia de hoje com o filtro "Atrasados".
2. **Given** o painel em Ontem, **When** clica, **Then** a Rotina abre em ontem.
3. **Given** nenhum atraso, **When** clica, **Then** abre a Rotina do dia, sem filtro.
4. **Given** um endereço da Rotina com filtro inválido, **When** abre, **Then** a Rotina ignora o filtro e abre normal.

---

### Edge Cases

- **Atrasadas de ontem vistas em Hoje:** uma tarefa de ontem pode continuar atrasada até o fim do dia seguinte (janela de registro da 012). Os números de Hoje contam só as tarefas de hoje, mas o painel mostra o aviso discreto de FR-024 para a etiqueta "Sem atrasos" não esconder atraso de ontem.
- **Pausa geral da Rotina:** durante uma pausa, as tarefas do período não existem; o painel mostra um aviso curto "Rotina pausada desde HH:MM" e os números refletem só o que existe.
- **Meia-noite:** o dia é o da casa (fuso `America/Sao_Paulo`), não o do navegador; ao virar o dia com a tela aberta, a próxima atualização passa a mostrar o novo "Hoje" e limpa a seleção.
- **Muitas tarefas na mesma hora:** a escala do gráfico é comum a todas as colunas; a coluna mais cheia ocupa a altura toda.
- **Coluna sem tarefas:** aparece vazia (sem número), o eixo continua contínuo.
- **Residente arquivado:** as tarefas futuras dele já foram canceladas pela Rotina; contam só na linha de canceladas.
- **Tarefas pontuais (ad hoc):** entram na conta como as demais, na hora do agendamento.
- **Atividade em atendimento (reservada):** conta em "Abertas".
- **Contagem de residentes ou módulo de residentes desligado:** com residentes desligado, não há Rotina, então o painel não aparece.
- **Sessão expirada durante a atualização:** segue o tratamento comum de sessão da 004 (volta ao login), sem exibir números antigos como atuais.
- **Tela de 200% de zoom / fonte maior:** os números e o gráfico continuam legíveis sem rolagem horizontal.

## Requirements

### Functional Requirements

**Presença e estrutura**

- **FR-001:** Com Cuidados ligado (`modules.care` da sessão) e residentes ligado, a Visão geral (`/app`) DEVE mostrar o painel "Rotinas" para **todos** os perfis. Com Cuidados desligado, a Visão geral DEVE permanecer exatamente como a 009 a definiu.
- **FR-002:** Quando o painel aparece, a Visão geral NÃO DEVE mostrar "Localizar residente". DEVE manter o título, "Cadastrar residente" (só para quem pode cadastrar, 009 FR-012) e o número de "Residentes ativos" (mesmo valor da aba Ativos, 009 FR-014), em texto discreto sob o título.
- **FR-003:** O painel DEVE mostrar, nesta ordem: título "Rotinas" com a referência do dia ("Hoje · HH:MM" ou "Ontem · encerrado"), a etiqueta de veredito, o filtro Hoje | Ontem, os quatro números, o gráfico, a linha de detalhe, a linha de canceladas e o link "Abrir a Rotina". A estrutura segue o protótipo `.docs/prototipos/visao-geral-rotinas-v3/`.
- **FR-004:** O filtro DEVE ter só **Hoje** e **Ontem**, com Hoje como padrão ao abrir.

**Contagem**

- **FR-005:** Cada tarefa do dia (agendada ou pontual) DEVE ser contada **uma única vez**, pela situação exibida da Rotina: **Feitas** = concluídas; **Abertas** = pendentes + em atendimento; **Em atraso** = atrasadas; **Não realizadas** = não realizadas. As **canceladas** NÃO entram em nenhum número nem no gráfico.
- **FR-006:** Os quatro números DEVEM somar o mesmo total que as colunas do gráfico. A linha de rodapé DEVE informar as canceladas ("Canceladas ficam fora da conta: N").
- **FR-007:** Para o mesmo dia e o mesmo instante, os números do painel DEVEM ser iguais aos do resumo da Rotina (012) daquele dia (Feitas = concluídos; Abertas = pendentes + em atendimento; Em atraso = atrasados; Não realizadas = não realizados; Canceladas = cancelados).
- **FR-008:** O servidor DEVE calcular a situação de cada tarefa com a mesma regra da Rotina (atraso 30 minutos depois do horário, reserva ativa = em atendimento), com "agora" sempre do relógio do servidor no fuso da casa. O frontend NÃO DEVE recalcular situações.
- **FR-009:** A hora de uma tarefa no gráfico DEVE ser a da sua **hora agendada** no fuso da casa (não a do registro). O dia "Hoje" e "Ontem" DEVEM ser os da casa.

**Veredito e gráfico**

- **FR-010:** A etiqueta DEVE dizer "N em atraso" (destaque vermelho, ícone e texto) quando N > 0, e "Sem atrasos" (verde, ícone e texto) quando N = 0 e houver tarefas. Sem tarefas no dia, NÃO DEVE haver etiqueta.
- **FR-011:** O gráfico DEVE ser **um só**, de colunas por hora, cada coluna empilhada em Feitas (verde), Abertas (azul), Em atraso (vermelho com listras) e Não realizadas (cinza), com a **mesma escala de altura** para todas as colunas.
- **FR-012:** O eixo DEVE ir de 6h a 22h no mínimo e se estender até a primeira e a última hora com tarefas quando elas caírem fora desse intervalo. Horas sem tarefas DEVEM aparecer como colunas vazias.
- **FR-013:** Em Hoje, o gráfico DEVE mostrar a linha "agora" na posição da hora e do minuto atuais; em Ontem, NÃO DEVE mostrá-la.
- **FR-014:** A situação NÃO DEVE depender só da cor: cada número tem ícone e nome; o atraso tem listras; cada coluna tem nome acessível com as quatro contagens da hora.
- **FR-015:** Tocar ou ativar (pelo teclado) um número DEVE destacar aquela situação no gráfico e esmaecer as outras, com `aria-pressed`; ativar de novo DEVE limpar. Tocar ou ativar uma coluna DEVE mostrar numa linha de detalhe "<hora>: N feitas, N abertas, N em atraso, N não realizadas" (anunciada a leitores de tela); ativar de novo DEVE limpar. Trocar o dia DEVE limpar a seleção.

**Atualização e falhas**

- **FR-016:** O painel DEVE carregar ao abrir, atualizar **a cada 60 segundos** enquanto a aba está visível, atualizar ao voltar a ficar visível e parar quando escondida. Trocar Hoje | Ontem DEVE carregar o dia escolhido; a escolha DEVE ser mantida nas atualizações automáticas.
- **FR-017:** Se uma atualização falhar depois de uma carga boa, o painel DEVE manter os números anteriores, avisar "Não foi possível atualizar" com o horário da última atualização e tentar no ciclo seguinte. Se a primeira carga falhar, DEVE mostrar o erro com "Tentar novamente". Uma falha do painel NÃO DEVE afetar o resto da Visão geral.
- **FR-018:** Com a Rotina em pausa geral ativa, o painel DEVE mostrar um aviso curto com o horário do início da pausa.

**Privacidade e permissões**

- **FR-019:** O painel e a consulta que o alimenta DEVEM expor **apenas contagens** (por situação e por hora): nunca nome, foto, identificador de residente, nome de cuidado ou texto de observação (mantém 009 FR-013). Qualquer perfil logado com Cuidados ligado pode lê-lo; a consulta é somente leitura e sem cache (`no-store`).
- **FR-020:** Com Cuidados desligado, ou residentes desligado, ou sem sessão, a consulta DEVE responder da mesma forma que as demais consultas do módulo nessa situação (indisponível ou não autenticado), sem vazar contagem.

**Apresentação**

- **FR-021:** Em largura a partir de 1000 px, os números DEVEM ficar numa coluna à esquerda do gráfico, na mesma faixa; de 768 a 999 px, em uma linha acima do gráfico; abaixo de 768 px, em 2×2 acima do gráfico. Alvos de toque DEVEM ter ao menos 44 px, **exceto as colunas do gráfico**, que ficam abaixo disso em largura (17 colunas não cabem em 44 px sem rolagem) e têm o equivalente por teclado (setas, Home, End) e a soma por situação nos quatro números. Sem rolagem horizontal em 390 px, nem com texto a 200%. *(Emendada em 2026-12-11 pelo usuário: 1000 px = R-009; exceção das colunas = R-012.)*

**Atrasos de ontem (P2)**

- **FR-024 (P2):** Em Hoje, se houver tarefas de ontem ainda em atraso (dentro da janela de registro da 012), o painel DEVE mostrar, junto à etiqueta, o aviso "N de ontem ainda em atraso", que ao ser ativado troca o filtro para Ontem. Sem tarefas assim, NÃO DEVE haver aviso. O aviso NÃO altera os quatro números de Hoje.

**Link para a Rotina (P2)**

- **FR-022 (P2):** "Abrir a Rotina" DEVE abrir `/app/rotina` no dia mostrado no painel. Havendo atraso, DEVE abrir já com o filtro "Atrasados" ativo. A Rotina DEVE aceitar esse dia e esse filtro pela URL e ignorar valores inválidos (abrindo normal).

**Reuso de dados**

- **FR-023:** Esta feature NÃO DEVE gravar dado novo nem exigir migração; as contagens são derivadas das tarefas já guardadas pela Rotina (hora agendada, situação e dia), de modo que os mesmos números possam alimentar relatórios e acompanhamento no futuro.

### Key Entities

- **Resumo de rotinas do dia** (derivado, não gravado): dia, "agora" do servidor, total por situação (feitas, abertas, em atraso, não realizadas), canceladas, pausa ativa (início) e, por hora, as quatro contagens. Sem identificação de residente.
- **Tarefa de rotina** (012, existente): fonte dos números; usa dia, hora agendada e situação exibida.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Numa conferência com 3 pessoas da equipe (ou com o usuário), cada uma responde corretamente "há atraso agora? quantos?" em **até 5 segundos** depois de abrir a Visão geral.
- **SC-002:** Em testes automáticos com tarefas em todas as situações, em ambos os dias, os números do painel são **iguais** aos do resumo da Rotina em 100% dos casos.
- **SC-003:** Os quatro números somam exatamente o total das colunas do gráfico em 100% dos casos de teste, inclusive com tarefas fora de 6h–22h.
- **SC-004:** O painel completo (cartão) ocupa **no máximo cerca de 300 px de altura em 1440 px** e **cerca de 450 px em 390 px**, sem rolagem dentro do cartão.
- **SC-005:** A resposta da consulta não contém nenhum nome, foto, identificador de residente, nome de cuidado ou observação, em 100% dos casos de teste (inclusive para o cuidador).
- **SC-006:** Um atraso novo aparece no painel aberto em **até 70 segundos**, sem recarregar a página.
- **SC-007:** Com Cuidados desligado, o contrato travado da 009 passa **sem nenhuma edição**.
- **SC-008:** Em 390 px, 768 px e 1440 px, não há rolagem horizontal e todos os alvos de toque têm ao menos 44 px, exceto as colunas do gráfico (FR-021, R-012).

## Assumptions

- O painel só aparece com Cuidados e residentes ligados (a Rotina depende dos dois). A decisão vem de `session.modules.care` e do módulo de residentes, como o menu da 012.
- "Hoje" e "Ontem" usam o dia da casa (`America/Sao_Paulo`), como a Rotina.
- O painel de Hoje inclui as tarefas futuras do dia como "Abertas" (a Rotina também as conta pendentes).
- A hora do gráfico é a hora agendada (não a hora em que a tarefa foi concluída).
- As cores seguem as da Rotina (verde, azul, vermelho listrado, cinza), com contraste mínimo de 4,5:1 para o texto dentro das barras; o número "48" e demais usam a fonte de títulos do sistema.
- A tela de Residentes (menu) continua sendo o caminho para localizar um residente; o menu não muda.
- A linha "Residentes ativos" mantém o texto exato da 009 ("Residentes ativos" com o número antes).
- Os atrasos de ontem ainda abertos não entram nos números de Hoje; o tratamento está no Edge Case marcado.
- Produção segue sem Cuidados ligado; esta feature, como as anteriores, vale só no preview até a promoção autorizada.

## Dependencies

- 009: `HomePage.tsx`, `menu.ts`, `session.modules`; o contrato travado da 009 (não editar).
- 012: regras de situação e de janela em `routine.py`, `TaskSync.ensure` (geração sob demanda), resumo `counts` da Rotina e `RoutinePage` (para o link com filtro, P2).
- 010/011: módulo Cuidados e flag `CARE_ENABLED`.
- 004: sessão, perfis e tratamento de sessão expirada.
- 006/008: contagem de residentes ativos e módulo de residentes.
- Protótipo de referência: `.docs/prototipos/visao-geral-rotinas-v3/`.

## References

- `.docs/prototipos/visao-geral-rotinas-v3/index.html` e `prints/`
- `.sdd/specs/009-tela-inicial-menu/spec.md` (FR-012 a FR-016)
- `.sdd/specs/012-rotina-cuidados/` (situações, janela de registro, resumo do dia)
- `backend/app/care/routine.py`, `frontend/src/features/access/HomePage.tsx`, `frontend/src/features/care/routine/RoutinePage.tsx`
- `.planning/memory/dados-reuso.md`, `.planning/memory/estrutura-visual-aprovacao.md`
