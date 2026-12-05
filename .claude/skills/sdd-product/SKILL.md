---
name: sdd-product
description: Define a visão funcional de um produto a partir de relatos de uso, entrevista crítica e jornadas esclarecidas, consolidando um plano de produto que orienta futuras entregas SDD. Use no início de qualquer projeto ou ao repensar uma experiência ampla; para especificar uma única feature já delimitada, use sdd-specify.
---

# SDD Product

Transforme “imagino usar assim” em uma visão funcional coerente e documentada:
quem usa, para quê, como percorre o produto, quais regras se aplicam e onde
a primeira entrega termina.

Aplique a produtos de qualquer domínio e canal: interfaces, serviços, APIs,
comandos, dispositivos, automações ou experiências combinadas. Não presuma
aplicação web, IA, autenticação, monetização, múltiplos perfis ou um projeto
de exemplo. Um ator também pode ser um sistema externo ou operador.

## Localizar intenção e documentos

- Leia o relato e as decisões disponíveis antes de entrevistar. Se já existe
  uma narrativa, trabalhe a partir dela em vez de pedir que seja repetida.
- No projeto disponível, localize instruções aplicáveis, visão/plano mestre,
  jornadas, regras e decisões. Use busca dirigida; não exija repositório,
  código, constitution ou estrutura SDD para começar.
- Distinga intenção, decisão confirmada, proposta, hipótese e implementação
  observada. Sugestão do agente não vira decisão por constar num arquivo.
  Leia apenas evidências necessárias à dúvida; não transforme a entrevista
  em auditoria do código.
- Se uma decisão da conversa divergir de documento anterior, registre origem,
  mudança e impacto. Não escolha silenciosamente a versão mais conveniente.
- Descubra os nomes e caminhos existentes. Não crie um segundo plano mestre
  concorrente. Sem convenção local, sugira `.docs/plano-produto.md` e, quando
  o detalhe justificar, `.docs/jornadas/<perfil-ou-objetivo>.md`.
  A ausência de projeto permite começar a entrevista na conversa; confirme
  o destino antes de gravar num local cuja relação com o produto seja incerta.

## Capturar uma situação concreta

Peça ou reconstrua uma narrativa com contexto inicial, intenção, ações e
resultado esperado. Siga um uso realista de ponta a ponta antes de enumerar
funcionalidades soltas.

Identifique, na medida pertinente:
- atores e responsabilidades;
- ponto de entrada, dados/insumos disponíveis e pré-condições;
- etapas, decisões humanas, atividades automáticas e resultados;
- estado final e o que o ator considera sucesso;
- termos do domínio e unidades que podem estar sendo confundidas.

Registre um rascunho útil cedo, com perguntas abertas marcadas. Não apresente
o relato como especificação aprovada nem comece implementação.

## Entrevistar pelas consequências

Questione decisões que mudam o produto. Seja direto e rigoroso com
contradições, sem hostilidade, repetição ou perguntas artificiais.

- Use exemplos concretos: “você já aprovou o resultado e muda a entrada;
  o que acontece com o trabalho produzido?”.
- Faça perguntas em pequenos grupos coerentes. Quando houver alternativas
  reais, use a ferramenta estruturada disponível; dê contexto e consequências,
  com a recomendação explicitamente identificada quando houver fundamento.
  Permita respostas livres. Sem essa ferramenta, pergunte na conversa.
- Aguarde respostas às decisões necessárias antes de fechar o comportamento
  dependente. Continue trabalho independente que já esteja autorizado.
- Não imponha número mínimo/máximo de perguntas ou rodadas. Não repita
  decisões aprovadas: aprofunde apenas a ambiguidade restante.
- Não confunda requisito de uso com solução técnica. Esclareça a necessidade
  e registre uma decisão de arquitetura pendente, sem exigir que o usuário
  escolha framework, banco ou fornecedor para continuar.
- Ao receber resposta, registre-a com data e atualize imediatamente as
  partes afetadas do documento, antes da próxima rodada.
- Prefira histórico curto de decisões. Não replique a transcrição inteira
  ou mantenha pendências já resolvidas no resumo vigente.

Explore apenas categorias relevantes à experiência:
- autonomia, aprovações e possibilidade de intervenção;
- dados obrigatórios/opcionais, propriedade e fontes de informação;
- alteração, exclusão, reversão e dependências entre resultados;
- execução interrompida, repetição, retomada e trabalho parcial;
- qualidade mínima, lacunas e limites do que o produto pode afirmar;
- custo, limites e autorização de consumo, se houver;
- permissões, compartilhamento e acesso, se existirem;
- conclusão, entrega, exportação/publicação ou operação posterior, quando cabível.

Preserve o efeito escolhido pelo usuário. Se escolher exclusão real, não a
reescreva como arquivamento; esclareça o alcance e as consequências.
Uma decisão sobre a futura experiência não autoriza executar essa operação
em dados reais durante a entrevista.

## Consolidar o plano e as jornadas

Use [documentos-produto.md](references/documentos-produto.md) ao estruturar
ou revisar os artefatos. Adapte o modelo; omita seções sem função concreta.

- Mantenha no plano a visão compartilhada: propósito, públicos, capacidades,
  regras transversais, sucesso e fronteiras de entrega.
- Mantenha nas jornadas o detalhe de uso: entrada, passos, decisões,
  resultados, alternativas e falhas. Um produto pequeno pode usar um único
  documento, sem criar arquivos vazios para cumprir uma estrutura.
- Defina termos canônicos e atualize a narrativa; preserve decisões históricas
  necessárias para entender mudanças, identificadas como históricas.
- Diferencie o que está confirmado, o que ainda é hipótese e o que falta
  decidir. Hipótese de viabilidade/demanda não é evidência só porque o fluxo
  ficou coerente.
- Identifique primeira entrega e evoluções a partir da intenção do usuário.
  Sugestões de recorte são propostas até serem aceitas; não transforme toda
  a visão em um MVP obrigatório ou uma feature gigante.
- Para produtos com várias jornadas, conecte regras e entidades comuns;
  não force todos os atores a percorrer a mesma sequência.
- Atualize o plano existente dentro do escopo autorizado. Preserve conteúdo
  e trabalho alheios; se reestruturar integralmente não estiver acordado,
  acrescente uma seção reconciliada e explique seu efeito.
- Não altere automaticamente constitution, ADRs, specs, backlog ou código.
  Aponte precisamente o que precisa ser conciliado em cada artefato.

## Verificar e encerrar

Percorra ao menos um cenário normal completo e as alternativas/falhas que
alteram decisões. Confira:
- cada passo tem ator, informação suficiente e resultado compreensível;
- aprovações, transições e fim da jornada são coerentes;
- termos, regras compartilhadas e opções de pular etapas não se contradizem;
- mudanças e exclusões têm efeitos explícitos sobre trabalho dependente,
  quando esse risco existir;
- lacunas e restrições não são apresentadas como sucesso;
- perguntas respondidas saíram da lista de pendências.

Encerre quando não houver ambiguidade de uso material para o recorte
combinado. Não espere resolver detalhes de implementação ou todas as
evoluções futuras. Se faltar uma decisão essencial, mantenha status “em
entrevista”; registre o que falta e por que muda o produto. “Consolidado”
significa que a experiência foi esclarecida, não que foi implementada,
validada com clientes ou que o mercado foi comprovado.

Relate caminhos, decisões principais, pendências reais e um próximo passo
concreto. Não continue a pipeline automaticamente por ter terminado o documento.

## Encaixe no SDD

Esta skill é uma camada opcional de visão funcional; pode anteceder features
ou revisar uma experiência ampla em produto existente. Não exige outras
skills instaladas nem uma ordem global fixa.

- Ideia cuja utilidade/viabilidade precisa ser validada: recomendar avaliação
  de problema e evidências; usar `sdd-assess` se disponível.
- Visão coerente que revela escolha arquitetural fundamental: encaminhar a
  discussão para ADR; usar `sdd-adr` se disponível.
- Entrega funcional delimitada: encaminhar a especificação com jornadas e
  decisões como fontes; usar `sdd-specify` se disponível.
- Projeto com entregas existentes e dúvida sobre prioridade: recomendar
  diagnóstico do estado real; usar `sdd-roadmap` se disponível.
- `sdd-plan` e execução consomem specs e decisões técnicas; o plano de produto
  não substitui contratos, tarefas, testes ou provas de integração.

Cite os documentos afetados no handoff. Indique skills ausentes como tipos
de trabalho a realizar, sem inventar comandos ou dependências.

