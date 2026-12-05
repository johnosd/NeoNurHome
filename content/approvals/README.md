# Conferência de conteúdo e autorização de publicação

O perfil `belotti.preview.json` é uma prévia identificada. O exemplo de produção permanece reprovado. Nenhum destes arquivos comprova aceite da instituição.

Antes da publicação oficial, o responsável da casa deve conferir nome, textos, descrição de cada espaço/equipe, WhatsApp e titularidade, telefone consultável, endereço e horários; fotos reais dos espaços/equipe, vídeo e capa; descrições alternativas e autorização de uso institucional de todas as pessoas/mídias. Não enviar documentos de autorização ou dados privados para o diretório público.

Registrar a conferência em documento privado com data, responsável, versão/hash dos materiais conferidos e referência ao aceite verificável. A aprovação de conteúdo, a entrega técnica e a publicação efetiva são eventos distintos. Não escrever aprovação ou assinatura fictícia para passar testes.

Quando os materiais existirem, preparar `content/belotti.production.json`, preencher `approval.confirmed=true` e uma `approval.reference` relativa à pasta do perfil (por exemplo `approvals/conferencia-AAAA-MM-DD.md`). O arquivo referenciado deve existir, ter conteúdo e ficar fora dos diretórios públicos. Guardar apenas o mínimo necessário no repositório; comprovantes com dados pessoais ficam no local privado acordado com a instituição.

Os gates automáticos verificam configuração, paths e existência de arquivos; não reconhecem a veracidade de fotos, titularidade de WhatsApp ou legitimidade de uma assinatura. Essa conferência é humana. Metadados em branco, placeholders e contatos sintéticos devem ser removidos do candidato real antes da liberação.

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json
```

Promover a mesma imagem validada, com configuração própria do ambiente e somente após conferir conta do cliente, permissões, região, custo e autorização. Nesta feature não há provisionamento, banco clínico ou login. Contatos e mídias reais continuam pendentes em 04/12/2026.
