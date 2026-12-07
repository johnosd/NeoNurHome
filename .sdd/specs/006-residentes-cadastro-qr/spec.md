# Feature Specification: Residentes — cadastro completo, foto privada, lista e busca, tela do residente e QR

**Feature Branch:** `006-residentes-cadastro-qr`  
**Created:** 2026-12-07  
**Status:** Especificada

## Context

O acesso da equipe (feature 004) está em produção, mas depois do login a equipe só encontra a mensagem "Os módulos de cuidado dos residentes ainda não estão disponíveis". O produto contratado gira em torno do **residente**: ficha de cuidados, fraldas, medicação e PDF apontam todos para um residente cadastrado. Esta feature entrega a base dele: cadastrar, consultar, buscar, identificar por foto e abrir a tela dele por **QR**.

O cadastro segue o wireframe `#resident-new` (arquivo `.docs/design-system/wireframes/wireframes-casa-belotti.html`, título "Wireframes V6"), que é mais amplo do que o "cadastro básico" do termo de escopo v1.1 (§2). Por decisão do usuário em 2026-12-07 ("o cadastro do wireframe é o mais completo, devemos seguir"), as cinco seções entram: dados pessoais, saúde, responsáveis, admissão e contrato, pertences e anexos. Só o **nome** é obrigatório.

Como o cadastro inclui CPF, RG, informação de saúde, mensalidade e documentos digitalizados, a visibilidade desses dados é controlada pelo gestor, por perfil e por campo (decisão do usuário nesta entrevista).

**Restrição de uso:** a feature é desenvolvida, testada e publicada com **dados fictícios**. Cadastrar residentes reais só depois de o backup de arquivos estar definido (ADR-011 §7) e a senha mínima de 6 caracteres ser revisada (ADR-010); a feature só se considera concluída quando esse gate estiver documentado, não quando ele for cumprido.

## Scope

### Included

- Cadastro, edição, consulta e arquivamento de residentes, com as cinco seções do wireframe e seus campos (FR-002 a FR-009).
- Foto de identificação do residente, tirada ou escolhida pelo celular, guardada de forma privada (FR-010 a FR-012).
- Anexos por residente: contratos de admissão, fotos de entrada e documentos digitalizados, e o inventário de pertences (FR-013 a FR-015).
- Lista de residentes com busca por nome e filtro de arquivados (FR-016 a FR-018).
- Tela do residente (perfil completo, somente leitura para quem não edita) (FR-019).
- QR por residente: ver, baixar e imprimir a etiqueta; abertura da tela do residente pelo QR com retorno após o login (FR-020 a FR-024).
- Visibilidade por campo e por perfil, configurada pelo gestor, com campos ocultos mostrados como `***********` (FR-025 a FR-031).
- Histórico de alterações do cadastro, com valores anteriores preservados (FR-032 a FR-034).
- Bloqueio de CPF repetido e aviso de edição simultânea (FR-035 a FR-037).
- Entrada "Residentes" na área interna.
- Testes, evidências, documentação e backlog.

### Out of Scope

- Ficha de cuidados por plantão, fraldas, medicação (resumo e checagem), histórico assistencial, painel e PDF: são as features seguintes.
- Regras de edição por campo e por perfil além das descritas aqui (a matriz completa de permissões ainda não existe); por ora o cuidador é somente leitura.
- Exclusão definitiva de residente: só existe arquivar e reativar.
- Consulta automática de CEP ou de qualquer serviço externo, importação em lote, leitura de documento por OCR e migração de papel ou planilha.
- Impressão de QR em lote, pulseiras, leitores, NFC e aplicativo de leitura próprio. O QR é lido pela câmera do celular.
- Cobrança, boleto, controle financeiro, reajuste ou histórico de mensalidade: a mensalidade é apenas um dado do cadastro.
- Portal ou acesso de familiares e responsáveis.
- Rascunho persistente entre sessões: o que não foi salvo não é guardado.
- Publicar com residentes reais, criar contas reais ou alterar a infraestrutura de nuvem (instância do banco, retenção, backup): decisão posterior do usuário.
- Mudar o fluxo de login, a sessão ou a API de acesso da feature 004, além de acrescentar o que esta feature precisa (perfil e retorno por QR).

## Clarifications

### Sessão 2026-12-07

Respostas do usuário antes da entrevista formal (a partir do diagnóstico `.docs/roadmap-2026-12-07.md`):

- Q: Quais campos formam o cadastro e a foto é obrigatória? → A: Todos os campos do wireframe `#resident-new`; seguir o cadastro mais completo. Só o nome é obrigatório (como no wireframe).
- Q: Quem cadastra? → A: Gestor e enfermeiro.
- Q: O cuidador vê a lista de residentes? → A: Sim. Por ora vê tudo, sujeito ao controle de visibilidade abaixo.
- Q: Quem gera e imprime o QR? → A: Todos os perfis.
- Q: O banco precisa evoluir? → A: Não; segue `db-f1-micro`.

Entrevista da especificação:

- Q: Residentes reais já na publicação? → A: Não. Só dados fictícios até o backup de arquivos ser definido e a senha mínima ser revisada. (Resolve também a dúvida sobre o `db-f1-micro`: ele serve para a fase fictícia.)
- Q: O que acontece quando o residente sai da casa? → A: Arquiva-se, sem apagar. O cadastro some da lista padrão, aparece por filtro e pode ser reativado. Quem arquiva: gestor e enfermeiro.
- Q: Nível de rastro das alterações? → A: Registro de cada alteração, com quem, quando, quais campos mudaram e o valor anterior preservado.
- Q: O que se imprime do QR? → A: Etiqueta com QR, nome do residente e nome da casa, mais o download da imagem do QR. Sem foto nem dado sensível na etiqueta.
- Q: Edição simultânea? → A: Detectar e avisar; nada é sobrescrito em silêncio.
- Q: CPF repetido? → A: Bloquear.
- Q: O que acontece ao remover um anexo? → A: Aparece um alerta de confirmação e, confirmado, o arquivo é apagado de vez. Vale para contratos de admissão, fotos de entrada e documentos digitalizados (todos arquivos no armazenamento privado).
- Q: O cuidador vê tudo? → A: O **gestor decide por campo e por perfil o que fica oculto**. O campo oculto aparece como `***********`. Para o cuidador, já nascem ocultos: CPF, RG, mensalidade vigente, dia de pagamento, vigência da mensalidade, contratos de admissão e documentos digitalizados.
- Q: A configuração vale para quais perfis? → A: Cuidador e enfermeiro, definida por perfil. O gestor sempre vê tudo.
- Q: O cuidador edita algo? → A: Não. Só leitura: vê o cadastro na mesma tela do formulário, sem salvar. Cadastrar e editar é de gestor e enfermeiro.
- Q: Com que visibilidade o enfermeiro começa? → A: Igual ao cuidador (mesmos itens ocultos); o gestor pode alterar depois. Substitui a premissa anterior de que o enfermeiro nasceria vendo tudo. Consequência pela regra de campo oculto bloqueado (FR-029): até o gestor liberar, o enfermeiro cadastra e edita o residente, mas só o gestor preenche, lê e anexa os itens ocultos.
- Q: Como tratar o wireframe? → A: Seguir fielmente; se for preciso mudar algo, pedir permissão antes. Com essa regra, a spec foi conferida contra o wireframe em 2026-12-07: o que era invenção da spec foi trocado pelo comportamento do wireframe (limite de 20 arquivos por seção, validação de CPF por 11 dígitos, um só botão "Salvar cadastro", cartões da lista), e o que continua diferente está em "Divergências do wireframe".
- Q: Autoriza D1, D2, D3 e D7, e ocultar o CPF vale para o CPF dos responsáveis? → A: "Pode seguir" (2026-12-07): autorizadas, e a regra de CPF vale para residente e responsáveis. A conferência de dígitos verificadores do CPF não foi pedida e fica fora (comportamento do wireframe).

- Q: O que fazer com a ficha de admissão que o cliente enviou (`.docs/brainstorm/cadastro/FICHA DE ADMISSÃO IDOSO.docx`)? → A: Atender já o que for simples (campos de texto e escolha das seções 1–4) e deixar no backlog o exame físico admissional, a escala de dependência por atividade, o COREN e as medicações em uso. Análise em `.docs/brainstorm/cadastro/analise-ficha-admissao.md`.

- Q: A ficha de admissão em papel continua? → A: Não; o sistema vai substituí-la (2026-12-07).
- Q: Quem vê diagnóstico e antecedentes? → A: Todos os perfis (padrão visível; o gestor pode ocultar depois).
- Q: (depois do teste local do usuário) Quais validações de campo incluir? → A: Datas coerentes, telefone, máscaras ao digitar, nome e UF (2026-12-07); a busca do endereço pelo CEP vai para o backlog. Regras: nome do residente e do responsável com nome e sobrenome, só letras, espaço, apóstrofo, hífen e ponto; nascimento e entrada não ficam no futuro nem há mais de 120 anos, entrada não antes do nascimento (só comparado quando o perfil vê as duas datas), vigência da mensalidade até 1 ano à frente; telefone com DDD (fixo 10 dígitos começando de 2 a 5, celular 11 começando com 9), guardado só com dígitos; UF numa lista com as 27 siglas; máscaras de CPF, CEP, telefone e mensalidade (R$) enquanto digita. Vale na tela e no servidor (D13).
- Q: Conferir os dígitos verificadores do CPF? → Implementado junto das validações acima porque a resposta anterior ao usuário afirmou, por engano, que já existia; explicado ao usuário (antes só 11 dígitos, como no wireframe) → A: "pode manter" (2026-12-07). D14 autorizada.

- Q: Aprova o protótipo HTML (moldura da 004 com "Residentes", campo oculto, filtro e arquivar, avisos, alerta de remoção, histórico, visibilidade dos campos, cartões de documento, lista de fotos, campos da ficha)? E nome/foto sempre visíveis e módulo desligado em produção? → A: Sim ("ótimo", "siga", 2026-12-07). D4, D5, D6, D8 e D9 aprovadas no protótipo; decisão D-001 confirmada.

## Divergências do wireframe (exigem permissão do usuário)

Nenhuma pode ser implementada sem permissão expressa. A coluna "Situação" distingue o que o usuário já decidiu como comportamento (falta aprovar o desenho na maquete) do que ainda não foi decidido.

| ID | No wireframe | Proposta desta spec | Situação |
| --- | --- | --- | --- |
| D1 | Perfil e menu têm itens de módulos futuros: abas Cuidados, Medicação, Materiais e Histórico; atalhos de rotina de cuidados, medicação, fralda, histórico e PDF; "Últimos registros" | Não mostrar até cada módulo existir; no "Acesso rápido" fica só o QR | **Autorizada** em 2026-12-07 |
| D2 | Tela de QR tem o bloco demonstrativo "Acesso pelo QR" com botões "Simular leitura com login" e "Abrir destino na sessão atual", e não tem imprimir nem baixar | Manter o layout, retirar botões e textos de demonstração e acrescentar "Imprimir etiqueta" e "Baixar QR" | **Autorizada** em 2026-12-07 |
| D3 | Textos de demonstração ("Cadastros demonstrativos…", "Demonstração: cadastro, rascunho e arquivos…") | Retirar | **Autorizada** em 2026-12-07 |
| D4 | Todos os perfis veem "Cadastrar residente" e "Editar cadastro" | Esconder do cuidador (somente leitura) | **Aprovada** no protótipo em 2026-12-07 |
| D5 | Não há campos ocultos nem tela para configurá-los (só uma "matriz de revisão" em Equipe e acesso) | Campos `***********` e configuração do gestor em Equipe e acesso | **Aprovada** no protótipo em 2026-12-07 |
| D6 | Não há arquivar, reativar nem filtro de arquivados | Ação no perfil e filtro junto da busca | **Aprovada** no protótipo em 2026-12-07 |
| D7 | Não há histórico de alterações do cadastro (a aba "Histórico" é de cuidados) | Seção recolhível ao fim de "Cadastro do residente" | **Autorizada** em 2026-12-07 |
| D8 | Não há alerta antes de remover anexo, nem avisos de CPF repetido ou de edição simultânea | Alerta de confirmação e avisos no padrão de erro do formulário | **Aprovada** no protótipo em 2026-12-07 |
| D10 | Anexos em lista (miniatura de 92 px ao lado do nome e dos dados) | Documentos digitalizados e contratos de admissão como **cartões de documento** em grade (prévia do tipo, nome, dados, "Abrir" e "Remover"); 2 colunas no celular | **Pedida pelo usuário** em 2026-12-07 ("são documentos, não são registros") |
| D11 | Fotos da entrada em lista com miniatura de 92 px | **Mantida a lista**, mais compacta (miniatura pequena), e tocar na foto ou no nome abre a imagem inteira com "Baixar" e "Fechar" | **Pedida pelo usuário** em 2026-12-07 (cartões ocupariam muito espaço) |
| D13 | Sem máscaras; UF em texto livre; telefone, nome e datas sem regra | Máscaras de CPF, CEP, telefone e mensalidade; **UF em lista de seleção**; regras de nome e sobrenome, telefone com DDD e datas coerentes | **Pedida pelo usuário** em 2026-12-07 (após o teste local) |
| D14 | CPF validado só por ter 11 dígitos | Conferência dos dígitos verificadores | **Autorizada** em 2026-12-07 ("pode manter") |
| D12 | Cadastro sem os campos da ficha de admissão da casa | Campos do "Histórico de Enfermagem – Admissão" (seções 1–4) acrescentados às seções do cadastro; idade calculada no perfil. O exame físico admissional fica no backlog | **Pedida pelo usuário** em 2026-12-07 ("aproveite para já atender sem muito esforço") |

## User Scenarios & Testing

### User Story 1 - Cadastrar e consultar residentes (Priority: P1)

Gestor ou enfermeiro cadastra um residente (só o nome é obrigatório), anexa a foto de identificação pelo celular, o encontra na lista pela busca e abre o perfil. O cuidador consulta a lista e o perfil, sem editar.

**Independent Test:** com PostgreSQL local e armazenamento de teste, entrar como enfermeiro, cadastrar um residente só com o nome, completar os campos visíveis para ele e a foto, buscar por nome (com e sem acento) e abrir o perfil; entrar como cuidador e conferir que vê a lista e o perfil sem botão de salvar.

**Acceptance Scenarios:**

1. **Given** um enfermeiro autenticado, **When** ele cadastra "Maria da Silva" sem preencher mais nada, **Then** o cadastro é salvo, aparece na lista e abre no perfil com os demais campos como "não informado".
2. **Given** o formulário em um celular, **When** o usuário toca na foto, **Then** pode tirar uma foto ou escolher uma da galeria, vê a prévia e, ao salvar, a foto aparece na lista e no perfil.
3. **Given** um cadastro salvo, **When** o enfermeiro edita o telefone de um responsável e salva, **Then** o perfil mostra o novo valor e o histórico registra a alteração.
4. **Given** residentes cadastrados, **When** o usuário busca "jose" e existe "José Almeida", **Then** ele aparece; a busca ignora acento e maiúsculas e mostra a contagem de resultados.
5. **Given** um cuidador autenticado, **When** ele abre um residente, **Then** vê o cadastro sem botão de salvar nem de arquivar e sem controles de edição.
6. **Given** um usuário sem sessão, **When** tenta abrir a lista ou o perfil por endereço direto, **Then** é levado ao login e depois retorna ao destino pedido.

### User Story 2 - Abrir o residente pelo QR (Priority: P1)

Qualquer perfil abre a tela de um residente e vê o QR dele, imprime a etiqueta e baixa a imagem. Ao ler o QR com a câmera, a equipe chega ao residente, com login no caminho se for preciso.

**Independent Test:** abrir o QR de um residente, imprimir a etiqueta, ler o QR com um celular sem sessão, fazer login e conferir que a tela do mesmo residente abre sem navegar pela lista.

**Acceptance Scenarios:**

1. **Given** o perfil de um residente, **When** qualquer perfil abre "QR", **Then** vê o QR, o nome do residente e o nome da casa, e pode imprimir a etiqueta e baixar a imagem do QR.
2. **Given** um QR lido por um celular sem sessão, **When** a pessoa faz login, **Then** é levada ao perfil daquele residente (e não à tela inicial).
3. **Given** um QR lido com sessão ativa, **Then** o perfil abre direto.
4. **Given** um QR de um residente que não existe mais ou de um identificador inválido, **When** lido, **Then** aparece uma mensagem clara e um caminho para a lista e a busca; nenhum dado é exibido.
5. **Given** o conteúdo do QR, **When** examinado, **Then** não contém nome, CPF nem outro dado pessoal, e abrir o endereço sem login não revela nada do residente.
6. **Given** um residente arquivado, **When** o QR é lido, **Then** o perfil abre indicando que está arquivado.

### User Story 3 - Gestor controla o que cada perfil enxerga (Priority: P2)

O gestor define, por perfil (cuidador e enfermeiro) e por campo, o que fica oculto. Quem não pode ver um campo enxerga `***********` e nunca recebe o valor.

**Independent Test:** sem alterar a configuração, entrar como enfermeiro e como cuidador e conferir `***********` nos itens ocultos por padrão, no formulário e no perfil, e que a resposta do servidor não contém esses valores; como gestor, liberar o CPF para o enfermeiro e conferir que ele passa a ler e editar o CPF, enquanto o cuidador continua sem ele.

**Acceptance Scenarios:**

1. **Given** um cuidador ou um enfermeiro sem configuração alterada, **When** abre um residente, **Then** CPF, RG, mensalidade vigente, dia de pagamento, vigência da mensalidade, contratos de admissão e documentos digitalizados aparecem como `***********`; os demais campos aparecem normalmente.
2. **Given** o gestor oculta "Observações médicas" do cuidador, **When** o cuidador recarrega o perfil, **Then** o campo aparece como `***********` na próxima ação, sem novo login.
3. **Given** um campo oculto para o enfermeiro, **When** o enfermeiro abre o formulário, **Then** o campo aparece bloqueado, sem permitir ler nem alterar o valor.
4. **Given** um campo oculto, **When** o perfil examina a resposta do servidor, a busca e o histórico, **Then** o valor não está em nenhum deles.
5. **Given** o gestor, **Then** ele vê todos os campos e anexos sempre e não pode ocultar nada de si mesmo.
6. **Given** qualquer mudança nessa configuração, **Then** fica registrado quem mudou, quando, o item e o perfil.

### User Story 4 - Anexos, pertences, arquivamento e histórico (Priority: P2)

Gestor e enfermeiro anexam fotos de entrada, listam os pertences recebidos, arquivam o residente que saiu e consultam o histórico de alterações. Contratos e documentos são anexados pelo gestor, ou pelo enfermeiro depois que o gestor os liberar para o perfil.

**Independent Test:** como gestor, anexar um documento e uma foto de entrada, remover um anexo confirmando o alerta, arquivar e reativar um residente e abrir o histórico conferindo valores anteriores.

**Acceptance Scenarios:**

1. **Given** um residente, **When** o gestor (ou um enfermeiro com a categoria liberada) anexa um contrato em PDF de até 10 MB, **Then** o arquivo aparece na categoria "Contratos de admissão" e só abre para quem tem permissão; para um enfermeiro sem a liberação a categoria aparece como `***********`, sem enviar nem remover.
2. **Given** um anexo, **When** o usuário pede para removê-lo, **Then** vê um alerta de que a remoção é definitiva; ao confirmar, o arquivo é apagado e o histórico registra o nome, quem removeu e quando; ao cancelar, nada muda.
3. **Given** um arquivo maior que o limite ou de tipo não aceito, **When** enviado, **Then** é recusado com mensagem clara e nada é gravado.
4. **Given** um residente que saiu, **When** o enfermeiro o arquiva, **Then** ele some da lista padrão, aparece no filtro "Arquivados" e pode ser reativado.
5. **Given** um cadastro com várias edições, **When** gestor ou enfermeiro abre o histórico, **Then** vê quem alterou, quando, o que mudou e o valor anterior, na ordem cronológica.

### Edge Cases

- **Edição simultânea:** duas pessoas editam o mesmo residente; quem salva depois recebe um aviso de que o cadastro mudou, vê o que mudou e decide entre recarregar ou reaplicar a edição. Nada é sobrescrito em silêncio.
- **CPF repetido:** salvar um CPF já usado por outro residente (ativo ou arquivado) é bloqueado, com mensagem que indica o cadastro existente e a possibilidade de reativá-lo, se for o caso. Duas gravações simultâneas com o mesmo CPF não criam duplicidade. CPF sem 11 dígitos ou com dígitos verificadores errados é recusado quando preenchido (D14).
- **Falha de envio de arquivo:** o cadastro dos demais campos é preservado e o usuário pode tentar de novo; arquivo parcial não aparece na lista de anexos.
- **Falha de rede ao salvar:** a tela mantém o que foi digitado e avisa que não foi salvo; um novo toque não cria cadastro duplicado.
- **Saída da tela com alterações não salvas:** aviso antes de descartar.
- **Estados vazios:** lista sem residentes, busca sem resultado, residente sem foto, sem responsáveis, sem anexos e sem histórico têm mensagens próprias.
- **Foto de identificação:** formato ou tamanho inválido mostra erro e mantém a foto anterior.
- **Campo oculto no histórico e na busca:** o histórico mostra `***********` no lugar do valor que o perfil não pode ver, inclusive para valores anteriores.
- **Perfil sem permissão tenta editar por requisição direta:** a recusa vem do servidor, não só da tela.
- **Responsável sem nome:** o responsável exige pelo menos o nome para ser salvo; os demais campos são opcionais.
- **Dia de pagamento fora de 1 a 31, mensalidade negativa ou data de entrada inválida:** recusados com mensagem no campo.
- **Residente com o mesmo nome:** permitido (homônimos), diferenciados por outros dados; só o CPF repetido é bloqueado.
- **Arquivar residente com anexos:** os anexos permanecem; só a remoção explícita os apaga.
- **Última alteração da configuração de visibilidade:** vale na próxima ação de quem a sofre, sem exigir novo login.
- **Zoom de texto de 200% e teclado:** formulário, lista e etiqueta continuam utilizáveis.

## Requirements

### Functional Requirements

**Cadastro e campos**

- **FR-001**: Gestor e enfermeiro DEVEM poder cadastrar um residente informando apenas o nome completo; todos os demais campos são opcionais e podem ser completados depois.
- **FR-002**: O cadastro DEVE ter cinco seções, como no wireframe: **Dados pessoais**, **Saúde**, **Responsáveis**, **Admissão e contrato** e **Pertences e anexos**, cada uma mostrando quantos itens já foram preenchidos.
- **FR-003**: **Dados pessoais:** foto de identificação, nome completo (obrigatório), nome de preferência, data de nascimento, CPF, RG, sexo (Feminino, Masculino, Outro, Não informado), estado civil (Solteiro(a), Casado(a), União estável, Divorciado(a), Separado(a), Viúvo(a), Não informado), nacionalidade, naturalidade, profissão e endereço (CEP, logradouro, número, complemento, bairro, cidade, estado/UF, país), todos de preenchimento manual.
- **FR-004**: **Saúde:** grau de dependência (Grau I, Grau II, Grau III, Em avaliação, Não informado), estado de saúde informado (texto livre), alergias (Não informado, Nenhuma alergia relatada, Alergias informadas, com campo de detalhes só quando "Alergias informadas") e observações médicas (texto livre); e, da ficha de admissão do cliente (D12): diagnóstico médico, tratamentos anteriores, antecedentes clínicos (marcar DM, Neuropatia, Quedas, Nefropatias, HAS, TBC, Câncer, Hepatopatia, Cardiopatias, Doenças pulmonares, mais detalhes e outros), cirurgias anteriores, uso de prótese(s) e o bloco **Hábitos** (tabagismo, etilismo e drogas; sono e repouso; hábitos alimentares; dificuldade na deglutição Sim/Não/Não informado; atividade física; práticas religiosas).
- **FR-005**: **Responsáveis:** zero ou mais responsáveis, cada um com nome (obrigatório no responsável), parentesco ou vínculo, CPF, telefone, e-mail, indicação de contato prioritário e endereço, com a opção de copiar o endereço do residente.
- **FR-006**: **Admissão e contrato:** data de entrada, acomodação (quarto), mensalidade vigente em reais, vigência da mensalidade, dia de pagamento (inteiro de 1 a 31), contratos de admissão (arquivos, FR-013) e, da ficha de admissão (D12): procedência (Residência (sozinho), Residência com a família, Instituição de saúde, Outros, com "Qual?" nos dois últimos), como chegou (Deambulando, Muleta, Maca, Cadeira de rodas), responsável pelas informações (Residente ou Acompanhante, com o nome do acompanhante) e motivo da hospedagem. O perfil mostra a idade calculada pela data de nascimento.
- **FR-007**: **Pertences e anexos:** inventário de pertences na entrada (cada pertence com descrição, quantidade inteira maior que zero, estado na entrada entre Novo, Bom estado, Com marcas de uso, Danificado e Não informado, e observação), fotos de entrada e documentos digitalizados.
- **FR-008**: Campos sem informação DEVEM ser tratados como "não informado" e nunca preenchidos com um valor assumido (por exemplo, "Alergias" sem seleção significa não registrado, e não "nenhuma").
- **FR-009**: Gestor e enfermeiro DEVEM poder editar qualquer campo visível para eles e navegar entre as seções (abas, seção anterior e "Próxima seção") sem perder o digitado, com um único "Salvar cadastro" para o cadastro inteiro, como no wireframe; o rodapé informa quando há alterações não salvas e, depois de salvar, abre o perfil do residente. O formulário valida, quando preenchidos, ao sair de cada campo e ao salvar (o servidor confere as mesmas regras): nome e sobrenome só com letras, do residente e do responsável (D13); CPF com 11 dígitos e dígitos verificadores corretos (D14); telefone com DDD (D13); CEP com 8 dígitos; UF escolhida entre as 27 siglas (D13); e-mail; datas coerentes (nascimento e entrada não no futuro nem há mais de 120 anos, entrada não antes do nascimento, vigência até 1 ano à frente, D13); valor da mensalidade; dia de pagamento de 1 a 31; um responsável com algum dado exige nome; um pertence com algum dado exige descrição e quantidade inteira maior que zero. CPF, CEP, telefone e mensalidade têm máscara ao digitar (D13). Sair do formulário com alterações não salvas pede confirmação.

**Foto de identificação**

- **FR-010**: O usuário com permissão de editar DEVE poder definir a foto de identificação do residente por toque, tirando a foto na hora (celular) ou escolhendo um arquivo, com prévia antes de salvar, e poder substituí-la ou removê-la.
- **FR-011**: A foto DEVE aceitar JPG, PNG e WebP de até 8 MB e ser recusada, com mensagem, fora disso.
- **FR-012**: Fotos e demais arquivos NÃO DEVEM ter endereço público: só são entregues a usuário autenticado com permissão de ver aquele item, e a permissão é conferida a cada solicitação.

**Anexos e pertences**

- **FR-013**: Gestor e enfermeiro DEVEM poder anexar arquivos, nas categorias visíveis para o perfil (FR-025), entre três categorias: contratos de admissão, fotos de entrada (imagens) e documentos digitalizados, escolhendo arquivos ou usando a câmera. Imagens aceitam JPG, PNG e WebP de até 8 MB; contratos e documentos aceitam também PDF de até 10 MB. O limite é de 20 arquivos por categoria, com a contagem "N de 20 arquivos" visível.
- **FR-014**: A remoção de qualquer anexo (contrato, foto de entrada ou documento) DEVE exigir confirmação com alerta de que é definitiva; ao confirmar, o arquivo é apagado do armazenamento e o histórico registra o nome, quem removeu e quando. A remoção da foto de identificação também usa o mesmo alerta.
- **FR-015**: Cada anexo DEVE mostrar nome, categoria, tamanho, quem enviou e quando, e poder ser aberto ou baixado por quem tem permissão.

**Lista, busca e perfil**

- **FR-016**: A lista DEVE mostrar cada residente ativo em um cartão como no wireframe: foto (ou marcador sem foto), rótulo "Residente", nome e os botões "Abrir perfil" e "QR", em ordem alfabética do nome, com a ação "Cadastrar residente" para quem pode cadastrar.
- **FR-017**: A busca DEVE filtrar por nome, ignorando acento e maiúsculas, mostrar a contagem de resultados anunciada para leitores de tela e oferecer "Limpar busca"; busca sem resultado mostra mensagem e o atalho de cadastro (para quem pode).
- **FR-018**: A lista DEVE ocultar residentes arquivados por padrão e oferecer um filtro para mostrá-los, identificados como arquivados.
- **FR-019**: A tela do residente DEVE seguir o wireframe `#resident`: cabeçalho com foto ou iniciais, nome e "Trocar residente"; "Perfil do residente" com "Editar cadastro"; atalho do QR; e "Cadastro do residente" em seções recolhíveis (dados pessoais e endereço, saúde e dependência, responsáveis, admissão e contrato, inventário de pertences), seguidas de fotos da entrada, documentos digitalizados e contratos de admissão, respeitando FR-025 a FR-031. Os módulos futuros não aparecem (D1) e o histórico de alterações é uma seção recolhível ao fim de "Cadastro do residente" (D7), ambos autorizados; arquivar e reativar têm o desenho a aprovar na maquete (D6). O cuidador vê o cadastro sem nenhuma ação de alteração.

**QR**

- **FR-020**: Cada residente DEVE ter um QR estável (não muda por editar o cadastro) que aponta para a tela dele, e qualquer perfil autenticado DEVE poder vê-lo.
- **FR-021**: Qualquer perfil DEVE poder imprimir uma etiqueta com o QR, o nome do residente e o nome da casa, e baixar a imagem do QR. A etiqueta NÃO leva foto, CPF nem outro dado sensível.
- **FR-022**: O conteúdo do QR NÃO DEVE conter dado pessoal (nome, CPF, data de nascimento) e abrir o endereço sem sessão NÃO DEVE revelar nada do residente. O QR não é credencial: o acesso continua exigindo login e permissão.
- **FR-023**: Ao abrir o QR sem sessão, o usuário DEVE passar pelo login e voltar à tela daquele residente; ao abrir com sessão, a tela abre direto.
- **FR-024**: QR de residente inexistente ou inválido DEVE mostrar mensagem clara e um caminho para a lista e a busca, sem expor dados; QR de residente arquivado abre o perfil indicando o arquivamento.

**Visibilidade por campo e perfil**

- **FR-025**: O gestor DEVE poder definir, para cada perfil (cuidador e enfermeiro) e para cada campo ou categoria de anexo do cadastro, se o perfil o enxerga. Um campo oculto para um perfil aparece como `***********` no formulário e no perfil, com tamanho fixo que não revela o do valor.
- **FR-026**: O gestor SEMPRE vê todos os campos e anexos; essa configuração não se aplica a ele.
- **FR-027**: A configuração inicial DEVE ocultar do **cuidador** e do **enfermeiro**, igualmente: CPF, RG, mensalidade vigente, dia de pagamento, vigência da mensalidade, contratos de admissão e documentos digitalizados. O gestor pode alterar cada perfil separadamente depois.
- **FR-028**: Um valor oculto para um perfil NÃO DEVE chegar ao perfil por nenhum caminho: telas, respostas de dados, busca, histórico (inclusive valores anteriores), mensagens de erro e etiqueta. A regra é aplicada no servidor, não só na tela.
- **FR-029**: Um campo oculto para um perfil também fica bloqueado para ele na edição: o perfil não lê nem altera o valor.
- **FR-030**: A mudança da configuração DEVE valer na próxima ação do usuário afetado, sem novo login, e DEVE ser registrada (quem, quando, item, perfil, antes e depois).
- **FR-031**: Apenas o gestor altera a configuração; a tela de configuração fica na área de gestão da equipe.

**Perfis e permissões da feature**

- **FR-032**: O servidor DEVE conferir a conta ativa e o perfil a cada requisição: gestor e enfermeiro cadastram, editam, anexam, arquivam e reativam; cuidador só consulta, vê o QR e imprime a etiqueta; sem sessão, nada é acessível.

**Histórico e integridade**

- **FR-033**: Toda criação, edição, arquivamento, reativação, envio e remoção de anexo e mudança de visibilidade DEVE gerar um registro com quem, quando, o que mudou e o valor anterior preservado; o registro é só de anexar (não se edita nem se apaga).
- **FR-034**: Gestor e enfermeiro DEVEM poder consultar o histórico de um residente em ordem cronológica, respeitando FR-028. O cuidador não consulta o histórico.
- **FR-035**: O sistema DEVE bloquear CPF repetido entre residentes (ativos e arquivados), exigir 11 dígitos com dígitos verificadores corretos quando o CPF for informado (D14, autorizada em 2026-12-07; o wireframe só exigia os 11 dígitos) e impedir duplicidade mesmo com gravações simultâneas. O CPF dos responsáveis não é único.
- **FR-036**: Se o cadastro mudou desde que o usuário o abriu, o salvamento DEVE ser recusado com aviso, mostrando o que mudou e deixando recarregar ou reaplicar a edição; nunca sobrescrever em silêncio.
- **FR-037**: Salvamentos repetidos pelo mesmo envio (toque duplo, nova tentativa) NÃO DEVEM duplicar cadastros, responsáveis, pertences ou anexos.

**Interface e acessibilidade**

- **FR-038**: Lista, formulário, perfil e etiqueta DEVEM funcionar em 390, 768 e 1440 px, sem rolagem horizontal, com teclado, rótulos e foco, mensagens de erro anunciadas e texto ampliado a 200%.
- **FR-039**: As telas DEVEM seguir **fielmente** o wireframe (`#resident-new`, `#residents`, `#resident` e `#qr`): estrutura, ordem, campos, rótulos, textos de ajuda, botões e comportamento. Qualquer mudança, acréscimo ou omissão DEVE ter permissão do usuário antes de ser aplicada, inclusive as já listadas em "Divergências do wireframe" e as descobertas durante o planejamento ou a execução. As telas são mostradas em maquete (390 e 1440 px) e aprovadas antes de qualquer implementação visual.
- **FR-040**: A área interna DEVE ganhar a entrada "Residentes" visível a todos os perfis, no lugar da mensagem "módulos ainda não disponíveis".

**Dados e ambientes**

- **FR-041**: Em preview, desenvolvimento e testes, só dados fictícios. A documentação da feature DEVE registrar o gate para o uso com residentes reais (backup de arquivos definido, senha mínima revisada, banco e custo conferidos), sem cumpri-lo nesta feature.
- **FR-042**: Contratos travados das features 001 a 005 e o comportamento da landing e do acesso da equipe DEVEM permanecer íntegros.

### Key Entities

- **Residente**: identificação (nome completo, nome de preferência, data de nascimento, CPF, RG, sexo, estado civil, nacionalidade, profissão, endereço), foto de identificação, saúde (dependência, estado de saúde informado, alergias, observações médicas), admissão (data de entrada, acomodação, mensalidade, vigência, dia de pagamento), situação (ativo ou arquivado) e identificador interno estável usado pelo QR.
- **Responsável**: vinculado a um residente; nome, parentesco ou vínculo, CPF, telefone, e-mail, contato prioritário e endereço.
- **Pertence**: vinculado a um residente; descrição, quantidade, estado na entrada e observação.
- **Anexo**: vinculado a um residente; categoria (contrato de admissão, foto de entrada ou documento digitalizado), nome, tipo, tamanho, quem enviou e quando; o arquivo fica no armazenamento privado.
- **Regra de visibilidade**: para um perfil (cuidador ou enfermeiro), um campo ou categoria de anexo e se é visível; guarda quem alterou e quando.
- **Registro de alteração**: evento de anexar apenas, com autor, instante, tipo, campos alterados e valores anteriores.
- **QR do residente**: código estável derivado do identificador interno, sem dado pessoal.

## Success Criteria

### Measurable Outcomes

- **SC-001**: Gestor ou enfermeiro cadastra um residente com nome e foto, a partir de um celular, em menos de 2 minutos, cronometrado no cenário manual com um usuário que não participou do desenvolvimento (meta a confirmar na medição).
- **SC-002**: Em 100% dos testes de visibilidade, um valor oculto para um perfil não aparece em tela, resposta de dados, busca, histórico ou mensagem de erro; o perfil só vê `***********`.
- **SC-003**: Ler o QR de um residente leva a esse mesmo residente em 100% dos casos com sessão válida, e, sem sessão, depois do login, sem navegação adicional.
- **SC-004**: Nenhuma combinação de gravações, inclusive simultâneas, cria dois residentes com o mesmo CPF.
- **SC-005**: 100% das criações, edições, arquivamentos, anexos, remoções e mudanças de visibilidade geram registro com autor, instante e valor anterior, e nenhum registro pode ser alterado ou apagado pela aplicação.
- **SC-006**: Nenhum arquivo é acessível sem sessão e permissão: tentativas sem login, de perfil sem permissão e por endereço adivinhado são recusadas em 100% dos testes; o conteúdo do QR não contém dado pessoal.
- **SC-007**: Lista, formulário, perfil e etiqueta são utilizáveis em 390, 768 e 1440 px, com teclado e texto a 200%, sem rolagem horizontal, conferido por testes de navegador e capturas.
- **SC-008**: Contratos travados 001 a 005 íntegros e suítes de frontend e backend verdes ao final, com a ressalva sobre testes ignorados por falta de banco de teste, que não contam como aprovação.
- **SC-009**: O gate para dados reais está documentado e nenhum dado real é cadastrado durante a feature.

## Assumptions

- O wireframe de referência é `.docs/design-system/wireframes/wireframes-casa-belotti.html` (título "Wireframes V6"). Os documentos que citam `wireframes-casa-belotti-v2.html` apontam para um arquivo que não existe; a correção desses links está pendente.
- Os buckets privados do Cloud Storage já existem (produção e teste, ADR-011), mas **não há código de armazenamento**: ele nasce nesta feature, com as regras da ADR-011 (acesso só pelo backend, sem URL pública, identificador de objeto no domínio, e não a URL do fornecedor). Backup de arquivos continua indefinido: é parte do gate do FR-041.
- O banco segue `db-f1-micro` (sem SLA), por decisão do usuário; isso é aceitável porque os dados são fictícios.
- Enfermeiro e cuidador nascem com os mesmos itens ocultos; o gestor altera cada perfil separadamente. Enquanto não liberar, só o gestor preenche CPF, RG, dados de mensalidade, contratos e documentos, e o bloqueio de CPF repetido (FR-035) só é exercido por quem pode informar o CPF.
- A palavra "CPF" na configuração de visibilidade vale para o CPF do residente e para o dos responsáveis (confirmado em 2026-12-07).
- Os itens configuráveis são cada campo do cadastro e as três categorias de anexo; seções inteiras não têm interruptor próprio.
- Fotos de entrada e foto de identificação são imagens (JPG, PNG, WebP, até 8 MB); contratos e documentos aceitam também PDF (até 10 MB). Medidas e limite de 20 por categoria copiados do wireframe.
- O cuidador é somente leitura; a edição por campo e por perfil virá com a matriz completa de permissões.
- O QR aponta para o endereço do perfil do residente na área interna, com identificador opaco; o identificador do QR é o interno do residente (UUID), e não CPF ou nome.
- A etiqueta é uma por vez; impressão em lote fica fora.
- A mensalidade é um valor em reais com duas casas; moeda única.
- Fuso horário e datas seguem o da instituição (America/Sao_Paulo).
- Arquivar e reativar exige apenas o perfil (gestor ou enfermeiro), sem justificativa obrigatória; o motivo da saída (alta, transferência, falecimento) pode ir em observação do histórico, sem campo próprio.

## Dependencies

- **Feature 004 (acesso da equipe):** sessão, perfis (`gestor`, `enfermeiro`, `cuidador`), registro de acessos, CSRF por `Origin`, retorno seguro pós-login (`returnpath`) e as páginas internas; esta feature acrescenta a ela a configuração de visibilidade na gestão da equipe.
- **ADR-011:** armazenamento privado em Cloud Storage com acesso só pelo backend; o código de armazenamento é novo.
- **ADR-010 e Constitution I, IV e V:** autorização no servidor a cada requisição, evidência honesta e histórico de autoria.
- **ADR-001/Constitution V:** consistência e preservação de histórico; o gate de dados reais depende de backup de arquivos e restauração ensaiada.
- **Wireframe** `#resident-new`, `#residents`, `#resident`, `#qr` e o design system, para a maquete a aprovar antes de implementar.
- **Banco:** nova migração (somente por `python -m app.db.migrate`, nunca na partida); banco de teste local para conformidade.
- **Regra "mostrar estrutura antes":** maquetes aprovadas antes de qualquer JSX/CSS (FR-039).

## References

- [Diagnóstico de 2026-12-07](../../../.docs/roadmap-2026-12-07.md)
- [Plano do produto](../../../.docs/brainstorm/plano-produto.md) (§4, §6 "Preparar o uso" e "Registrar um plantão", §7) e [termo de escopo v1.1](../../../.docs/brainstorm/termo-escopo-aceite-belotti-2026-12-03.md) (§2 e §3, "QR code e rapidez de uso")
- [Arquitetura de referência](../../../.docs/arquitetura/arquitetura-referencia.md) (§6, §8, §10.1, §11)
- [Wireframes V6](../../../.docs/design-system/wireframes/wireframes-casa-belotti.html), rotas `#resident-new`, `#residents`, `#resident` e `#qr`
- [ADR-010](../../adr/ADR-010-autenticao-prpria-por-usurio-senha.md), [ADR-011](../../adr/ADR-011-firebase-storage-no-lugar-cloudflare.md)
- [Spec 004](../004-acesso-equipe/spec.md)
- [Constitution](../../../.planning/memory/constitution.md)
