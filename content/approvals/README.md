# Conferência de conteúdo e autorização de publicação

O perfil `belotti.preview.json` é uma prévia identificada. O exemplo de produção permanece reprovado. Nenhum destes arquivos comprova aceite da instituição.

Antes da publicação oficial, o **solicitante do projeto** (quem faz a ponte com a casa e aprova o conteúdo, [ADR-007, emenda de 07/12/2026](../../.sdd/adr/ADR-007-publicacao-landing-previa-por-link.md)) deve conferir nome, textos, descrição de cada espaço/equipe, WhatsApp e titularidade, telefone consultável, endereço e horários; fotos reais dos espaços/equipe, vídeo e capa; descrições alternativas e autorização de uso institucional de todas as pessoas/mídias. Não enviar documentos de autorização ou dados privados para o diretório público.

**Atualização de conteúdo em 06/12/2026:** por decisão do cliente, a foto coletiva da equipe foi retirada e não integra mais a lista de materiais exigidos. Conferir os textos baseados no `sobre.md`, as três fotos recebidas dos ambientes e os retratos individuais dos responsáveis. `Responsavel1.jpeg` foi identificado pelo usuário como Douglas Alexandre; a segunda responsável é Daiane Belotti, cuja foto continua pendente. A prévia não substitui a conferência de uso público das imagens e do conteúdo.

Registrar a conferência em documento privado com data, responsável, versão/hash dos materiais conferidos e referência ao aceite verificável. A aprovação de conteúdo, a entrega técnica e a publicação efetiva são eventos distintos. Não escrever aprovação ou assinatura fictícia para passar testes.

Quando os materiais existirem, preparar `content/belotti.production.json`, preencher `approval.confirmed=true` e uma `approval.reference` relativa à pasta do perfil (por exemplo `approvals/conferencia-AAAA-MM-DD.md`). O arquivo referenciado deve existir, ter conteúdo e ficar fora dos diretórios públicos. Guardar apenas o mínimo necessário no repositório; comprovantes com dados pessoais ficam no local privado acordado com a instituição.

## Formato do registro de aceite (002-deploy-landing, ADR-007)

O repositório é **público** e o registro viaja dentro da imagem de produção. Ele contém **somente**:

```text
Conferência de conteúdo — Casa de Repouso Belotti
Data: AAAA-MM-DD
Conferente: solicitante do projeto, em nome da casa (papel, sem nome)
Comprovante privado: declaração do solicitante do projeto em AAAA-MM-DD de que aprovou o conteúdo como está
site-sha256: <64 caracteres hexadecimais>
```

Nunca incluir nomes, assinaturas, documentos, telefones pessoais ou outros dados pessoais.

A linha `site-sha256` vincula o aceite ao conteúdo conferido. É o SHA-256 do objeto `site` de `belotti.production.json`, em JSON canônico com chaves ordenadas, sem espaços e UTF-8. Se qualquer texto, contato ou mídia do perfil mudar depois da conferência, o hash deixa de bater e a produção recusa iniciar (`content-not-approved`), assim como o gate de promoção. Para calcular o hash do perfil atual:

```powershell
.\.venv\Scripts\python.exe -c "import json,sys; sys.path.insert(0,'backend'); from app.release_gate import site_digest; print(site_digest(json.load(open('content/belotti.production.json',encoding='utf-8'))['site']))"
```

Calcule o hash **depois** da conferência, sobre exatamente o conteúdo que o solicitante aprovou. Para conferir o pacote completo, use `publication:check` (abaixo) ou o gate dentro da imagem: `docker run --rm <imagem> python -m app.release_gate --config /app/content/belotti.production.json --static /app/frontend/dist`.

Os gates automáticos verificam configuração, paths e existência de arquivos; não reconhecem a veracidade de fotos, titularidade de WhatsApp ou legitimidade de uma assinatura. Essa conferência é humana. Metadados em branco, placeholders e contatos sintéticos devem ser removidos do candidato real antes da liberação.

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json
```

Promover a mesma imagem validada, com configuração própria do ambiente e somente após conferir conta do cliente, permissões, região, custo e autorização. Nesta feature não há provisionamento, banco clínico ou login. Contatos e mídias reais continuam pendentes em 04/12/2026.

**Atualização (002-deploy-landing, 05/12/2026):** a promoção é feita pelo workflow manual `Release` (`action=promote`, `target=production`). Ele usa a imagem servida pela prévia, roda o gate dentro dela antes de qualquer implantação e só troca o tráfego após a verificação. A primeira publicação oficial ainda não ocorreu.

## Conteúdo novo da 003-landing-seo-conversao (06/12/2026)

Estes campos ficam dentro de `site` e, portanto, **entram no `site-sha256`**: qualquer mudança neles exige nova conferência e novo hash. O solicitante deve conferir e aprovar (colhendo a opinião da casa, se quiser):

- `hero.tagline` (proposta local do topo) e `contact.whatsappMessage` (mensagem pronta do WhatsApp);
- `seo.title`, `seo.description`, `seo.siteUrl`, o endereço estruturado em `seo.localBusiness` (rua, cidade, UF, **CEP**, horários) e, se houver, `seo.shareImage`;
- `privacy`: controlador, contato, data e parágrafos. Há um texto padrão provisório (controlador = nome e endereço da casa; contato = WhatsApp e e-mail do material `sobre.md`); o solicitante deve confirmar CNPJ e contato público com a casa;
- `measurement` (IDs de GA4 e Google Ads): preenchido só quando a medição for ativada, com contas sob titularidade da instituição.

Regras do gate (`python -m app.release_gate`): bloqueiam `invalid-conversion-content`, `invalid-measurement` e `missing-privacy-notice` (IDs de medição sem aviso de privacidade completo). Só alertam, sem bloquear, `measurement-disabled`, `seo-incomplete` e `seo-address-mismatch`. **A medição não está ativada**: o conteúdo atual tem `measurement: null`. O texto de privacidade padrão (`privacy`) já está no conteúdo, redigido em 06/12/2026 a pedido do usuário como modelo provisório: **não é parecer jurídico**. Falta confirmar com a casa o controlador (razão social/CNPJ) e o contato público, e a revisão de quem responde pela LGPD. O conferente deve rever `tagline`, `whatsappMessage` e `seo.*`, que o usuário já aprovou em 06/12/2026, e então registrar o aceite formal com o novo `site-sha256`.

**Indexação:** a produção é indexável por padrão (`robots.txt` com `Allow: /`, canônico, `sitemap.xml`). Promover a produção antes de querer aparecer no Google a deixa indexável.

## Ajustes de conteúdo de 07/12/2026 (feature 005): nova conferência necessária

Por pedido da casa, mudaram em `belotti.preview.json` **e** em `belotti.production.json`: o texto "Sobre" (`institution.about`, agora em três blocos), o horário (`contact.hours` e `seo.localBusiness.openingHours`, para 7:00–19:00), a `seo.description` (sem "diária"; passa a citar moradia temporária e Day Use) e a remoção de `hero.tagline`. Os serviços e a seção Day Use também mudaram no código. Tudo isso entra no `site-sha256`.

**Atualização (07/12/2026):** o solicitante aprovou este conteúdo e o registro `conferencia-2026-12-07.md` foi gravado com o novo hash; a produção foi promovida. O texto abaixo descreve a situação antes dessa aprovação.

O registro `conferencia-2026-12-06.md` **não foi alterado** e deixa de valer para a produção: o gate (`python -m app.release_gate`) acusa a aprovação desatualizada (`content-not-approved`) e a promoção fica bloqueada. Para promover, o solicitante do projeto deve aprovar o novo conteúdo e o registro deve ser regravado com o novo hash (`site-sha256`). Isso não foi feito nesta feature.

## Como ativar a medição depois (IDs não informados)

Os IDs de GA4 e Google Ads **não foram informados** e a medição está desligada (`measurement: null` no conteúdo). Quando a casa criar as contas, a ativação é só preencher o bloco `site.measurement` do perfil de produção (`content/belotti.production.json`; o exemplo em `belotti.production.example.json` mostra o formato, com valores `PREENCHER-DEPOIS` que o gate recusa de propósito):

```json
"measurement": { "ga4Id": "G-XXXXXXXXXX", "adsId": "AW-123456789", "adsConversionLabel": "<rótulo>" }
```

Depois disso: regerar o `site-sha256` do aceite (o bloco entra no hash), rodar o gate (`python -m app.release_gate`) e promover pela feature de deploy. Não há variável de ambiente: os IDs são conteúdo versionado e conferido (ADR-008). Os IDs não são segredo, mas nunca usar IDs reais em testes ou fixtures.
