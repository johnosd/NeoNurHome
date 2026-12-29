# Feature Specification: Campos complementares de registro

**Feature Branch:** `020-complementos-registro`  
**Created:** 2026-12-23  
**Status:** Convergida

## Context

A revisão do relatório do residente (019, sessão 2 de 2026-12-23) comparou o que a casa registra em papel (`.docs/relatorios/`, não versionado, com dados reais) e o que o relatório deve mostrar com os campos que o sistema já oferece. A maior parte existe nos 10 modelos prontos (010), nas variáveis (015), na medicação (017) e nos materiais (018). Uma parte cabe no catálogo sem código e já foi pré-configurada pelo script `scripts/dev/preconfigure_care_fields.py`, validado só no banco local: as variáveis peso, volume de diurese, calibre da SVD, SVA, dias sem evacuar e episódios de diarreia e de melena, os modelos "Peso" e "Controle de diurese" e a versão 2 de "Eliminações".

Esta feature reúne o que **não** cabe no catálogo e exige desenvolvimento:

1. **Dose aplicada** quando a dose varia (por exemplo, insulina regular conforme glicemia). Hoje o registro da dose copia a dose prescrita, e a quantidade realmente dada só cabe na nota.
2. **Motivo categorizado** de dose não administrada. Hoje é só texto livre, enquanto o cuidado não realizado já tem categorias (012).
3. **Registro profissional** (conselho, número e UF, como o COREN) nas contas da equipe. Hoje a conta tem só nome, usuário e perfil.
4. **Número de prontuário** do residente. Hoje não existe, e o papel da casa tem o campo "Identificação".
5. **Avaliação de enfermagem** datada e repetível, que completa o cadastro com o que falta do papel de admissão: exame físico, medidas, dependência por atividade (0 a 3) e medicações informadas na entrada. As partes 1 a 4 do papel (identificação, histórico, antecedentes e hábitos) já estão na ficha (006).
6. **Plantões configuráveis** (nome, início e fim), para agrupar a Rotina e filtrar o relatório por plantão. Hoje a Rotina agrupa por Manhã, Tarde e Noite fixos.

Tudo isso alimenta o relatório 019, que será retomado depois desta spec: o prontuário vai para o cabeçalho, o registro profissional para a legenda de autores, a dose aplicada e o motivo para a grade e os destaques de medicamentos, e o plantão para o filtro de período.

Valem a regra de reuso de dados (`.planning/memory/dados-reuso.md`: um registro por fato, com autor, instante e cópia do momento, só de anexar), a LGPD (dados de saúde e um dado profissional novo) e a [ADR-012](../../adr/ADR-012-implantacao-isolada-por-instituicao.md): nada fixa nome, marca, fuso, plantões ou numeração de uma casa.

**Portão antes do código:** as telas novas ou alteradas (registro de dose, contas, ficha, avaliação de enfermagem, configuração de plantões e Rotina agrupada) passam por protótipo HTML com dados fictícios, aprovado pelo usuário antes da implementação (memória `mostrar-estrutura-antes`).

## Scope

### Included

- **Dose variável na prescrição** (017): o medicamento pode ser marcado "dose variável", com a regra em texto (por exemplo, "conforme glicemia, ver tabela") e a unidade da dose (por exemplo, "UI"). Nesses medicamentos, o registro "Administrado" exige a **dose aplicada** (número e unidade). Nos demais, nada muda.
- **Motivo de dose não administrada em categorias:** Recusou, Ausente, Em hospital, Dormindo, Retida por orientação, Medicamento em falta e Outro, com nota obrigatória em todos (como a 017 já exige hoje).
- **Registro profissional opcional nas contas** (004): conselho, número e UF (por exemplo, COREN 123456 MG), preenchido pelo gestor, para qualquer perfil.
- **Número de prontuário automático** do residente (006): sequencial por implantação, atribuído na criação, que nunca muda nem se repete. Os residentes existentes recebem número pela ordem de cadastro. É sempre visível, como o nome, e pode ser buscado.
- **Avaliação de enfermagem** no perfil do residente: datada, assinada por quem registra (nome e registro profissional), do tipo "Admissão" (a primeira) ou "Reavaliação". Tem o conteúdo completo do papel de admissão que falta na ficha e as medicações informadas na entrada. Cada reavaliação mostra a anterior para comparar.
- **Plantões configuráveis** pelo gestor em Configurações: nome, início e fim, cobrindo as 24 horas sem sobrepor. A Rotina passa a agrupar por plantão, e o relatório (019) ganha o filtro de plantão.
- Registro de todas as mudanças em Logs, no padrão de cada módulo.

### Out of Scope

- **Pendências e passagem de plantão** (anotação de fim de plantão para o seguinte). Os plantões desta entrega só agrupam e filtram.
- Abertura e fechamento do plantão por pessoa, escala da equipe, ponto ou troca de turno.
- Cálculo da dose pela glicemia (tabela de escala móvel), alerta de dose fora da regra e dupla checagem: a regra fica em texto e a dose aplicada é informada.
- Validar o registro profissional no conselho, exigir o registro para algum perfil, ou assinatura digital.
- Numeração de prontuário digitada ou editada pela casa, prefixos e importação de numeração externa.
- Escalas clínicas pontuadas (Braden, Morse, Katz, Lawton, MEEM) e plano de cuidados gerado pela avaliação.
- Transformar as "medicações informadas na entrada" em prescrições (017) automaticamente.
- Mudanças no relatório 019 além de receber estes dados: a 019 será revista depois desta spec.
- Mudanças nos modelos e variáveis já pré-configurados pelo catálogo.

## Clarifications

### Sessão 2026-12-23

- Q: Quais campos que exigem desenvolvimento entram? → A: Dose aplicada, motivo de dose não dada, registro profissional (COREN) e número de prontuário. A avaliação de admissão também, como complemento do cadastro do residente com o que falta. O plantão entra como configuração simples de horários (início e fim), "sem muito código".
- Q: Como a avaliação de admissão entra no cadastro? → A: Avaliação de enfermagem datada e repetível: a primeira é a de admissão, e depois vêm as reavaliações comparadas à anterior.
- Q: Para que servem os plantões nesta entrega? → A: Agrupar a Rotina por plantão e filtrar o relatório por plantão. Pendências para o próximo plantão ficam fora.
- Q: Quando o registro da dose pede a quantidade dada? → A: Só em medicamento marcado "dose variável" na prescrição. Nos demais segue a dose prescrita.
- Q: Como é o registro profissional na conta? → A: Conselho, número e UF, opcional, em qualquer conta, preenchido pelo gestor.
- Q: Quais motivos de dose não administrada? → A: Os mesmos do cuidado não realizado (Recusou, Ausente, Em hospital, Dormindo, Outro) e mais "Retida por orientação" e "Medicamento em falta". Nota obrigatória em "Outro" e "Retida" (revista na aprovação do protótipo: nota obrigatória em todos).
- Q: Como é o número de prontuário? → A: Automático e sequencial por implantação, nunca muda. Os residentes existentes são numerados pela data de cadastro. Sempre visível.
- Q: Quem registra e quem vê a avaliação de enfermagem? → A: Enfermeiro e gestor registram e corrigem. O cuidador vê conforme "Perfis de acesso" (006).
- Q: O que entra na avaliação? → A: Tudo o que falta do papel de admissão (exame físico completo, medidas, dependência por atividade) mais as medicações informadas na entrada, com as opções do papel.
- Q (revisão do protótipo): Quem registra a insulina subcutânea? → A: Quem a 017 já permite para a via (a subcutânea não está entre as do cuidador). A 020 não muda as vias.
- Q (revisão do protótipo): Em que ordem as avaliações aparecem? → A: Da mais recente para a mais antiga, com a Admissão por último.
- Q (aprovação do protótipo, 2026-12-27): A nota da dose não administrada fica opcional fora de "Retida" e "Outro"? → A: Não. Continua obrigatória em todos os motivos, como na 017.
- Q (aprovação do protótipo, 2026-12-27): Onde ficam as tarefas de 00:00 até o início do primeiro plantão? → A: No grupo do plantão noturno do dia anterior ("Noturno de DD/MM · até HH:MM"), no topo da Rotina do dia, porque o plantão pertence ao dia em que começa.
- Q (aprovação do protótipo, 2026-12-27): Como o gestor edita o registro profissional? → A: Pela ação "Registro profissional" no menu "Ações" da conta, como no protótipo. O protótipo `.docs/prototipos/complementos-registro/` foi aprovado pelo usuário em 2026-12-27.

## User Scenarios & Testing

### User Story 1 - Dose aplicada e motivo da dose não dada (Priority: P1)

A enfermeira cadastra a insulina regular da Dona Cida como "dose variável", com a regra "conforme glicemia, ver tabela da prescrição" e a unidade "UI". Às 07h, a glicemia dá 210 e a enfermeira registra "Administrado, 4 UI" (a via subcutânea não está entre as que o cuidador registra, pela regra da 017). À noite, outra dose não é dada porque a residente está no hospital: o registro pede o motivo "Em hospital".

**Independent Test:** Só com esta história, um medicamento de dose variável exige a dose aplicada no registro, e toda dose não administrada exige um motivo da lista. Ambos aparecem na Rotina, no histórico de doses e nos Logs.

**Acceptance Scenarios:**

1. **Given** um medicamento marcado "dose variável" com unidade "UI", **When** quem pode registrar aquela via (017) registra "Administrado", **Then** o sistema exige a dose aplicada (número maior que zero) e grava "4 UI" junto com a cópia da prescrição.
2. **Given** um medicamento de dose fixa, **When** se registra "Administrado", **Then** o registro é igual ao de hoje, sem passo a mais.
3. **Given** qualquer dose, **When** se registra "Não administrado", **Then** o sistema exige um motivo da lista e a nota, como a 017 já exige.
4. **Given** uma dose registrada com dose aplicada ou motivo, **When** é corrigida, **Then** o registro anterior fica guardado, a correção traz o valor novo e a nota mostra o anterior.
5. **Given** uma dose "se necessário" de um medicamento de dose variável, **When** é registrada, **Then** também exige a dose aplicada.
6. **Given** doses registradas antes desta feature, **When** são exibidas, **Then** aparecem como antes, com "motivo não informado (registro anterior)" quando não houver categoria.
7. **Given** a prescrição de um medicamento já em uso, **When** a enfermeira o marca como "dose variável", **Then** a mudança vale das próximas doses em diante e fica no histórico do medicamento.

### User Story 2 - Prontuário do residente e registro profissional da equipe (Priority: P1)

O gestor abre a lista de residentes e vê o número de prontuário de cada um. Busca "17" e acha o residente 17. Em Contas, ele completa "COREN 123456 MG" na conta da enfermeira Ana Lima.

**Independent Test:** Cada residente tem um número único, que nunca muda e é visível a todos os perfis. Cada conta pode ter o registro profissional, e o nome com o registro aparece onde a autoria é exibida.

**Acceptance Scenarios:**

1. **Given** residentes já cadastrados, **When** a feature é ligada, **Then** cada um recebe um número sequencial pela ordem de cadastro, sem lacuna e sem repetição.
2. **Given** um residente novo, **When** é criado, **Then** recebe o próximo número, inclusive com duas criações ao mesmo tempo, e o número nunca é reutilizado, nem de residente arquivado.
3. **Given** a lista, o perfil e a busca de residentes, **When** abertos por qualquer perfil, **Then** o número aparece e a busca o encontra.
4. **Given** a conta de uma enfermeira, **When** o gestor informa conselho, número e UF, **Then** o registro é salvo, aparece em Contas e fica no Log de acesso.
5. **Given** uma conta sem registro profissional, **When** a autoria é exibida, **Then** aparece só o nome, sem espaço vazio.
6. **Given** um conselho, número ou UF inválido, **When** o gestor salva, **Then** o sistema recusa com mensagem clara.

### User Story 3 - Avaliação de enfermagem da admissão e reavaliações (Priority: P2)

Na entrada do Seu Joaquim, a enfermeira registra a avaliação de admissão: sinais vitais e medidas, estado nutricional, consciência, comunicação, cabeça e pescoço, pele (sem lesões), cardiovascular, respiratório, gastrointestinal com a dieta, geniturinário (fralda), locomotor, a dependência por atividade e as três medicações que a família informou. Dois meses depois, faz uma reavaliação, vê a anterior ao lado e muda só o que mudou.

**Independent Test:** Enfermeiro e gestor registram uma avaliação datada e assinada no perfil do residente. As reavaliações mostram a anterior para comparar, as correções guardam o anterior, e o cuidador vê ou não conforme os Perfis de acesso.

**Acceptance Scenarios:**

1. **Given** um residente sem avaliação, **When** a enfermeira registra a primeira, **Then** ela é do tipo "Admissão", com a data da avaliação, o nome e o registro profissional de quem registrou.
2. **Given** um residente com avaliação, **When** a enfermeira cria outra, **Then** ela é do tipo "Reavaliação", começa com os valores da anterior visíveis para comparar, e as diferenças ficam marcadas.
3. **Given** a avaliação aberta, **When** a enfermeira preenche, **Then** encontra todos os grupos e opções do papel de admissão (ver FR-018), e nenhum campo é obrigatório além da data.
4. **Given** uma avaliação salva, **When** é corrigida, **Then** a versão anterior fica guardada e aparece no histórico e em Logs.
5. **Given** o perfil cuidador, **When** abre o perfil do residente, **Then** vê ou não as avaliações conforme "Perfis de acesso", e nunca as cria nem as corrige (o servidor recusa).
6. **Given** a avaliação com peso, altura, pressão, frequências, pulso e temperatura, **When** é salva, **Then** esses valores ficam disponíveis para relatórios pela mesma leitura das medições (015), com a data da avaliação.
7. **Given** as medicações informadas na entrada, **When** são registradas, **Then** ficam como informação da avaliação (nome, dose, horário ou frequência, observação) e não viram prescrição.

### User Story 4 - Plantões configuráveis (Priority: P2)

O gestor define dois plantões, Diurno (07:00–19:00) e Noturno (19:00–07:00). A Rotina passa a mostrar as tarefas agrupadas nesses dois blocos, e no relatório a enfermeira escolhe "Noturno de ontem".

**Independent Test:** Com os plantões configurados, a Rotina agrupa por eles e o relatório filtra por plantão. Sem configuração, tudo fica exatamente como hoje.

**Acceptance Scenarios:**

1. **Given** Configurações, **When** o gestor cria os plantões, **Then** o sistema aceita de 1 a 4 plantões, com nome, início e fim, cobrindo as 24 horas sem sobreposição, e um plantão pode virar a meia-noite.
2. **Given** plantões configurados, **When** a Rotina abre (celular e PC), **Then** as tarefas aparecem agrupadas pelos plantões, na ordem do dia.
3. **Given** nenhum plantão configurado, **When** a Rotina abre, **Then** ela fica exatamente como hoje (Manhã, Tarde e Noite).
4. **Given** um plantão que vira a meia-noite (19:00–07:00), **When** se filtra o "Noturno de 22/12", **Then** entram as tarefas previstas de 22/12 às 19:00 até 23/12 às 06:59.
5. **Given** plantões alterados depois de usados, **When** a Rotina e o relatório abrem, **Then** a nova configuração vale para todos os dias exibidos, e a mudança fica em Logs.
6. **Given** o perfil enfermeiro ou cuidador, **When** abre Configurações ou chama a rota de plantões, **Then** não vê a configuração e o servidor recusa a mudança.

### Edge Cases

- **Dose variável com valor absurdo:** a dose aplicada aceita número positivo com até 2 casas decimais, até um limite técnico definido no plano. Não há validação clínica nem alerta nesta entrega.
- **Unidade da dose variável:** é a definida na prescrição; o registro não troca a unidade.
- **Medicamento deixa de ser dose variável:** os registros antigos mantêm a dose aplicada; os novos voltam à dose prescrita.
- **Motivo "Medicamento em falta":** só registra; não dispara compra nem aviso.
- **Prontuário em residente arquivado e reativado:** mantém o mesmo número.
- **Numeração inicial:** começa em 1 em cada implantação (ADR-012); a ordem dos existentes é a data de criação e, no empate, o identificador.
- **Registro profissional removido da conta:** os registros já feitos mantêm a cópia do momento (como o nome), e os novos saem sem ele.
- **Avaliação com data no passado:** permitida (por exemplo, para transcrever a admissão em papel), nunca no futuro. A mais antiga é a "Admissão".
- **Avaliação de residente arquivado:** pode ser lida; nenhuma nova é criada.
- **Muitos campos marcados e textos longos na avaliação:** a tela e o relatório quebram linha sem cortar.
- **Plantões que não cobrem 24 h ou se sobrepõem:** o gestor não consegue salvar e vê onde está a falha.
- **Fuso e virada de dia:** os horários dos plantões são do fuso da casa. A virada do horário de verão, se voltar a existir, segue a regra de hora local da 011.
- **Correção concorrente:** as correções de dose, conta, avaliação e plantões usam a versão otimista e o `requestId` do projeto, como as features anteriores.
- **Texto a 200% e 390 px:** as telas novas funcionam sem perda de conteúdo, com alvos de 44 px.

## Requirements

### Functional Requirements

**Dose aplicada e motivo (017)**

- **FR-001:** O medicamento DEVE poder ser marcado "dose variável" por quem cadastra medicamentos (gestor e enfermeiro), com a regra em texto (obrigatória, até 500 caracteres) e a unidade da dose (obrigatória, até 20 caracteres).
- **FR-002:** No medicamento de dose variável, o registro "Administrado" (de horário ou "se necessário") DEVE exigir a dose aplicada (número positivo, até 2 casas) e DEVE gravá-la com a unidade e a cópia da prescrição do momento. No medicamento de dose fixa, o registro NÃO DEVE mudar.
- **FR-003:** Todo registro "Não administrado" DEVE exigir um motivo entre Recusou, Ausente, Em hospital, Dormindo, Retida por orientação, Medicamento em falta e Outro. A nota DEVE continuar obrigatória em todos os motivos, como na 017 (sem mudar a regra nem o banco).
- **FR-004:** A correção de uma dose DEVE seguir a regra da 017 (substitui sem apagar) e incluir a dose aplicada e o motivo. A Rotina, o histórico de doses, a grade da 017 e os Logs DEVEM mostrar a dose aplicada e o motivo.
- **FR-005:** Registros anteriores a esta feature NÃO DEVEM ser alterados; sem categoria, o motivo aparece como "não informado (registro anterior)".
- **FR-006:** As mudanças DEVEM ser aditivas para os contratos travados da 017: os campos novos são opcionais na resposta quando ausentes, e nenhum comportamento existente muda para dose fixa.

**Registro profissional (004)**

- **FR-007:** A conta DEVE poder ter um registro profissional opcional: conselho (lista fechada, por exemplo COREN, CRM, CRN, CREFITO, CRP, CRESS, e "Outro" com sigla), número (até 20 caracteres, letras, números e hífen) e UF (sigla válida). Só o gestor edita.
- **FR-008:** Cada mudança do registro profissional DEVE ficar no Log de acesso com antes e depois.
- **FR-009:** Os registros novos de cuidado, dose, material e avaliação DEVEM guardar a cópia do registro profissional do autor no momento, como já guardam o nome, para uso no relatório e na avaliação.

**Prontuário (006)**

- **FR-010:** Cada residente DEVE ter um número de prontuário inteiro, sequencial por implantação, atribuído na criação, único, que nunca muda e nunca é reutilizado.
- **FR-011:** Os residentes existentes DEVEM receber número pela ordem de criação (no empate, pelo identificador), na migração, sem lacunas.
- **FR-012:** O número DEVE ser sempre visível a todos os perfis (como o nome e a foto), aparecer na lista, no perfil e na busca (por número exato), e NÃO DEVE ser editável.

**Avaliação de enfermagem (006)**

- **FR-013:** O perfil do residente DEVE mostrar as avaliações de enfermagem da mais recente para a mais antiga (a Admissão por último), com tipo ("Admissão" para a mais antiga e "Reavaliação" para as demais), data da avaliação, autor e registro profissional.
- **FR-014:** Só enfermeiro e gestor DEVEM criar e corrigir avaliações; o servidor DEVE recusar o cuidador antes de ler o corpo.
- **FR-015:** A visibilidade das avaliações para enfermeiro e cuidador DEVE ser configurável em "Perfis de acesso" (006) como um item de saúde, nascendo visível como os demais itens de saúde. Uma avaliação oculta NUNCA DEVE sair do servidor.
- **FR-016:** A data da avaliação DEVE ser obrigatória e nunca futura; todos os outros campos DEVEM ser opcionais.
- **FR-017:** A correção DEVE guardar a versão anterior (só de anexar) e aparecer no histórico da avaliação e em Logs.
- **FR-018:** A avaliação DEVE ter os grupos do papel de admissão, com as opções do papel:
  - **Sinais vitais e medidas:** peso (kg), altura (m), FR (ipm), PA (sistólica e diastólica, mmHg), FC (bpm), pulso (bpm), temperatura (°C).
  - **Estado nutricional:** Normal, Desnutrido, Emagrecido, Obeso; observação.
  - **Nível de consciência:** Lúcido/orientado, Sonolento, Torporoso, Confuso; observação.
  - **Comunicação (fala):** Normal, Arrastada, Balbuciada, Afasia.
  - **Cabeça e pescoço:** crânio (Íntegro; Abaulamentos com descrição), couro cabeludo (Normal, Com sujidade, Pediculose, Outros), olhos (acuidade preservada ou diminuída, D/E, outros), pupilas (Isocóricas, Anisocórica, Miose D/E, Midríase D/E), nariz (Normal, Desvio de septo, Obstrução), boca (Íntegra, Gengivite, Aftas, Sialorreia, Halitose), língua (Normal, Saburrosa), mucosa oral (Hidratada, Desidratada), pescoço (Normal, Linfonodos com descrição), ouvido (pavilhão simétrico ou assimétrico; acuidade preservada ou diminuída, D/E; outros).
  - **Pele:** Corada/Hipocorada, Hidratada/Desidratada, Ictérica/Anictérica, Cianótica/Acianótica, Equimoses, Máculas, Pápulas, Vesículas, Bolhas, Nódulos, Lacerações, Fissuras, Cicatrizes; observação; úlcera por pressão (local e grau); curativos (descrição, região, aspecto e tipo).
  - **Cardiovascular:** BRNF 2T, com sopro (descrição), ictus palpável ou não, perfusão periférica boa ou diminuída (onde), pulso (Presente, Rítmico, Arrítmico, Cheio, Filiforme, Diminuído, Ausente).
  - **Respiratório:** MV+ ou MV− (onde), expansibilidade boa ou diminuída, padrão (Eupneico, Bradipneico, Taquipneico, Dispneico), tosse (Seca, Produtiva), roncos, estertores e sibilos (onde).
  - **Gastrointestinal:** abdome (Plano, Escavado, Flácido, Globoso, Distendido, Tenso), RHA (presentes, aumentados, diminuídos, ausentes), hérnia (onde), percussão (Timpânico, Maciço), dor (Indolor, Doloroso), dieta (ABVO, APVO, SNE, SNG), evacuações (Normais, Diarreia, Melena, Constipação, Outros).
  - **Geniturinário:** Micção espontânea, Urgência, Incontinência, Noctúria, Disúria, Oligúria, Anúria, Hematúria, Piúria, Polaciúria, Fraldas, SVA, SVD (data de passagem); observação.
  - **Locomotor:** MMSS e MMII, cada um com força preservada ou diminuída, paresia, parestesia, plegia, edema e amputação (com descrição); observação.
  - **Dependência por atividade (0 a 3):** comer/beber, banho, vestir-se, subir escadas, deambular, mobilidade na cama, com a legenda 0 = independente, 1 = aparelho, 2 = ajuda de pessoas, 3 = dependente, sem soma.
  - **Medicações informadas na entrada:** lista de nome, dose, horário ou frequência e observação.
  - **Observações gerais.**
- **FR-019:** Ao criar uma reavaliação, a tela DEVE mostrar a avaliação anterior para comparação e marcar os campos que mudaram. Nada é copiado sem a confirmação de quem registra.
- **FR-020:** Peso, altura, PA, FC, FR, pulso e temperatura da avaliação DEVEM ficar disponíveis para relatórios pela mesma leitura das medições (015), com a data da avaliação e a origem "avaliação de enfermagem". A forma é decisão do plano.

**Plantões**

- **FR-021:** O gestor DEVE poder configurar de 1 a 4 plantões em Configurações, cada um com nome (até 30 caracteres, único) e horário de início e fim no fuso da casa, cobrindo as 24 horas sem sobreposição. Um plantão PODE virar a meia-noite. O servidor DEVE recusar a configuração inválida, dizendo onde está a falha.
- **FR-022:** Com plantões configurados, a Rotina (PC e celular) DEVE agrupar as tarefas pelos plantões, pela hora prevista. Sem configuração, a Rotina DEVE ficar exatamente como hoje.
- **FR-023:** Um plantão que vira a meia-noite pertence ao dia em que começa: as tarefas previstas depois da meia-noite, até o fim dele, contam no plantão do dia anterior para o filtro do relatório.
- **FR-024:** O relatório (019) DEVE poder filtrar por um plantão de um dia. A tela desse filtro é definida na revisão da 019.
- **FR-025:** Cada mudança dos plantões DEVE ficar em Logs, e a configuração vigente vale para todos os dias exibidos (sem histórico por dia nesta entrega).

**Geral**

- **FR-026:** Cada parte DEVE ser ligável junto com o módulo a que pertence (medicação, residentes, cuidados), sem quebrar os contratos travados das features 004, 006, 009, 012 e 017. Com o módulo desligado, as telas ficam como hoje.
- **FR-027:** Nenhuma tela ou regra DEVE fixar nome, plantões, numeração ou fuso de uma casa (ADR-012).

### Key Entities

- **Medicamento com dose variável:** o medicamento da 017 com a marca, a regra em texto e a unidade.
- **Registro de dose:** ganha a dose aplicada (quando variável) e o motivo categorizado (quando não administrada).
- **Registro profissional:** conselho, número e UF de uma conta; copiado nos registros que a pessoa faz.
- **Número de prontuário:** o inteiro sequencial e imutável do residente.
- **Avaliação de enfermagem:** a avaliação datada de um residente, do tipo admissão ou reavaliação, com os grupos do FR-018, o autor e o registro profissional, e as versões anteriores (só de anexar).
- **Medicação informada na entrada:** um item da avaliação (nome, dose, horário ou frequência, observação), não uma prescrição.
- **Plantão:** nome, início e fim; o conjunto cobre as 24 horas da casa.

## Success Criteria

### Measurable Outcomes

- **SC-001:** Registrar uma dose de medicamento de dose variável leva no máximo um passo a mais que hoje (informar a dose), em 390 px.
- **SC-002:** 100% das doses "não administrado" registradas depois da feature têm motivo da lista, e nenhuma dose de medicamento variável "administrado" fica sem dose aplicada (verificado em teste).
- **SC-003:** Nenhum número de prontuário se repete nem muda, inclusive com criações simultâneas e residentes arquivados (verificado em teste).
- **SC-004:** Uma avaliação de admissão completa pode ser registrada em até 15 minutos por uma enfermeira em PC ou tablet, e uma reavaliação sem mudanças em até 3 minutos.
- **SC-005:** O cuidador nunca recebe do servidor uma avaliação oculta pelos Perfis de acesso, nem consegue criá-la ou corrigi-la (verificado em teste).
- **SC-006:** Com plantões configurados, 100% das tarefas da Rotina caem em exatamente um plantão, inclusive na virada da meia-noite. Sem configuração, a Rotina é idêntica à atual (verificado por captura).
- **SC-007:** Os contratos travados das features 004, 006, 009, 012 e 017 continuam passando sem edição.
- **SC-008:** As telas novas são verificadas em 390 e 1440 px, com texto a 200% e alvos de 44 px.

## Assumptions

- A pré-configuração pelo catálogo (peso, diurese, SVD, SVA, contagens de fezes) já cobre o que não exige código. Ela foi validada só no banco local; aplicar na prévia exige autorização do usuário e uma conta de gestor de lá.
- Plantão é uma **configuração de horários**, não um registro de trabalho. Passagem de plantão com pendências fica para outra entrega.
- O registro profissional não é verificado no conselho. Quem preenche é o gestor, e a casa responde pelo dado.
- A avaliação de enfermagem completa o cadastro sem mudar os itens existentes da ficha (partes 1 a 4 do papel). As opções seguem o papel atual da casa; a redação final sai no protótipo.
- A avaliação é **privativa de enfermeiro e gestor** no registro, seguindo a ideia de que o exame físico é atividade de enfermagem (COFEN). O gestor registra porque, na casa, o gestor pode ser o enfermeiro responsável.
- O número de prontuário é um identificador interno de cada implantação, não um número oficial.
- As medidas da avaliação entram nas séries das variáveis para não haver duas fontes de peso e pressão (regra de reuso de dados).
- O relatório 019 será revisto depois desta spec para usar prontuário, registro profissional, dose aplicada, motivo e plantão.
- A produção continua sem as features 006 a 018 e sem as migrações `0002` a `0009`. Esta feature soma migrações que também precisam de autorização na prévia e na produção.

## Dependencies

- 004 (contas e Log de acesso), 006 (ficha, Perfis de acesso, histórico), 008 (perfil no celular), 009 (Configurações e Logs), 011 e 012 (horários, Rotina e grupos), 015 (variáveis e leitura das medições) e 017 (medicação, registro e correção de dose).
- ADR-010 (perfis), ADR-012 (implantação isolada e configuração por casa).
- Protótipo HTML aprovado das telas novas e alteradas antes do código.
- Migrações novas: autorização do usuário no banco da prévia antes do push para `main`, e na produção antes da promoção.

## References

- `.docs/relatorios/` (não versionado; dados reais): folha mensal, cuidados diários, checklist de medicação e ficha de admissão (papel e digitalizada).
- `.sdd/specs/019-historico-pdf-residente/spec.md` (sessão 2) e o protótipo `.docs/prototipos/relatorio-residente/`.
- `scripts/dev/preconfigure_care_fields.py`: a pré-configuração pelo catálogo.
- Res. COFEN 736/2024 (processo de enfermagem) e 754/2024 (registro eletrônico).
- RDC 502/2021 (plano individual de atenção à saúde do residente).
