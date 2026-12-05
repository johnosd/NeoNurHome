# Conferência de conteúdo e autorização de publicação

O perfil `belotti.preview.json` é uma prévia identificada. O exemplo de produção permanece reprovado. Nenhum destes arquivos comprova aceite da instituição.

Antes da publicação oficial, o responsável da casa deve conferir nome, textos, descrição de cada espaço/equipe, WhatsApp e titularidade, telefone consultável, endereço e horários; fotos reais dos espaços/equipe, vídeo e capa; descrições alternativas e autorização de uso institucional de todas as pessoas/mídias. Não enviar documentos de autorização ou dados privados para o diretório público.

Registrar a conferência em documento privado com data, responsável, versão/hash dos materiais conferidos e referência ao aceite verificável. A aprovação de conteúdo, a entrega técnica e a publicação efetiva são eventos distintos. Não escrever aprovação ou assinatura fictícia para passar testes.

Quando os materiais existirem, preparar `content/belotti.production.json`, preencher `approval.confirmed=true` e uma `approval.reference` relativa à pasta do perfil (por exemplo `approvals/conferencia-AAAA-MM-DD.md`). O arquivo referenciado deve existir, ter conteúdo e ficar fora dos diretórios públicos. Guardar apenas o mínimo necessário no repositório; comprovantes com dados pessoais ficam no local privado acordado com a instituição.

## Formato do registro de aceite (002-deploy-landing, ADR-007)

O repositório é **público** e o registro viaja dentro da imagem de produção. Ele contém **somente**:

```text
Conferência de conteúdo — Casa de Repouso Belotti
Data: AAAA-MM-DD
Conferente: responsável pela casa (papel, sem nome)
Comprovante privado: <identificador do comprovante no local privado acordado>
site-sha256: <64 caracteres hexadecimais>
```

Nunca incluir nomes, assinaturas, documentos, telefones pessoais ou outros dados pessoais.

A linha `site-sha256` vincula o aceite ao conteúdo conferido. É o SHA-256 do objeto `site` de `belotti.production.json`, em JSON canônico com chaves ordenadas, sem espaços e UTF-8. Se qualquer texto, contato ou mídia do perfil mudar depois da conferência, o hash deixa de bater e a produção recusa iniciar (`content-not-approved`), assim como o gate de promoção. Para calcular o hash do perfil atual:

```powershell
.\.venv\Scripts\python.exe -c "import json,sys; sys.path.insert(0,'backend'); from app.release_gate import site_digest; print(site_digest(json.load(open('content/belotti.production.json',encoding='utf-8'))['site']))"
```

Calcule o hash **depois** da conferência, sobre exatamente o conteúdo que a casa aprovou. Para conferir o pacote completo, use `publication:check` (abaixo) ou o gate dentro da imagem: `docker run --rm <imagem> python -m app.release_gate --config /app/content/belotti.production.json --static /app/frontend/dist`.

Os gates automáticos verificam configuração, paths e existência de arquivos; não reconhecem a veracidade de fotos, titularidade de WhatsApp ou legitimidade de uma assinatura. Essa conferência é humana. Metadados em branco, placeholders e contatos sintéticos devem ser removidos do candidato real antes da liberação.

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json
```

Promover a mesma imagem validada, com configuração própria do ambiente e somente após conferir conta do cliente, permissões, região, custo e autorização. Nesta feature não há provisionamento, banco clínico ou login. Contatos e mídias reais continuam pendentes em 04/12/2026.

**Atualização (002-deploy-landing, 05/12/2026):** a promoção é feita pelo workflow manual `Release` (`action=promote`, `target=production`). Ele usa a imagem servida pela prévia, roda o gate dentro dela antes de qualquer implantação e só troca o tráfego após a verificação. A primeira publicação oficial ainda não ocorreu.
