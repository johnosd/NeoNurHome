# Modelo adaptável de documentos de produto

Use como guia de conteúdo, não como formulário obrigatório. Preserve as
convenções do projeto e escreva no idioma do usuário. As perguntas de apoio
abaixo não precisam aparecer no documento final.

## Escolher os artefatos

Um documento basta quando uma narrativa curta cobre a visão e o uso.
Separe jornadas quando perfis/objetivos diferentes ou detalhe extenso
prejudicarem a leitura do plano. A definição compartilhada pertence ao plano;
a jornada referencia essa definição em vez de duplicá-la.

Não crie scripts, diretórios SDD ou arquivos sem utilidade para a tarefa.

## Plano do produto

### Identificação

Nome do produto, data de atualização, status e fontes das decisões.
Estados úteis: em entrevista, consolidado para revisão, ou aprovado quando
houver aprovação explícita. Diferencie visão desejada de estado implementado.

### Propósito e resultado esperado

Problema atendido, atores beneficiados e mudança prática esperada.
Registre suposições de demanda/viabilidade como hipóteses quando não validadas.

### Atores, contexto e vocabulário

Perfis ou sistemas relevantes, responsabilidades e termos que precisam ser
consistentes. Não invente personas demográficas ou papéis sem necessidade.

### Jornadas principais

Resumo de ponta a ponta ou links para jornadas detalhadas. Mostre como se
conectam e qual resultado cada uma entrega.

### Capacidades e regras compartilhadas

O que o produto precisa permitir para sustentar essas jornadas e quais
regras se aplicam entre elas. Separe operação, planejamento e evidência de
conclusão quando forem conceitos diferentes no domínio.

### Fronteiras de entrega

Primeira entrega confirmada, evoluções, não objetivos e propostas ainda não
aceitas. Agrupe capacidades por valor de uso, sem criar tarefas técnicas ou
numerar specs como se já existissem.

### Sucesso e situações de revisão

Sinais observáveis de que a experiência funciona. Resultados de negócio
desejados não são garantias. Registre quando uma regra deve ser revisitada.

### Decisões, hipóteses e questões abertas

Para decisões relevantes, guarde escolha, consequência e origem/data.
Mantenha dúvidas essenciais distintas de detalhes que podem ficar para
spec/ADR/plano. Se uma escolha atualiza regra antiga, identifique o conflito.

### Próximos passos

Quais entregas podem ser especificadas e quais decisões técnicas, avaliações
ou conciliações ainda são necessárias. Sem implementar automaticamente.

## Jornada por ator ou objetivo

### Identificação e limites

Ator, intenção, entrada, pré-condições e ponto de encerramento.
Diga o que essa jornada deixa para outras jornadas.

### Narrativa de uso

Prefira texto conectado; tabela pode ajudar quando as etapas forem paralelas:

| Situação/etapa | Ação do ator | Resposta do produto | Resultado/decisão |
| --- | --- | --- | --- |
| Contexto concreto do uso | Intenção ou intervenção | Comportamento esperado | Estado ou saída percebida |

Cada ação automática relevante precisa de um gatilho; cada aprovação deve
ter efeito identificável. Uma etapa opcional precisa ter caminho de saída.

### Alternativas e recuperação

Registre somente situações com consequência real: ausência de informação,
interrupção, repetição, recusa, mudança de entradas ou resultado parcial.
Especifique o trabalho preservado e o que exige nova intervenção.

### Decisões e ponto final

Quem decide avançar, o que pode ser editado, critérios de conclusão e o
significado de “pronto”. Distinguir aprovação, execução e publicação quando
forem operações diferentes.

### Registro curto da entrevista

Data, pergunta relevante, resposta e decisão resultante. O texto vigente
deve incorporar a decisão; o registro histórico não pode ser a única fonte
da regra operacional.

## Revisão cruzada

Leia uma jornada usando apenas os documentos produzidos:
- sabe-se quem age e o que encontra em cada etapa?
- alguma escolha de um perfil afeta outro sem regra definida?
- “alterar”, “excluir”, “aprovar” ou “concluir” significam coisas incompatíveis?
- alguma hipótese aparece como decisão ou capacidade já entregue?
- é possível delimitar uma entrega útil sem implementar toda a visão?

Se a resposta revelar uma decisão material ausente, faça uma pergunta
dirigida. Não gere nova rodada apenas para preencher um tópico deste modelo.

