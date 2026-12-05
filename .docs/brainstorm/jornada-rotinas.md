
## Cadastro de cuidados
Aqui nesta tela cadastramo os cuidados, que são formularios que serao preechidos.
Por exemplo:
Cuidado: Sinais vitais
campo1: Temperatura C |tipo: decimal(10,2) |Parametro: min: 35 - max:36,9
Campo2: FV(bpm)|tipo: tipo: inteiro |Parametro: min: 60 - max:100
Campo3: FR(resp/min)|tipo: inteiro |Parametro: min: 60 - max:100
Campo4: Saturacao(%)|tipo: inteiro |Parametro: min: 91 - max:100
Grupo Pressao arterial:
 Campo6: Sistorilica(mmHg) |tipo: decimal(10,2) |Parametro: min: 90 - max:140
 Campo7: Distolica(mmHg) |tipo: decimal(10,2) |Parametro: min: 60 - max: 90

Apos o cadastro do cuidado ele fica disponivel para associar o cuidado ao idoso

## Cuidados x Idoso
Nesta tela o usario pode entrar e adicionar cuidados para o idoso, esse cadastro é vital por ele irá gerar uma lista de tarefas durante o dia para cada idoso, onde os cuidadores irão atuar.

1. Acessa tela de Cuidados na aba residente
2. no card do idoso clica em +
3. associa o cuidado: Evolucao diaria, hidratacao assistina, verificacoes de sinais vitais, glicemia, cadastrado anteriormen. E associa o cronograma, neste cadastro pode colocar, dias da semana, todos os dias, horarios durante o dia

# Rotina Execucao dos curdados

1. Na mesma tela em aba diferente aparece a lista com horarios em orde cronologica, nome da rotina, periodo cadastrado status, alertas
2. usuarios deve clicar ( o clieque deve travar o atendimento, pois se tiver outra pessoa trabalhando corre o risco de duas fazeremo o mesmo)
3. ao lcicar por exemplo em um registro de rotina de sinais vitais aparece a tela para inclusao: Temperatura C, FV(bpm), FR(resp/min), Saturacao(%), Pressao arterial.
4. ao salvar se algum parametro estiver fora mostra um alerta do lado, os dados sao salvos e o status fica verde
