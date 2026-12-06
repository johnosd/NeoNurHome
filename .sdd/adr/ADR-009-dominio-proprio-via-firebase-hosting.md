# ADR-009: Domínio próprio via Firebase Hosting como proxy do Cloud Run

## Status

Aceita pelo usuário em 06/12/2026, ao confirmar o registro desta decisão durante a convergência da feature [002-deploy-landing](../specs/002-deploy-landing/spec.md) (achado C2, tarefa T028). A escolha do domínio e do Firebase Hosting foi tomada pelo usuário durante a execução da 002 e registrada no plano como R-014 (05/12/2026) e R-015 (06/12/2026, desvio temporário).

Atualiza a [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md) §4 ("Não adotar Firebase Hosting ou App Hosting como publicação separada nesta etapa") e a consequência negativa "sem CDN separada". Não revoga a unificação: o serviço Cloud Run continua sendo o único dono do frontend e da API.

Esta aceitação não comprova a publicação de produção. Hoje o domínio está ativo, mas encaminhado à prévia (R-015).

## Data

2026-12-06 · America/Sao_Paulo.

## Contexto

O usuário registrou `casaderepousobelotti.com.br` no registro.br e pediu que ele atenda a **produção** da landing, com o endereço sem `www` como principal e o `www` redirecionando. A spec da 002 previa só o endereço `*.run.app` e listava domínio próprio como fora de escopo. A ADR-001 §4 descartou o Firebase Hosting como publicação separada do frontend.

Restrições levantadas na execução (R-014):

- O mapeamento de domínio do Cloud Run não está disponível em `southamerica-east1` e é recurso em Preview. A ADR-001 fixa a região São Paulo.
- Um balanceador de carga global com certificado custaria cerca de US$ 18 por mês, valor desproporcional para uma landing, contra o objetivo de "perseguir zero custo" com teto de R$ 150/mês.
- O projeto `app-casa-repouso` já é um projeto Firebase (ADR-001), então o site padrão do Hosting existe sem recurso novo.

## Decisão

1. Servir o domínio pelo **Firebase Hosting do projeto `app-casa-repouso`** (site padrão), com um único rewrite `**` para o serviço Cloud Run. O Hosting funciona só como porta de entrada: não hospeda arquivos próprios, e o frontend continua sendo servido pelo FastAPI na mesma imagem. A origem permanece única, como pede a ADR-001 §3 e §4.
2. Registrar `casaderepousobelotti.com.br` e `www.casaderepousobelotti.com.br` no Hosting, com `www` e HTTP redirecionando (301) para `https://casaderepousobelotti.com.br`. O certificado é gerenciado pelo Hosting.
3. A configuração é feita por `scripts/deploy/provision.ps1 -Step domain` (registra os domínios no Hosting e mostra os registros DNS a criar no registro.br) e `-Step hosting` (rewrite para o serviço). O serviço padrão do `hosting` é `neonurhome`. Como as demais etapas, usa projeto e região explícitos e só roda com autorização do usuário.
4. **Desvio temporário (R-015, 06/12/2026).** Até a primeira promoção, o rewrite aponta para `neonurhome-preview`, a pedido do usuário, para exercitar o fluxo completo antes de existir conteúdo aprovado. O domínio mostra a prévia com aviso e `X-Robots-Tag: noindex`, e o endereço não deve ser divulgado. A reversão é obrigatória na primeira promoção: `provision.ps1 -Step hosting` (padrão `neonurhome`). Não se escreve aceite de conteúdo fictício para contornar o gate.
5. A aplicação continua sem depender do Hosting: nenhum SDK ou identificador do Firebase entra no código para isso. Ela já responde `Cache-Control: no-store` no HTML e na API, então o CDN do Hosting não guarda versão antiga depois de uma promoção ou retorno.

## Alternativas Consideradas

### Mapeamento de domínio do Cloud Run

Seria a opção mais simples, sem camada extra. **Rejeitada** porque não está disponível em `southamerica-east1` e é Preview; trocar de região contraria a ADR-001 §10, que exige economia substancial demonstrada para sair de São Paulo.

### Balanceador de carga global na frente do Cloud Run

Serve domínio e certificado na região. **Rejeitada** pelo custo recorrente (cerca de US$ 18/mês), desproporcional ao objetivo de custo próximo de zero.

### Manter só o endereço `*.run.app`

Zero configuração e zero custo. **Rejeitada** porque o usuário pediu o domínio próprio, que a casa divulgará.

### Separar o frontend no Hosting (hospedagem estática com CDN)

É o caminho que a ADR-001 já registrou como rejeitado para o início e como evolução futura. **Não adotada**: acrescentaria duas publicações a sincronizar, sem necessidade medida. O uso aqui é só de roteamento.

## Consequências

### Positivas

- Domínio próprio com HTTPS e redirecionamentos sem custo adicional nesta escala e sem trocar de região.
- Zero mudança no código da aplicação, na imagem ou nos contratos; promoção e retorno por digest continuam iguais.
- Reversível: apagar o rewrite ou apontá-lo para outro serviço não afeta o Cloud Run.

### Negativas

- **Cookies:** o Hosting remove todos os cookies das requisições encaminhadas ao Cloud Run, exceto `__session` ([documentação do Firebase](https://firebase.google.com/docs/hosting/manage-cache), confirmada em 06/12/2026). A sessão em cookie protegido da ADR-001 §16 só funciona pelo domínio com esse nome de cookie, ou por outra solução.
- **Cache:** respostas dinâmicas do Cloud Run só entram no CDN com `Cache-Control: public` e `s-maxage`; sem isso o padrão é privado. Quem alterar os cabeçalhos da aplicação precisa saber que há um CDN na frente.
- Mais um componente no caminho da requisição e na operação (DNS, certificado, rewrite). O `app-casa-repouso.web.app` também passa a servir a produção.
- O domínio entra nos domínios autorizados do Firebase Authentication quando houver login (feature futura).
- Enquanto durar o desvio R-015, o domínio exibe a prévia, e não a produção, e há conteúdo provisório identificado em um endereço próprio.

### Caminho de Migração / Evolução Futura

- **Ao especificar o login Google:** a feature DEVE tratar o cookie `__session`, o encaminhamento do domínio e a lista de domínios autorizados do Firebase Auth. O Constitution Check dela deve verificar este item. Se a sessão não puder usar `__session`, reavaliar a alternativa do balanceador ou do mapeamento de domínio.

  **Atualização (ADR-010, 2026-12-06):** o cookie `__session` foi adotado para a sessão própria da equipe. Não há lista de domínios autorizados do Firebase Auth, porque o Firebase Authentication não é usado; o domínio entra em `ACCESS_ALLOWED_ORIGINS` (verificação de `Origin`). O login real pelo domínio do Hosting continua a ser conferido no passo operacional posterior. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
- **Na primeira promoção para produção:** reverter o desvio R-015 (`provision.ps1 -Step hosting`, padrão `neonurhome`) e conferir `https://casaderepousobelotti.com.br/api/public/version`.
- **Se o mapeamento de domínio do Cloud Run chegar a disponibilidade geral em `southamerica-east1`:** reavaliar a remoção do Hosting para ter menos um componente.
- Se a medição ou o tráfego justificarem CDN, reconsiderar o Hosting estático da ADR-001, preservando o contrato da API e revisando sessões, cache e encaminhamento.

## Referências

- [Spec 002](../specs/002-deploy-landing/spec.md) e [plano](../specs/002-deploy-landing/plan.md) (R-014, R-015, R-016); tarefas T023, T024 e T028.
- [Firebase Hosting: cache e cookies](https://firebase.google.com/docs/hosting/manage-cache).
