# Backlog

Painel de prioridades e status de features/bugs geridas pelo sistema sdd-*.

Atualizado em 2026-12-04. Landing implementada e validada localmente; 18/18 tarefas. Convergência ainda não executada. Publicação e aceite aguardam materiais reais e validações remotas. Os demais itens aguardam especificação.

## Features

Ordem de desenvolvimento definida pelo usuário: landing institucional primeiro, seguida do login Google. Itens sem prefixo numérico ainda aguardam especificação e atribuição de identificador.

| Slug | Feature | Status | Spec | Progresso |
| --- | --- | --- | --- | --- |
| 001-landing-institucional | 1. Landing page responsiva da Casa Belotti | Implementada | [spec.md](../.sdd/specs/001-landing-institucional/spec.md) | 18/18 (100%) |
| login-google | 2. Acesso da equipe com Google via Firebase Authentication | Priorizada — a especificar | — | Não iniciada |

### Landing institucional

- Especificação: [001-landing-institucional](../.sdd/specs/001-landing-institucional/spec.md).
- Planejamento: [plano](../.sdd/specs/001-landing-institucional/plan.md), [tarefas](../.sdd/specs/001-landing-institucional/tasks.md) e [handoff](../.sdd/specs/001-landing-institucional/handoff.md).
- Execução: [evidências](../.sdd/specs/001-landing-institucional/evidence.md), 14 testes frontend, 18 Python e 15 E2E verdes; contratos íntegros e imagem local validada. Próximo gate: `sdd-converge`; publicação bloqueada até conteúdo real aprovado, contas/custos e autorização.
- Ação do usuário pendente: **U001**, enviar fotos/vídeos para `frontend/public/media/` e avisar para integração; detalhes em [tasks.md](../.sdd/specs/001-landing-institucional/tasks.md). O progresso 18/18 corresponde às tarefas técnicas já executadas.
- Seguir a estrutura e a identidade do [wireframe v2](../.docs/design-system/wireframes/wireframes-casa-belotti-v2.html): apresentação da casa, estrutura/espaços, contato e acesso da equipe.
- Validar textos, contatos, fotos e demais mídias com a casa; substituir conteúdo demonstrativo antes da publicação.
- Validar apresentação e navegação em celular, tablet e computador.
- Decisões da entrevista de 04/12/2026: prévia com conteúdo provisório identificado e publicação somente após validação dos materiais reais; contato principal via WhatsApp sem formulário; “Acesso da equipe” informa que o acesso está em preparação, sem simular login.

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
| 2026-12-05 | Python — padronização em uv | Substituído `pip install` no Docker por `uv pip sync --system --require-hashes`; uv 0.11.29 montado temporariamente a partir da imagem oficial fixada por digest. CI instala uv por setup-uv fixado por SHA; ambiente local/CI criado por `uv venv` e sincronizado com hashes obrigatórios. Locks e versões preservados. Ambiente novo: 18 testes backend, Ruff e contratos íntegros; build Docker e smoke HTTP aprovados, runtime não root sem uv/Node/pytest. YAML do CI validado localmente; execução remota não realizada. |
| 2026-12-04 | Landing — nome institucional | Nome exibido atualizado para “Casa de Repouso Belotti” nas configurações, textos, título e rótulos acessíveis. Textos provisórios usam o nome configurado; quebra do título ajustada para celular com texto ampliado. Typecheck/lint/build, 16 testes frontend, 15 E2E e trava íntegra; smoke da imagem local aprovado e prévia atualizada em 18880. |
| 2026-12-04 | Landing — localização e contato | Incluída seção “Encontre a casa” com mapa incorporado, endereço Rua São Geraldo, 150, bairro Nossa Senhora do Carmo, Contagem/MG, horário de segunda a sexta das 8h às 18h e WhatsApp (31) 98461-6431, fornecidos pelo usuário. Links de WhatsApp e Maps, layout responsivo e CSP limitada à origem do iframe; sem SDK/chave ou serviço pago provisionado. Typecheck/lint/build, 16 testes frontend, 18 Python, 15 E2E e trava íntegra; mapa real conferido em 390/768/1440 px e imagem local atualizada em 18880. |

## Bugs

| Slug | Título | Fase Atual | Veredito/Status | Próximo Passo | Última Atualização |
| --- | --- | --- | --- | --- | --- |
