# Backlog

Painel de prioridades e status de features/bugs geridas pelo sistema sdd-*.

Atualizado em 2026-12-06. Landing implementada e conteúdo atualizado localmente; 21/21 tarefas técnicas. Convergência ainda não executada. Foto de Daiane e aceite institucional permanecem pendentes. O andamento do deploy é registrado na feature 002; esta atualização de conteúdo não realizou publicação.

## Features

Ordem de desenvolvimento definida pelo usuário: landing institucional primeiro, seguida do login Google. Itens sem prefixo numérico ainda aguardam especificação e atribuição de identificador.

| Slug | Feature | Status | Spec | Progresso |
| --- | --- | --- | --- | --- |
| 001-landing-institucional | 1. Landing page responsiva da Casa Belotti | Implementada | [spec.md](../.sdd/specs/001-landing-institucional/spec.md) | 21/21 (100%) |
| 002-deploy-landing | 1.1. Deploy da landing: prévia na nuvem e promoção manual para produção | Convergência Pendente | [spec.md](../.sdd/specs/002-deploy-landing/spec.md) | 28/30 (93.33%) |
| 003-landing-seo-conversao | 1.2. Landing: SEO técnico, CTA de WhatsApp e medição de conversão com consentimento | Convergida | [spec.md](../.sdd/specs/003-landing-seo-conversao/spec.md) | 39/39 (100%) |
| login-google | 2. Acesso da equipe com Google via Firebase Authentication | Priorizada — a especificar | — | Não iniciada |

### Landing institucional

- Especificação: [001-landing-institucional](../.sdd/specs/001-landing-institucional/spec.md).
- Planejamento: [plano](../.sdd/specs/001-landing-institucional/plan.md), [tarefas](../.sdd/specs/001-landing-institucional/tasks.md) e [handoff](../.sdd/specs/001-landing-institucional/handoff.md).
- Execução: [evidências](../.sdd/specs/001-landing-institucional/evidence.md), 19 testes frontend, 27 Python e 24 E2E verdes; contratos íntegros e nova imagem local validada. Textos curtos da Belotti, três fotos dos ambientes, retrato de Douglas e apresentação de Daiane integrados; foto coletiva dispensada pelo cliente. Próximo gate: `sdd-converge`; publicação depende de conteúdo aprovado e autorização.
- Ação do usuário pendente: **U001**, enviar a foto de Daiane Belotti; detalhes em [tasks.md](../.sdd/specs/001-landing-institucional/tasks.md). O progresso 21/21 corresponde às tarefas técnicas já executadas.
- Seguir a estrutura e a identidade do [wireframe v2](../.docs/design-system/wireframes/wireframes-casa-belotti-v2.html): apresentação da casa, estrutura/espaços, contato e acesso da equipe.
- Validar textos, contatos, fotos e demais mídias com a casa; substituir conteúdo demonstrativo antes da publicação.
- Validar apresentação e navegação em celular, tablet e computador.
- Decisões da entrevista de 04/12/2026: prévia com conteúdo provisório identificado e publicação somente após validação dos materiais reais; contato principal via WhatsApp sem formulário; “Acesso da equipe” informa que o acesso está em preparação, sem simular login.

### Deploy da landing

- Especificação: [002-deploy-landing](../.sdd/specs/002-deploy-landing/spec.md), entrevista de 05/12/2026.
- Recorte: prévia na nuvem atualizada automaticamente, por link não divulgado e com noindex; promoção manual da mesma imagem para produção, bloqueada até o aceite registrado do conteúdo; retorno manual ensaiado; alerta de orçamento em R$ 15/75/150; retenção de 10 imagens.
- Projeto `app-casa-repouso`, endereço padrão do Cloud Run e mínimo zero de instâncias até o login. Exige emenda à ADR-001 e conciliação do "acesso restrito" da ADR-002 no plano.
- A feature conclui sem publicar a produção. A primeira publicação oficial é um passo operacional posterior, condicionado à U001 e ao aceite da casa.

### Landing — SEO e conversão

- Origem: avaliação [`landing-preparada-google-ads-seo-conversao`](../.sdd/assessments/landing-preparada-google-ads-seo-conversao/decision.md) (`go`, 06/12/2026); roda em paralelo ao login Google.
- Especificação: [003-landing-seo-conversao](../.sdd/specs/003-landing-seo-conversao/spec.md). P1 CTA de WhatsApp (topo, cabeçalho, flutuante, mensagem pré-preenchida); P2 GA4/Ads só em produção e só após aceite de cookies, mais `/privacidade`; P3 SEO técnico (HTML sem JS, JSON-LD, robots/sitemap, canônico).
- Preserva os contratos C01–C03 da 001: H1 = nome e botão de contato sem mensagem.
- A seguir: 004 — conteúdo de conversão (serviços, depoimentos, FAQ, faixa de preço), a especificar após aprovação de conteúdo pela casa.

### Login Google

- Implementar autenticação Google via Firebase; o login por usuário/senha/perfil do wireframe é apenas demonstrativo.
- Autorizar acesso no backend somente a profissionais com vínculo interno ativo e perfil atribuído pelo gestor autorizado. Autenticação Google não concede acesso automaticamente.
- Prever sessão protegida, saída e troca de conta em aparelhos próprios ou compartilhados, preservando identidade interna independente do provedor.
- Validar o destino interno de retorno após login e preservar a privacidade dos dados assistenciais; integrar o retorno por QR quando o fluxo de residentes existir.
- **Pendente de confirmação:** todos os profissionais terão conta Google individual ou será necessário manter e-mail/senha como alternativa.
- Especificar o cadastro inicial do gestor e os detalhes de sessão antes da implementação correspondente. Distinguir testes simulados da validação real com Google/Firebase.

Referências: [roadmap](../.docs/brainstorm/roadmap-2026-12-04.md) e [ADR-001 — emenda de landing e login Google](../.sdd/adr/ADR-001-aplicacao-unificada-no-cloud-run.md#emenda-aceita--landing-primeiro-e-login-google).

## Melhorias Ad-hoc

| Data | Área | Resumo |
| --- | --- | --- |
| 2026-12-06 | Landing — logo maior e foto da Daiane | Logo do cabeçalho ampliado em duas rodadas (desktop 160×62→336×119; ≤1280px 270; ≤1200px 230; ≤1000px 105→210; ≤480px 130→150×53; ≤389px 128×45) e atributos `width/height` do `<img>` e do shell de `seo.py` alinhados. Faixas intermediárias existem porque o logo cheio quebrava o menu em 1000–1280px; no celular o limite é o que cabe com WhatsApp na mesma linha (150px a 390px; 160px estourava em 1px e empurrava o menu para a 2ª linha). A pedido do usuário, o botão "Menu +" do celular virou ícone de 3 riscos (X quando aberto), mantendo `aria-label` "Menu"/"Fechar menu" (o E2E localiza por esse nome) e alvo de toque de 48px; o espaço liberado permitiu o logo maior. `Responsavel2.jpeg` (informada pelo usuário como Daiane Belotti) movida de `frontend/public/` para `frontend/public/media/` e ligada ao card existente em `ResponsiblesSection.tsx` (alt por função, sem descrição visual); provenance atualizada; teste E2E `content-media.spec.ts` agora exige a foto carregada em vez do placeholder. `area-externa.jpeg` e `posto-enfermagem.jpeg` NÃO aplicadas: são fotos em retrato e entrariam na grade de 3 colunas (5 cards), mudança de estrutura que aguarda maquete/aprovação. Validado: typecheck, Biome, Vitest 128/128 (1 falha intermitente numa 1ª execução, não reproduzida em 2 reexecuções), pytest 238 passed/31 skipped (PostgreSQL sem `TEST_DATABASE_URL`), ruff, build, Playwright 51/51 (390/768/1440). |
| 2026-12-06 | Landing — Instagram | Incluído o perfil `@casa_de_repouso_belotti`, informado no `sobre.md`, no contato e no rodapé, com destino `https://www.instagram.com/casa_de_repouso_belotti/`, nova aba e `noopener noreferrer`. Sem embed ou acesso à conta. `npm.cmd --prefix frontend run typecheck`, `run lint`, `test` (19 verdes) e `run build` aprovados; trava de 001 íntegra e detector visual sem achados. Chromium verificou os dois destinos e responsividade em 390/768/1440 px, inclusive texto a 200%; capturas desktop/mobile revisadas. Imagem `neonurhome:001-instagram-20261206` construída, smoke HTTP aprovado e prévia em `http://127.0.0.1:18881`, contêiner `belotti-001-instagram-20261206`; anterior preservado parado. ID `sha256:65538b0706292df941dabae0027e8688aa1ff4d693c9c09109c1c3981f7ba944`. Nenhum commit ou deploy remoto. |
| 2026-12-05 | Ambiente — Firebase Authentication | Após configuração pelo usuário, API confirmou provedor Google habilitado e `localhost` entre os domínios autorizados. Client ID/segredo presentes no provedor, sem exposição ou cópia para o `.env`. Guia atualizado com o host de futuros testes; login, sessão e autorização no aplicativo ainda não implementados nem validados. Nenhuma configuração remota alterada nesta conferência. |
| 2026-12-05 | Ambiente — credenciais R2 | Após preenchimento do `.env` pelo usuário, validado endpoint S3/Account ID e acesso real com SigV4: `ListObjectsV2` respondeu HTTP 200. Sem dependências adicionais, alteração de objetos ou exposição de credenciais/nomes de arquivos. Guia atualizado; escrita, escopo do token, acesso público, backups e integração no aplicativo não verificados. |
| 2026-12-05 | Ambiente de desenvolvimento | Criados `.env` local ignorado por Git/Docker, modelo sem segredos e guia de credenciais/carregamento via uv. Projeto `app-casa-repouso` confirmado ativo pelo gcloud; aplicativo Firebase “Casa Belotti Web” registrado e configuração Web salva apenas localmente. Consultas administrativas de Authentication retornaram 404; login Google, credenciais R2 e banco continuam pendentes. Carregamento do ambiente, paridade com o modelo, exclusão por Git/Docker, links e smoke FastAPI em preview verificados; sem alteração de código da aplicação, deploy ou provisionamento de infraestrutura paga. |
| 2026-12-05 | Landing — vídeos da hero | Integrados vídeos desktop/mobile enviados pelo usuário, com hero em largura total e texto sobreposto conforme referência. Derivados H.264 sem áudio/faststart (~1,54 MB e ~1,45 MB; redução de ~69%) e capa WebP de ~79 kB; originais preservados. Seleção por viewport, loop sem som, pausa, fallback e movimento reduzido verificados: 16 testes frontend, 18 Python e 18 E2E verdes, typecheck/lint/build e contratos íntegros; imagem e smoke locais aprovados. U001 parcialmente atendida; fotos/conferência e publicação permanecem pendentes. |
| 2026-12-05 | Landing — responsáveis pela casa | Incluída seção com os dois responsáveis, retrato local `Responsavel1.jpeg` e espaço “Foto em breve” para o segundo, preservando a seção geral da equipe. Nomes e apresentações permanecem identificados como pendentes; sem inventar qualificações ou links de perfil. Atalho no menu e quebra de navegação com texto ampliado. Typecheck/lint/build, 16 testes frontend, 15 E2E e trava íntegra; Chromium em 390/768/1440 px, zoom 200%, limiar de 1001 px e falha da foto conferidos. Prévia local; publicação e aceite final não realizados. |
| 2026-12-05 | Python — padronização em uv | Substituído `pip install` no Docker por `uv pip sync --system --require-hashes`; uv 0.11.29 montado temporariamente a partir da imagem oficial fixada por digest. CI instala uv por setup-uv fixado por SHA; ambiente local/CI criado por `uv venv` e sincronizado com hashes obrigatórios. Locks e versões preservados. Ambiente novo: 18 testes backend, Ruff e contratos íntegros; build Docker e smoke HTTP aprovados, runtime não root sem uv/Node/pytest. YAML do CI validado localmente; execução remota não realizada. |
| 2026-12-04 | Landing — nome institucional | Nome exibido atualizado para “Casa de Repouso Belotti” nas configurações, textos, título e rótulos acessíveis. Textos provisórios usam o nome configurado; quebra do título ajustada para celular com texto ampliado. Typecheck/lint/build, 16 testes frontend, 15 E2E e trava íntegra; smoke da imagem local aprovado e prévia atualizada em 18880. |
| 2026-12-04 | Landing — localização e contato | Incluída seção “Encontre a casa” com mapa incorporado, endereço Rua São Geraldo, 150, bairro Nossa Senhora do Carmo, Contagem/MG, horário de segunda a sexta das 8h às 18h e WhatsApp (31) 98461-6431, fornecidos pelo usuário. Links de WhatsApp e Maps, layout responsivo e CSP limitada à origem do iframe; sem SDK/chave ou serviço pago provisionado. Typecheck/lint/build, 16 testes frontend, 18 Python, 15 E2E e trava íntegra; mapa real conferido em 390/768/1440 px e imagem local atualizada em 18880. |

## Bugs

| Slug | Título | Fase Atual | Veredito/Status | Próximo Passo | Última Atualização |
| --- | --- | --- | --- | --- | --- |
