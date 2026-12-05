## ideias
Inicialmente penso em criar uma sistema white label, que sera desenvolvido para casa de repoudo belloti, mas quee u possa oferecer para outras casas de reposouso. Ja alinhado com eles.

Avaliar complexidade, não deve ficar muito complexo devido o white-label, se isso ficar complexo podemos avaliar.


Aplicacao deve priorisar o uso rapido, entao leituras de qr code, para ja entra na tela do paciente e qualquer coisa que permita preechimento rapido e eficaz ira ajudar

Aplicacao ser orientada a eventos, cada item que acontece pode ser entendido como um evento, admitracao realizada, troca de frauda, afericao de temperatura. no futuro podemos reutilizar essa ideia

Podemos colocar na tela de administrador a configuracao do turno:
Turno diurno: horario inico - horario fim
Turno noturn: horario inicio - horario fim


## Dicas para constitution:
- Priorizar serviços freetier incialmente ou baixo custo sem afetar desempenho, escalabilidade

- Priorizar serviços na cloud - cloud native

- Desenvolver sistema preparado para incluslao de agentes de ia, mesmo que inicialmente não exista - Ai First

- Pensar em uso de api externas (com BYOK) ou com cobrança por creditos

- Desenvolver o sistem de modo que seja facil testar

- Se atentar a aos padroes de desenvolvimento
manter codigo organizado e estruturado

- Priorizar criar um sistema white-label, que me permita revender para outras casas de repouso, mas que não gere tanta complexidade para entregar para o cliente inicial, foque em deixar pronto ou preparado para white-label se afetar os prazos de entrega

- Sempre tentar generalizar quando houver oportunidades: por exemplo: usuario queria contabilizar e fazer fechamento de fraudas usada no mês, aqui podemos generalizar para materiais e permitir filtra e fechar o mes por um material especifico (fraudas)

- Manter um desenho macro da arquitetura, desenhos de fluxo de operações e atualizar eles empre que tiver alteracao