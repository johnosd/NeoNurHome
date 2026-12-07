# ADR-007: Publicação da landing — prévia por link, mínimo zero e perfil versionado

## Status

Aceita pelo usuário em 05/12/2026, durante a execução da feature [002-deploy-landing](../specs/002-deploy-landing/spec.md). O usuário confirmou as quatro decisões abaixo em perguntas estruturadas.

Atualiza a [ADR-001](ADR-001-aplicacao-unificada-no-cloud-run.md) (mínimo de instâncias em produção) e a [ADR-002](ADR-002-testes-locais-implantacao-verificavel.md) (acesso ao preview e revisão inicial sem tráfego). **Vale apenas para a fase em que a aplicação é só a landing pública**, sem login nem dados internos. As decisões originais voltam a valer integralmente quando essa condição deixar de existir.

Esta aceitação não comprova provisionamento, custo, publicação ou aceite de conteúdo.

## Data

2026-12-05 · America/Sao_Paulo.

## Contexto

A landing (feature 001) está pronta localmente, sem dados privados: só conteúdo institucional público, mídias autorizadas e um aviso de "acesso em preparação". A feature 002 leva essa imagem à nuvem. O desenho das ADRs vigentes foi pensado para a aplicação completa, com login, registros assistenciais e banco, e impõe à landing custos e atritos que não protegem nada nesta fase:

- **ADR-001 §5:** mínimo de uma instância pronta em produção, com custo ocioso recorrente. O motivo original era a rotina comercial da equipe, que não pode esperar a inicialização após horas sem uso. A landing pública não tem essa rotina interna. O objetivo de custo é "perseguir zero" com teto de R$ 150/mês.
- **ADR-002 §2:** preview com "acesso restrito". Os responsáveis da casa precisam abrir a prévia no celular para conferir textos, fotos e contatos, e restringir exigiria contas e configuração para pessoas não técnicas, sem dado privado a proteger.
- **ADR-002 §3.4:** publicar em revisão de produção "inicialmente sem tráfego". O Cloud Run não aceita `--no-traffic` na **criação** de um serviço: a primeira revisão recebe 100% do tráfego (documentação consultada via Context7 em 05/12/2026).
- **ADR-002 §3:** "construir uma vez e promover a mesma imagem". Para isso, o perfil de produção precisa chegar ao serviço sem reconstruir a imagem. O repositório GitHub é **público**.

## Decisão

1. **Mínimo zero em produção na fase de landing.** O serviço de produção roda com mínimo 0 e máximo 2 instâncias, aceitando espera de alguns segundos na primeira visita após inatividade. **Condição de retorno obrigatória:** a feature que introduzir login, uso interno ou dados da instituição DEVE restabelecer o mínimo de uma instância pronta em produção, conforme a ADR-001 §5, e contabilizar esse custo no teto.
2. **Prévia por link não divulgado.** O serviço de prévia é público, sem login, com `X-Robots-Tag: noindex, nofollow` em todas as respostas e o aviso de prévia já existente. O link não é segredo nem controle de acesso. **Condição de retorno obrigatória:** quando a prévia passar a conter login, dados internos ou qualquer dado não público, ela volta a ter acesso restrito, conforme a ADR-002 §2. Os dados de teste continuam fictícios.
3. **Primeira criação do serviço de produção.** Como a plataforma não permite criar o serviço sem tráfego, a primeira publicação cria o serviço diretamente. As salvaguardas são:
   - o gate de publicação roda **dentro da imagem candidata** antes de qualquer comando de implantação (`python -m app.release_gate`);
   - a URL é verificada logo após a criação;
   - se a verificação falhar, o acesso público é retirado imediatamente.

   Todas as promoções seguintes seguem a ADR-002: revisão sem tráfego, verificação pela URL da tag, troca de tráfego e revisão anterior marcada para retorno.
4. **Perfil de produção versionado na imagem.** `content/belotti.production.json` e o registro de aceite ficam versionados no repositório e são copiados para a imagem. O serviço escolhe o perfil por variável de ambiente (`APP_STAGE`, `PUBLIC_SITE_CONFIG`). O registro de aceite contém apenas data, papel do conferente, `site-sha256` (hash do conteúdo conferido) e referência a um comprovante privado. **Nunca** contém nomes, assinaturas, documentos ou dados pessoais, porque o repositório é público. Comprovantes ficam no local privado acordado com a instituição.

   **Atualização (emenda de 2026-12-07, nesta ADR):** quem confere e aprova o conteúdo para produção é o **solicitante do projeto**, que faz a ponte com a casa; o papel do conferente no registro passa a ser "solicitante do projeto, em nome da casa", e a declaração dele basta como comprovante. Ver a seção "Emenda aceita (2026-12-07)" abaixo.

## Alternativas Consideradas

### Manter mínimo de uma instância em produção desde já

Elimina a espera na primeira visita. **Rejeitada nesta fase** porque gera custo ocioso recorrente sem o requisito que o motivou: o público da landing tolera alguns segundos, e a equipe interna ainda não depende do serviço. Volta a valer com o login.

### Prévia restrita por IAM ou contas autorizadas

Atende ao texto original da ADR-002. **Rejeitada nesta fase** porque exige que os responsáveis da casa tenham contas e configuração para conferir uma página sem dados privados. O risco residual, alguém com o link ver conteúdo provisório identificado como tal, é aceito.

### Criar a produção antes, com uma imagem neutra de espera

Faria até a primeira publicação real passar por "sem tráfego, verificar, trocar". **Rejeitada** porque coloca no ar um endereço público vazio antes de haver conteúdo aprovado e acrescenta um passo e uma imagem extra, enquanto o gate na imagem já impede a criação com conteúdo inapto.

### Fornecer o perfil de produção fora do repositório (Secret Manager ou variável)

**Rejeitada** porque a imagem promovida deixaria de carregar o próprio conteúdo validado, enfraquecendo o "mesmo artefato" da ADR-002. Além disso, cada segredo exige um diretório de montagem próprio, enquanto o aceite precisa ficar ao lado do perfil, e acrescentaria serviço e custo para proteger um conteúdo que é público por natureza.

### Tornar o repositório privado

Reduziria a exposição do registro de aceite. **Não adotada** porque o registro já não contém dados pessoais e porque o Actions privado consome minutos que podem sair da franquia.

## Consequências

### Positivas

- O custo recorrente da landing tende a zero, dentro do objetivo "perseguir zero custo".
- A casa confere a prévia no celular apenas abrindo um link.
- A promoção carrega o conteúdo validado dentro da mesma imagem, identificada por digest. O gate e a inicialização em produção usam as mesmas regras.

### Negativas

- O primeiro visitante após inatividade pode esperar a inicialização. Uma instância mínima não estava garantindo alta disponibilidade de qualquer forma.
- Quem tiver o link da prévia vê conteúdo provisório. O `noindex` reduz, mas não impede, a descoberta.
- A primeira publicação de produção não passa por revisão sem tráfego. O risco é mitigado pelo gate prévio e pela retirada do acesso.
- Repositório público: o histórico de commits mostra quando e com qual hash o conteúdo foi aceito, sem identificar pessoas.
- As duas exceções têm data de validade atrelada a uma feature futura, que precisa lembrar de revertê-las.

### Caminho de Migração / Evolução Futura

- **Ao especificar o login Google** (ou qualquer uso interno): restabelecer o mínimo 1 em produção (ADR-001 §5), voltar a prévia a acesso restrito (ADR-002 §2) e registrar essa reversão na spec ou no plano da feature. O Constitution Check dessa feature deve verificar este item.

  **Atualização (ADR-010, 2026-12-06):** a restrição de acesso da prévia vale para dado real ou interno. A tela de entrada na prévia por link é permitida com contas fictícias. O mínimo 1 em produção volta quando houver banco e contas reais, e a feature 004 prepara a recusa por código de publicar com banco e mínimo 0. Ver [ADR-010](ADR-010-autenticao-prpria-por-usurio-senha.md).
- Se a espera na primeira visita prejudicar o contato de famílias, medido ou relatado, reavaliar o mínimo 1 antes do login, com custo dimensionado.
- Se a prévia vazar ou for indexada, retirar o acesso público e restringir sem esperar outra feature.

## Emenda aceita (2026-12-07) — quem aprova o conteúdo para produção

**Status:** aceita pelo usuário em 2026-12-07 ("eu sou quem aprova, pois eu que falo com o cliente"). Esclarece e atualiza a decisão 4 e as menções a "responsáveis da casa" no Contexto e nas Alternativas; não altera nenhuma outra decisão desta ADR.

**Contexto:** o texto original supunha que os responsáveis da casa conferissem e aprovassem o conteúdo. Na prática, o canal com a casa é o solicitante do projeto (o usuário), que já era quem declarava a aprovação (registro de 2026-12-06, "Comprovante privado: declaração do solicitante do projeto"). A regra passa a dizer isso explicitamente, para que processo, registro e gate não pareçam exigir uma aprovação direta da casa.

**Decisão:**

1. A **autoridade de aprovar o conteúdo de produção é o solicitante do projeto**. Ele pode colher a opinião da casa pela prévia por link (a prévia segue servindo para isso) e decide quando o conteúdo está aprovado.
2. O **registro de aceite** continua com o mesmo formato (data, conferente, `site-sha256`, comprovante privado), com estes valores: `Conferente: solicitante do projeto, em nome da casa (papel, sem nome)` e `Comprovante privado: declaração do solicitante do projeto em AAAA-MM-DD de que aprovou o conteúdo como está`. A declaração do solicitante basta como comprovante; não é preciso documento externo. Continua proibido incluir nomes, assinaturas, documentos ou dados pessoais, porque o repositório é público. O registro de 2026-12-06 permanece como está (já seguia este modelo).
3. **Não muda:** a amarração por `site-sha256`, o gate dentro da imagem (`content-not-approved` quando o hash não bate), a regra de que qualquer mudança de texto, contato ou mídia invalida a aprovação anterior, e a separação entre aprovação de conteúdo, entrega técnica, publicação e aceite comercial do cliente (Constitution, "Definição de pronto técnico"). Esta emenda **não** transforma a aprovação do solicitante em aceite comercial do cliente.
4. Quem aprova **responde por confirmar** o que os gates não verificam: veracidade de fotos e textos, titularidade do WhatsApp, e autorização de uso institucional das pessoas e mídias exibidas.
5. Uma aprovação só vale para o hash que ela cita. Quem implementa **nunca** escreve ou regrava o registro de aceite por conta própria: só depois de o solicitante dizer, para um conteúdo específico, que o aprova.

**Alternativa rejeitada:** exigir comprovante direto da casa (mensagem ou documento) em cada publicação. Rejeitada porque o solicitante já é o responsável pela relação e pela entrega; o registro ficaria mais pesado sem proteger nada que o gate já não proteja.

**Consequências:** o fluxo de promoção fica mais curto (aprovar → gravar hash → promover com autorização). O risco assumido: a casa não confirma diretamente cada texto; ele passa a depender do solicitante. A Constitution não nomeia o aprovador e **não precisou de emenda**; a regra de registrar separadamente "aceite do cliente" continua valendo.

**Documentos ajustados por esta emenda:** `content/approvals/README.md` (quem confere e formato do registro) e a nota de conteúdo da feature 005. A spec e o plano da feature 002 permanecem como histórico, sem reescrita.

## Referências

- [Spec 002](../specs/002-deploy-landing/spec.md), [plano](../specs/002-deploy-landing/plan.md) (R-001, R-004) e [research](../specs/002-deploy-landing/research.md) (R1, R4).
- [Cloud Run: rollouts, rollbacks e migração de tráfego](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration).
