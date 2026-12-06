# Evidência — 003-landing-seo-conversao

Classes de evidência: **local** (testes na máquina) · imagem · CI remoto · prévia · produção. Nada abaixo é de nuvem, e nenhuma medição ou SEO foi ativado (plan, Invariante 12).

## Phase 0 — linha de base (2026-12-06, local)

| Verificação | Resultado |
| --- | --- |
| `npm.cmd --prefix frontend test` | 19 verdes + 5 vermelhos (só os contratos da 003) |
| `.\.venv\Scripts\python.exe -m pytest backend/tests` | 27 passed |
| `check-contract-tests.ps1` 001 / 002 / 003 | íntegras (3/5, 4/5, 5/5 casos) |

ADR-008 redigida como Proposta e **aceita pelo usuário em 2026-12-06** ("Aceito"). Uma tentativa anterior de marcá-la como aceita a partir de um "pode seguir" genérico foi negada pelo classificador de permissões e não foi contornada.

## Phase 1 — modelo de dados espelhado (2026-12-06, local)

| Comando | Resultado |
| --- | --- |
| `.\.venv\Scripts\python.exe -m pytest backend/tests -q --basetemp=.test-tmp/exec003-b` | 39 passed |
| `.\.venv\Scripts\python.exe -m ruff check backend` / `ruff format backend` | limpos |
| `npm.cmd --prefix frontend run typecheck` | sem erros |
| `npm.cmd --prefix frontend run lint` | sem correções, 28 arquivos |
| `npm.cmd --prefix frontend test` | 24 verdes; 5 vermelhos esperados (contratos 003) |
| `check-contract-tests.ps1` 001 / 002 / 003 | íntegras (3/5, 4/5, 5/5) |

Observações:
- Conteúdo sem campos novos continua apto (teste `test_content_without_new_fields_is_still_valid`); contratos da 001 e da 002 não foram tocados.
- Coerência entre `seo.localBusiness` e `contact.address` é **alerta** (`seo-address-mismatch`), não bloqueio, por causa do workspace da 002 (R-004).
- O CLI do gate agora imprime `release-gate: warning: <códigos>` antes de `release-gate: ok` (exit 0).

## Aprovações visuais (regra do usuário)

| Gate | Maquete mostrada | Aprovação |
| --- | --- | --- |
| T038 (Phase 2: cabeçalho, topo, flutuante, rodapé) | 2026-12-06, ASCII 390/1440 | Aprovada pelo usuário em 2026-12-06 ("Pode seguir em modo contínuo, só pare quando for mostrar para mim") |
| T039 (Phase 3: aviso de cookies, rodapé, /privacidade) | 2026-12-06, ASCII 390/1440 | Aprovada pelo usuário em 2026-12-06 ("validado pode seguir", depois de abrir a prévia local em http://127.0.0.1:8010) |

## Textos provisórios pendentes de aprovação da casa

Aplicados em `content/belotti.preview.json` (prévia): `hero.tagline` = "Casa de repouso em Contagem e região de BH"; `contact.whatsappMessage` = "Olá! Vim pelo site e gostaria de informações sobre a Casa de Repouso Belotti.". Ambos aguardam aprovação da casa. Como estão dentro de `site`, o hash do aceite muda: um novo aceite será necessário antes da produção.

## Phase 2 — CTAs de WhatsApp (2026-12-06, local)

| Comando | Resultado |
| --- | --- |
| `npm.cmd --prefix frontend test -- tests/contracts/003-landing-seo-conversao.test.tsx -t "C0[12]"` | 2/2 verdes |
| `npm.cmd --prefix frontend test` | 26 verdes; C03–C05 vermelhos (Phase 3) |
| `npx.cmd playwright test` (390/768/1440) | 39 verdes; depois da correção do vídeo, `conversion.spec.ts` 18 verdes |
| `pytest backend/tests` | 39 verdes (contratos 002 incluídos, com o conteúdo novo) |

Capturas em `screenshots/` (`topo-*`, `rodape-*`, nas 3 larguras). Revisão visual achou e corrigiu a sobreposição do botão flutuante com o "Pausar vídeo" (390 e 768 px); a legenda do vídeo ganhou `padding-right` de 80 px até 1320 px, deslocando o controle para a esquerda nesse intervalo.
O E2E padrão regrava `001-landing-institucional/e2e-results.json` e as capturas da 001: restaurados a partir de backup, sem alteração líquida.

## Phase 3 — parte sem UI (2026-12-06, local)

| Comando | Resultado |
| --- | --- |
| `.\.venv\Scripts\python.exe -m pytest backend/tests -q --basetemp=.test-tmp/exec003-e` | 43 passed |
| `ruff check` / `ruff format` | limpos |
| `npm.cmd --prefix frontend test -- tests/unit/consent.test.ts` | 6 passed |
| `npm.cmd --prefix frontend run lint` / `typecheck` | limpos |

- `backend/app/csp.py` (novo): `csp_header(measurement_active)`; política idêntica à anterior sem medição; com medição soma só `MEASUREMENT_CSP` (research R3), sem `'unsafe-inline'`.
- `backend/app/main.py`: `measurement` forçado a `null` no JSON da prévia; CSP calculada no lifespan; `GET /privacidade` (404 sem `privacy`; `noindex` na prévia).
- `frontend/src/features/consent/{consent,measurement,useMeasurement}.ts` implementados e **ainda não ligados** à página (depende do gate T039).
- **Decisão:** o conteúdo da prévia **não** recebeu `privacy`: texto de privacidade é da casa (controlador, contato) e não deve ser inventado. Sem ele, `/privacidade` responde 404 e o link "Privacidade" não aparece. A produção com IDs de medição continua bloqueada por `missing-privacy-notice`.
- Lint: a escrita em `document.cookie` (revogação e teste) tem supressão pontual justificada.

## Phase 3 — UI da medição (2026-12-06, local, produção sintética)

| Comando | Resultado |
| --- | --- |
| `npm.cmd --prefix frontend test` | 35 verdes (5/5 contratos da 003) |
| `check-contract-tests.ps1` 001 / 002 / 003 | íntegras (3/5, 4/5, 5/5) |
| `cd frontend; npm.cmd run test:e2e:production` | 18 verdes (390/768/1440) |
| `cd frontend; npx.cmd playwright test` | 42 verdes |
| `pytest backend/tests` | 43 verdes |

Capturas `screenshots/cookies-*.png` (aviso e rodapé). O traceback `[WebServer] ConnectionResetError` no fim da execução do Playwright no Windows é ruído do asyncio ao fechar conexões, sem falha de teste.

## Phase 4 e Phase 5 — SEO no servidor, imagem e fechamento (2026-12-06)

| Verificação | Resultado |
| --- | --- |
| `pytest backend/tests --basetemp=.test-tmp/exec003-final` | 55 passed (`test_seo.py` com 12 casos) |
| `npm.cmd --prefix frontend test` | 35 verdes (contratos 003 5/5) |
| `check-contract-tests.ps1` 001 / 002 / 003 | íntegras (3/5, 4/5, 5/5) |
| `cd frontend; npm.cmd run test:e2e:production` | 21 verdes |
| `cd frontend; npx.cmd playwright test` | 48 verdes (evidência da 001 restaurada) |
| `docker build` + `scripts/smoke-image.py http://127.0.0.1:18882` | smoke aprovado; `robots.txt` `Disallow: /`; `X-Robots-Tag: noindex, nofollow` |
| gate na imagem (exemplo de produção / prévia sem aceite) | bloqueados, como esperado |
| typecheck, lint, ruff check/format, build | limpos |

Alterações em testes **não travados** e o motivo: `team-access-notice.test.tsx` e `landing.spec.ts` (a 003 mudou o cabeçalho e o botão do topo); `test_public_site.py::test_public_projection_snapshot_stage_and_metadata_escape` passou a zerar `seo` para continuar cobrindo o caminho sem `seo` (o conteúdo agora tem `seo.title/description`, que têm prioridade sobre nome/resumo). Nenhum arquivo travado foi editado.

### O que NÃO foi feito (fora desta entrega, por decisão do usuário "preparar, não ativar")
- Medição não ativada: conteúdo com `measurement: null`, sem IDs reais; `privacy: null` (texto vem da casa).
- Sem Search Console, sem envio de sitemap, sem alteração do Firebase Hosting, sem promoção para produção: o domínio segue na prévia (`noindex`).
- Validação no Google real (Rich Results, Lighthouse, GA4 Tempo real) e aprovação dos textos pela casa: quickstart §5, pós-publicação.
- Tagline, mensagem de WhatsApp, `seo.*`: provisórios, aguardam a casa; `postalCode` pendente; o hash do aceite mudou.

## Textos aprovados e privacidade padrão (2026-12-06)

- O usuário aprovou os textos da landing da 003 ("Os outros textos estão aprovados, pode seguir também"): `hero.tagline`, `contact.whatsappMessage` e `seo.title`/`seo.description`. É aprovação do usuário nesta conversa; **não** substitui o registro formal de aceite da casa (`approval.md` com `site-sha256`), que continua pendente e não foi criado.
- A pedido do usuário, `privacy` foi incluído em `content/belotti.preview.json` com texto padrão de 7 parágrafos (dados no servidor, WhatsApp, Google Analytics/Ads só com aceite, escolha de 6 meses no navegador, Maps/Instagram, direitos da LGPD, atualização). Controlador = nome e endereço da casa (sem CNPJ, que não consta do material); contato = WhatsApp (31) 98461-6431 e e-mail `casaderepousobelotti@gmail.com`, ambos do `sobre.md`. **Texto provisório, não é parecer jurídico.**
- Efeitos: `/privacidade` passa a responder 200 (com `noindex` na prévia); o rodapé mostra o link "Privacidade"; o `sitemap.xml` de produção inclui `/privacidade`. Sem `measurement`, continua sem aviso de cookies e sem script do Google.
- Testes ajustados por causa do conteúdo novo (não travados): `test_public_site.py` (404 sem `privacy`), `test_release_gate.py` (`missing-privacy-notice` exige `privacy: null`) e `test_seo.py` (sitemap sem `/privacidade` exige `privacy=None`). Novo E2E `conversion.spec.ts` cobre `/privacidade` na prévia (captura `screenshots/privacidade-*.png`).
- Resultado: `pytest backend/tests` 55 passed; `playwright test conversion.spec.ts` 27 verdes (evidência da 001 restaurada).

## Aceite formal e convergência (2026-12-06)

- O usuário aceitou formalmente a feature: "Aceitamos formalmente tudo que foi feito, só vamos promover isso em uma outra feature [...] a feature de deploy". Decisões da mesma mensagem: IDs de GA4 e Google Ads **não** serão informados agora (campos a preencher depois, `content/approvals/README.md`); CEP tomado do `sobre.md` (32015-610) e aplicado em `seo.localBusiness.postalCode`.
- Este é o aceite da **entrega técnica** da 003. O registro de aceite de **conteúdo** vinculado por `site-sha256` (`content/approvals/`) pertence à feature de deploy e não foi criado aqui.
- `sdd-converge`: contratos 5/5 e travas 001/002/003 íntegras; pytest 55, Vitest 35; sem atalhos no código de produção; 5 achados LOW, nenhum acionável (F1–F5 no Resultado Final do `plan.md`). `tasks.md` não foi alterado.