# Data model — conteúdo público da landing

Não criar tabelas ou migrações nesta feature. O formato tipado inicial está em `frontend/src/features/landing/types.ts`; o backend implementará validação equivalente e projeção explícita.

## Configuração interna

Arquivo JSON selecionado por `PUBLIC_SITE_CONFIG`, fora de `frontend/public/` e de qualquer mount estático. Forma: `{ "site": PublicSiteConfiguration, "approval": { "confirmed": boolean, "reference": string|null } }`.

- `site.schemaVersion`: inteiro literal 1.
- `site.preview`: informado no tipo, mas calculado pelo servidor a partir de `APP_STAGE`; nunca confiar nesse campo do arquivo/navegador para permitir produção.
- `site.institution`: `id`, `name`, `summary`, `about`, `teamDescription`, todos strings. Identificador institucional estável, sem seletor de casas nesta fase.
- `site.branding`: `logoLight` e `logoDark`, caminhos de assets públicos da marca.
- `site.contact`: `whatsappDigits`, `phoneLabel`, `address`, `hours`, strings ou null. WhatsApp somente dígitos com país, sem `+`; verificação sintática não comprova titularidade ou conta existente.
- `site.spaces`: lista de `{id,title,description,image}`; `image` é `{src,alt}` ou null.
- `site.teamImage`: imagem ou null; campo legado mantido por compatibilidade. Desde a decisão do cliente de 06/12/2026, a foto coletiva não é exibida nem obrigatória. Quando configurado, o arquivo ainda passa pelas validações de caminho/existência.
- `site.hero`: `poster` imagem ou null e `video` `{desktopSrc,mobileSrc}` ou null. `mobileSrc` pode ser null se uma versão aprovada atender às larguras previstas.
- `approval.confirmed/reference`: controle interno de aprovação e referência da conferência. NÃO retornar no endpoint público. Booleano/referência não comprovam sozinhos aceite humano.

## Validações

Preview permite mídia e contatos pendentes, mantendo marca/estrutura legíveis e aviso global visível; áreas ausentes têm indicação específica. Produção exige aprovação registrada, campos institucionais/contato completos, logos, fotos dos espaços, apresentação textual da equipe, capa e vídeo reais aprovados e assets disponíveis. A foto coletiva deixou de ser exigida em 06/12/2026; o cliente não a utilizará por rotatividade da equipe. O modo é derivado do ambiente; perfil incompleto não pode liberar produção.

Aceitar apenas URLs de mídia da própria aplicação em `/brand/` ou `/media/`, sem segmentos `..`, esquema externo, query ou fragmento; qualquer exceção futura precisa de decisão no plano pertinente. Texto é texto, não HTML arbitrário. Não há campos para credenciais, residentes ou configuração de faturamento; campos extras na configuração devem ser recusados ou explicitamente excluídos por modelo fechado.

## Conteúdo e evidência

- `content/belotti.preview.json`: criar em T002/T003 com pendências explícitas, sem números de telefone inventados e `approval.confirmed=false`.
- `content/belotti.production.example.json`: exemplo incompleto e reprovado por padrão; não constitui conteúdo apto a publicar.
- `content/approvals/README.md`: instruções para registrar conferência real; não preencher aprovação fictícia.
- Os dados de `frontend/tests/contracts/fixtures/001-landing.ts` são exclusivos de testes e não são fonte do perfil institucional.

Mudanças de conteúdo/arquivos geram nova versão candidata quando necessário. A promoção entre preview e produção usa o mesmo digest validado, com configuração própria do ambiente. Não pressupor que um asset ausente aparecerá por mudar uma variável.
