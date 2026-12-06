# Evidências — 001-landing-institucional

**Atualização posterior da localização em 04/12/2026:** ver registro ao final. As contagens/medidas da entrega inicial abaixo são históricas; imagem e relatório E2E apontam para a revisão atual.

Observação: 04/12/2026, America/Sao_Paulo. Execução contínua autorizada. Repositório `J:\NeoNurHome`, sem Git/branch/SHA ou remoto inicializado. Esta é uma entrega técnica local; não é publicação ou aceite do cliente.

## Resultado e superfície

Landing responsiva, API pública restrita, conteúdo por configuração de runtime, metadados escapados, fallback de mídia, contato WhatsApp condicional e aviso acessível de acesso em preparação. Não foram criados banco, login, SDK Firebase/R2, filas, recursos de nuvem ou despesas contratadas.

Prévia local deixada em `http://127.0.0.1:18880`, contêiner `belotti-001-validation`. Executa com `PORT=9090`, UID 10001, sem Node/pytest no runtime. Para encerrar: `docker stop belotti-001-validation`. A porta 8080 já estava ocupada e o serviço existente foi preservado.

## Comandos e resultados finais

Executados da raiz, exceto quando indicado:

| Comando | Resultado observado |
|---|---|
| `npm.cmd --prefix frontend run typecheck` | Verde; também executado em cada build |
| `npm.cmd --prefix frontend run lint` | Verde, sem erros/warnings de lint |
| `npm.cmd --prefix frontend test` | 14/14 verdes, cinco arquivos; inclui 3 contratos |
| `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional` | 3/5 casos, dois arquivos, hashes/nomes íntegros |
| `.\.venv\Scripts\python.exe -m pytest backend/tests -q --basetemp=.test-tmp/final-formatted` | 18/18 verdes; um aviso não bloqueante de depreciação HTTPX no TestClient |
| `.\.venv\Scripts\python.exe -m ruff check backend scripts/smoke-image.py` | Verde |
| `.\.venv\Scripts\python.exe -m ruff format --check backend scripts/smoke-image.py` | Verde |
| `npm.cmd --prefix frontend run build` | Verde; JS 229.879 bytes e CSS 10.634 bytes |
| `npm.cmd --prefix frontend run test:e2e` | 15/15 verdes em Chromium, sem retries; 390/768/1440 px |
| `docker build -q -t neonurhome:001-landing .` | Imagem final criada; imagens base fixadas por digest |
| `docker run --detach --name belotti-001-validation -e PORT=9090 -p 127.0.0.1:18880:9090 neonurhome:001-landing` | Imagem final em execução local |
| `python scripts/smoke-image.py http://127.0.0.1:18880` | HTML, API, JS/CSS, fontes, marca e 404 restritos verdes |
| `docker run --rm -e APP_STAGE=production neonurhome:001-landing` | Recusa esperada, exit 3: conteúdo/aprovação/contatos/mídias pendentes |
| `npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.example.json` | Recusa esperada, exit 1; exemplo continua reprovado |

O aviso experimental de strip-types no Node 22.16 não é falha de publicação. O workflow YAML foi lido/validado estruturalmente; não houve execução remota. Actions fixadas a SHAs obtidos de refs públicas, com `contents: read`, sem deploy/segredos.

## Rastreabilidade por requisito

| Requisitos | Evidência e limite |
|---|---|
| FR-001, FR-002, FR-003, FR-004, FR-019, SC-001, SC-002 | C01, HTTP/escape de metadados e E2E real da prévia: página pública, navegação interna, identidade e títulos; sem login |
| FR-005, FR-016 | C02 e capturas: prévia/áreas pendentes identificadas, sem telefone/foto/pessoas inventados |
| FR-006, FR-007, FR-008, SC-006 | Unidades de mídia e E2E: vídeo sintético local sem áudio, reprodução/pausa, reduced-motion inicial estático e fallback por 404. Não comprova vídeo institucional real |
| FR-009, FR-010, FR-011, FR-020, SC-003 | C01/C02, unidades e E2E: dígitos válidos, link correto, número consultável e texto sem confirmação de envio. Destino interceptado no contexto do browser; não envia mensagem nem comprova titularidade |
| FR-012, FR-013, SC-005, SC-008 | Teste DOM e E2E teclado: dois pontos de acesso, aviso anunciado, fechamento e continuidade; nenhum formulário/senha/perfil/sessão |
| FR-014, FR-015, SC-004 | E2E/capturas em três larguras, sem overflow; navegação/foco por teclado; ampliação do texto a 200% pela fonte raiz. Não é prova de dispositivo físico, leitor de tela ou zoom nativo de cada browser |
| FR-017, SC-007 | C03, CLI e startup produtivo recusam conteúdo incompleto. Pacote sintético completo cobre caminho positivo somente em testes. **Conferência humana dos materiais reais continua pendente e bloqueia publicação oficial** |
| FR-018 | Projeção/snapshot HTTP, exclusão de sentinelas privadas, configuração fora dos mounts, 404 de arquivos internos, paths seguros e diagnóstico sanitizado; não há dados assistenciais nesta feature |

## Imagem, desempenho e assets

[image-validation.json](image-validation.json) registra o digest final, tamanho, UID, porta, recusa produtiva e SHA-256 de JS/CSS comparados entre build local e imagem em execução. Nenhuma imagem foi enviada a registry remoto.

[local-performance.json](local-performance.json) registra uma única observação Chromium no contêiner local já iniciado: heading público disponível em 114 ms, viewport 1440 sem overflow. Não é benchmark, cold start Cloud Run, SLA, carga concorrente ou medida da página final com vídeo/fotos reais. O orçamento da mídia real continua a ser conferido quando os arquivos chegarem.

Fontes extraídas das referências e convertidas/subsetadas em WOFF2; licenças OFL preservadas. Logos otimizados do kit fornecido, com origem embutida. [assets-provenance.json](assets-provenance.json) tem origens/hashes. Não há imagem de stock apresentada como foto da instituição. O vídeo E2E é uma cor sólida de dois segundos, sem áudio, exclusivo dos testes.

## Conferência visual

[Celular](screenshots/landing-width-390.png), [tablet](screenshots/landing-width-768.png), [desktop](screenshots/landing-width-1440.png) e capturas `zoom-width-*.png` revisados. A primeira rodada detectou overflow no tablet ampliado; o layout compacto até 1000 px corrigiu a falha. A revisão independente solicitou SVGs no lugar de setas tipográficas; correção aplicada e veredicto posterior `ship` restrito a esse ajuste. Paleta, tipografia e estrutura preservadas.

O detector rodou uma vez: dois avisos genéricos de fontes comuns, aceitos porque Fraunces/Inter pertencem ao design aprovado. A conexão do navegador integrado não estava exposta; testes e capturas usaram Playwright local. Não houve aprovação do cliente por essa revisão interna.

## Iterações e pendências

- Compatibilidade FastAPI/OpenTelemetry corrigida com pin 1.45.3; locks consumidos localmente e na imagem Linux.
- Diretório temporário pytest e comando Python do Playwright ajustados para Windows; falhas ambientais iniciais não foram contabilizadas como provas do produto.
- Interceptação de popup corrigida de page para contexto e casos afetados repetidos; suíte final integral verde, sem classificar falha como flake.
- Teste adicional confirma que erro de codificação no comprovante privado não revela seu conteúdo no diagnóstico.
- **Publicação bloqueada:** faltam textos finais, contatos, fotos/vídeo/capa autorizados e aprovação real. Não criar perfil de produção aprovado fictício.
- **Remoto não comprovado:** contas/faturamento/grants, custos, Cloud Run, CI GitHub, domínio/HTTPS, serviços Firebase/R2/SQL e aceite. Esses serviços não foram necessários para a entrega pública local.
- Hardware físico e leitores de tela não foram exercitados. Próximo gate recomendado: `sdd-converge 001-landing-institucional`; login Google continua como próxima feature, a especificar.

## Atualização solicitada — Encontre a casa

O usuário forneceu endereço, horário e WhatsApp e pediu a apresentação inspirada na captura de referência. A seção de contato agora contém o título “Encontre a casa”, mapa à esquerda/dados à direita no desktop e composição empilhada nas larguras compactas. A navegação oferece “Localização”. Número configurado como `5531984616431`, endereço Rua São Geraldo, 150 — Bairro Nossa Senhora do Carmo, Contagem — MG e horário de segunda a sexta, 8:00 às 18:00.

A implementação reutiliza o modelo de contato existente, gera URLs codificadas e permite somente `https://www.google.com` em `frame-src`. Não foram adicionados SDK, chave, conta ou recurso pago. O botão de Maps permanece independente do iframe; endereço ausente não cria mapa fictício e contato inválido não cria WhatsApp ativo. A configuração geral continua em prévia com `approval.confirmed=false`.

Verificações repetidas nesta revisão:

- `npm.cmd --prefix frontend run typecheck`, `run lint` e `run build`: verdes.
- `npm.cmd --prefix frontend test`: **16/16 verdes**, incluindo os três contratos preservados e dois casos novos de localização.
- `.\.venv\Scripts\python.exe -m pytest backend/tests -q --basetemp=.test-tmp/localizacao-20261204`: **18/18 verdes**; mesmo aviso não bloqueante HTTPX. Ruff check/format verdes.
- `npm.cmd --prefix frontend run test:e2e`: **15/15 verdes**, sem skips/flakes. Iframe do provedor é isolado nessa suíte; não é prova de disponibilidade Google.
- `check-contract-tests.ps1 -Slug 001-landing-institucional`: trava íntegra; nenhum teste/fixture travado alterado.
- Imagem reconstruída e smoke verde em 18880; hashes do bundle comparados ao contêiner em execução, registrados em `image-validation.json`. Produção ainda recusa conteúdo não aprovado; contato deixou de ser motivo de recusa porque foi preenchido.

Conferência independente do provedor real em [celular](screenshots/localizacao-real-390.png), [tablet](screenshots/localizacao-real-768.png) e [desktop](screenshots/localizacao-real-1440.png): mapa/ruas e marcador renderizados, sem overflow. [Registro](location-provider-check.json) separa erros da página dos avisos da sonda: a heurística inicial de comprimento de texto expirou porque não representava o conteúdo visual do mapa; as capturas foram conferidas diretamente. Nenhum WhatsApp foi acionado e nenhuma rota foi solicitada ao provedor.

Sintaxe do link externo conferida na [documentação oficial Maps URLs](https://developers.google.com/maps/documentation/urls/get-started); incorporação por iframe conforme [ajuda do Google Maps](https://support.google.com/maps/answer/7101463?hl=pt-BR). A página de referência não abriu pelo leitor web; a captura fornecida orientou a composição. Mídias e textos reais restantes, publicação e aceite continuam pendentes.
# Validação adicional — uv (2026-12-05)

Instalação Python padronizada em uv 0.11.29 no desenvolvimento, CI e Docker, preservando os locks e o pin de compatibilidade OpenTelemetry. `uv pip` é o comando do uv para consumir os locks existentes; não executa o pip. O build monta o binário temporariamente a partir da imagem oficial fixada por digest, e o CI usa setup-uv fixado por SHA.

Ambiente isolado novo: 18 testes backend aprovados, Ruff check/format aprovados e contratos íntegros. Build da imagem `neonurhome:uv-validation` e smoke HTTP aprovados, incluindo configuração via `PORT=9090`; UID 10001 e ausência de uv/Node/pytest conferidos no runtime. YAML e referência da action validados localmente; CI remoto e publicação não executados. A prévia existente foi preservada e o container temporário de validação foi removido. Identificação da imagem e hashes dos locks em [uv-migration-validation.json](uv-migration-validation.json).

## Integração dos vídeos da hero — 05/12/2026

Recebidos `visita-desktop.mp4` (1280×720) e `visita-mobile.mp4` (720×1280), ambos com cerca de 10 segundos. A abertura passa a exibir vídeo em largura total, texto sobreposto com contraste e controle de pausa, seguindo a composição observada em https://oftalmoklinikscs.com.br/ pelo navegador. O leitor web não acessou a referência; inspeção visual/DOM foi feita no navegador real. Mantidas marca, cores, fontes, conteúdo e demais seções existentes. Configuração sem vídeo mantém a composição anterior.

Gerados derivados H.264/CRF 25, sem faixa de áudio, com `+faststart`, preservando resolução/duração e os arquivos originais. Os arquivos de reprodução pesam 1.539.448 e 1.451.263 bytes; a capa WebP foi extraída no segundo 1 do desktop (78.562 bytes). O navegador seleciona somente o vídeo correspondente à largura. Conteúdo permanece em prévia, com aprovação de publicação falsa; não se presume que as cenas comprovem ambientes ou pessoas reais da instituição.

Verificações desta revisão: typecheck/lint/build verdes, **16 testes frontend**, **18 Python** e **18 E2E** verdes (390/768/1440 px, zoom 200%, vídeos fornecidos efetivamente decodificados e reproduzidos, pausa/retomada, movimento reduzido e erro com fallback). Contratos e fixtures travados preservados. Smoke da imagem aprovado em 18880/PORT=9090. Capturas da composição conferidas em [desktop](screenshots/hero-video-1440.png), [tablet](screenshots/hero-video-768.png) e [celular](screenshots/hero-video-390.png), sem overflow. A sessão de inspeção manual foi pausada para capturas; autoplay foi comprovado pela suíte E2E e a reprodução manual também foi exercitada. Inventário, comandos de transformação e hashes em [hero-media-validation.json](hero-media-validation.json).

U001 registra recebimento parcial dos vídeos e capa derivada; fotos e validação dos demais materiais continuam pendentes. Nenhuma alteração em aprovação institucional, CI remoto, contas, custos ou publicação.



## Atualização de textos e fotografias — 06/12/2026

Solicitação: `sdd-execute 001-landing-institucional`, com textos curtos baseados no `sobre.md`, fotos de `frontend/public/media/` e remoção da foto coletiva por rotatividade. Tasks T019–T021. O usuário confirmou: `Responsavel1.jpeg` é Douglas Alexandre; a segunda responsável é Daiane Belotti, cuja foto falta.

História, hospedagem e cuidado individualizado resumidos dos trechos da **Belotti**, excluindo o trecho da Vivarte. Sem novos serviços, qualificações ou pessoas. Três WebP de largura 960 px integrados, com 451.726 bytes frente a 3.707.342 bytes dos JPEGs. Originais preservados; a redução é do tráfego das fotos usadas na página, não do total da imagem Docker. Retrato de Douglas preservado, com 63.146 bytes. Proveniência e SHA-256 em `assets-provenance.json`; resumo em `content-media-validation.json`.

Foto coletiva/placeholder removidos; apresentação textual da equipe mantida. TS/Python aceitam `teamImage: null`, validam mídia configurada e continuam exigindo aprovação e demais fotos/vídeo/capa. Regressão nos dois runtimes; contratos não editados nem regravados.

### Comandos e resultados

Na raiz:

```powershell
npm.cmd --prefix frontend run test:contract
powershell.exe -NoProfile -File .planning/scripts/powershell/check-contract-tests.ps1 -Slug 001-landing-institucional
powershell.exe -NoProfile -File .planning/scripts/powershell/check-contract-tests.ps1 -Slug 002-deploy-landing
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.venv/Scripts/python.exe -m pytest backend/tests --basetemp=.test-tmp/content-20261206
.venv/Scripts/python.exe -m ruff check backend
.venv/Scripts/python.exe -m ruff format --check backend
npm.cmd --prefix frontend run test:e2e -- tests/e2e/content-media.spec.ts
npm.cmd --prefix frontend run test:e2e
npm.cmd --prefix frontend run publication:check -- ../content/belotti.preview.json
docker build -t neonurhome:001-content-20261206 .
docker run --detach --name belotti-001-content-20261206 -p 127.0.0.1:18881:8080 -e APP_STAGE=preview -e PUBLIC_SITE_CONFIG=content/belotti.preview.json neonurhome:001-content-20261206
python scripts/smoke-image.py http://127.0.0.1:18881
docker exec belotti-001-content-20261206 id -u
```

**19 testes frontend**, incluindo 3 contratos de 001; **27 Python**, incluindo 4 contratos de 002; **24 E2E Chromium** em 390/768/1440 px, sem skips/retries/flakes. Recorte inicial: 6/6. Travas íntegras. Tipos/lint/build/Ruff verdes. O Ruff apontou duas linhas longas no teste novo, corrigidas antes do gate. Avisos HTTPX e, em uma execução, callback assíncrono do Windows com ConnectionResetError, sem falha de teste. Detector Impeccable aplicado uma vez aos dois componentes alterados: `[]`.

Capturas completas `screenshots/landing-width-{390,768,1440}.png` e `zoom-width-{390,768,1440}.png` atualizadas. Revisão confirmou textos, imagens/recortes, responsáveis e ausência de foto coletiva. Capturas isoladas de seções foram descartadas por artefatos de enquadramento de cabeçalho sticky; a evidência mantida é a página completa. Nenhum novo ajuste visual após a revisão.

Imagem local: `neonurhome:001-content-20261206`, ID `sha256:5e2ac31f49199545e6263aca6d660150e8895ec1824cb1020f01defeee959429`, UID 10001. Smoke confirmou HTML/API/assets/fontes e 404 de rotas restritas. As quatro fotos foram recuperadas por HTTP da imagem e os hashes coincidiram com os arquivos locais. Prévia: `http://127.0.0.1:18881`; encerrar com `docker stop belotti-001-content-20261206`.

### Limites

CLI: `Publicação bloqueada: content-not-approved`, saída 1 esperada. Nenhuma aprovação criada. Falta foto de Daiane e conferência institucional do conteúdo/uso público das mídias. Mapa isolado por resposta sintética nos E2E; WhatsApp verificado sem envio. Sem prova de dispositivo físico, commit, CI remoto, deploy ou promoção nesta atualização. Alterações preexistentes de 002/provisionamento preservadas. O índice visual do Impeccable foi sinalizado como antigo; sincronização por `document` fica fora desta tarefa.
