# Lógica: gate de aceite, promoção e retorno

Delimita o "como" das partes em que um executor tende a errar. Os contratos travados em `backend/tests/contracts/test_002_deploy_landing.py` são a definição de pronto.

## 1. `site_digest(site) -> str` (Python, autoritativo)

```python
raw = json.dumps(site, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
return hashlib.sha256(raw.encode("utf-8")).hexdigest()
```

- Aplicar sobre o **dict cru** lido do JSON do perfil (`json.loads(...)["site"]`), **não** sobre `PublicSite.model_dump()`. O modelo ignora campos extras e sobrescreve `preview`, então o hash divergiria do que a casa conferiu.
- Vetor de paridade: `{"b": [1, None, True], "a": "ção"}` gera `201c5be5e50f8900e2786ff1f429199fb83f1a4ed06052729874bf089c11d51f`.
- Espelho TS em `frontend/scripts/check-publication.mjs` (`node:crypto`): serialização com chaves ordenadas recursivamente, `JSON.stringify` sem espaços e o mesmo vetor num teste unitário. O resultado já foi conferido igual ao do Python. Não importar `node:crypto` em `src/`, que vai para o navegador.

## 2. `production_issues(config, static) -> list[str]`

Fonte única para o gate e para a inicialização em produção. Ordem:

1. Ler o perfil (`stat` maior que 1 MB ou falha de leitura/JSON/modelo → `["invalid-configuration"]` e encerrar).
2. `is_inside(static, config)` → `unsafe-configuration-location`.
3. `publication_issues(candidate)`, que já existe em `public_site.py`.
4. Se não houver pendências: `validate_files`, que já existe (captura `RuntimeError` e usa a mensagem como código; `OSError` ou `UnicodeError` → `invalid-publication-files`), e `static/index.html` ausente → `missing-build`.
5. **Vínculo:** ler o arquivo de aceite (mesma resolução de `validate_files`) e procurar `^site-sha256:\s*([0-9a-f]{64})\s*$` (multiline). Se a linha faltar ou o hash diferir de `site_digest(raw["site"])` → `content-not-approved`.
6. Devolver os códigos sem duplicatas, na ordem de detecção.

Em `main.py`, o ramo `mode == "production"` passa a chamar `production_issues` e a levantar `RuntimeError(", ".join(issues))`. Os testes existentes que esperam `match="content-not-approved"`, `missing-build` e `missing-public-media` continuam válidos. O fixture `approve()` de `backend/tests/test_public_site.py` precisa gravar a linha `site-sha256` (teste não travado; ajuste exigido pelo novo FR-006, registrar em Execution Notes).

## 3. CLI `python -m app.release_gate --config PATH --static PATH`

- `argparse`. Saída em stdout: `release-gate: ok` (exit 0) ou `release-gate: blocked: <códigos separados por vírgula>` (exit 1).
- **Nunca** imprimir caminhos, conteúdo do perfil, texto do aceite ou traceback. Toda exceção inesperada vira `invalid-configuration`.
- Os códigos válidos seguem o padrão `^[a-z-]+$`, como em `check-publication.mjs`.

## 4. Versão exposta (`GET /api/public/version`)

- Lida de `APP_COMMIT` (validar `^[0-9a-f]{7,40}$`) e `APP_IMAGE_DIGEST` (validar `^sha256:[0-9a-f]{64}$`). Valor ausente ou inválido → `null`. Ler em `create_app` ou no `lifespan`. Os contratos criam um app novo após cada `setenv`.
- `Cache-Control: no-store`. Contrato da superfície em [contracts/public-version.md](../contracts/public-version.md).
- `APP_COMMIT` entra na imagem por `ARG`/`ENV` no Dockerfile (`--build-arg APP_COMMIT=${{ github.sha }}`). `APP_IMAGE_DIGEST` é definido no deploy (`--set-env-vars`), porque a imagem não conhece o próprio digest.

## 5. Indexação

Middleware: se o estágio efetivo for `preview`, acrescentar `X-Robots-Tag: noindex, nofollow` a **todas** as respostas, inclusive 404 e arquivos estáticos. Em produção, nada.

## 6. Promoção (`.github/workflows/release.yml`, `action=promote`)

```text
entrada: target ∈ {production, rehearsal}, digest opcional (padrão: digest servido pela prévia)
1. preview_digest ← imagem da revisão com 100% de tráfego em neonurhome-preview
2. se digest informado ≠ preview_digest e target = production → recusar "not-validated-in-preview"
3. image ← REG/app@digest; docker pull image
4. se target = production:
     docker run --rm image python -m app.release_gate \
       --config /app/content/belotti.production.json --static /app/frontend/dist
     exit ≠ 0 → recusar (nenhum comando gcloud run executado antes deste ponto)
5. se o serviço não existe → deploy (cria; ver R4) com env de estágio e digest, e ir para 7
6. deploy --image image --no-traffic --tag candidate --set-env-vars APP_STAGE=…,APP_IMAGE_DIGEST=digest
7. verify_release.py <url da tag ou do serviço> --digest digest --stage <stage>
     falhou → manter tráfego; remover a tag candidate; exit 1
8. old_rev ← revisão com 100% atual; new_rev ← revisão da tag candidate
9. update-traffic --to-revisions new_rev=100; update-traffic --set-tags previous=old_rev --remove-tags candidate
10. verify_release.py <url do serviço> (pós-troca); falhou → executar o retorno (§7) e exit 1
11. tags do registro: prod-previous ← imagem de old_rev; prod ← digest (apenas para target = production)
```

Concorrência: `concurrency: { group: release-${{ inputs.target }}, cancel-in-progress: false }`.

## 7. Retorno (`action=rollback`)

```text
prev ← revisão com a tag "previous"; ausente → recusar "no-previous-revision"
cur ← revisão com 100%
update-traffic --to-revisions prev=100; --set-tags previous=cur
verify_release.py <url do serviço> --digest <digest de prev> --stage <stage>
mover as tags do registro prod/prod-previous de forma correspondente (target = production)
```

Medir a duração do disparo até a verificação verde (SC-004 ≤ 5 min).

## 8. Publicação na prévia (`ci.yml`, apenas `push` em `main`)

```text
checks (job existente): … docker build --build-arg APP_COMMIT=$SHA -t neonurhome:ci . → smoke
  se push em main: auth (deployer da prévia) → tag e push de REG/app:c-$SHA → digest ← push
deploy-preview (needs: checks, if: push em main, concurrency: preview / cancel-in-progress: false):
  auth → gcloud run deploy neonurhome-preview --image REG/app@digest --set-env-vars APP_STAGE=preview,APP_IMAGE_DIGEST=digest
  verify_release.py <url da prévia> --digest digest --stage preview
  artifacts docker tags add REG/app@digest REG/app:preview
```

O push acontece no mesmo job que construiu e testou a imagem: é a imagem idêntica, não uma reconstrução. Pull requests nunca autenticam no Google Cloud.

**Atualização (2026-12-10, autorizada pelo usuário):** o E2E (Playwright) saiu de `checks` para o job `browser`, que roda em paralelo dividido em 2 partes (`--shard`), cada uma com o seu PostgreSQL. `deploy-preview` passa a ter `needs: [checks, browser]`: a prévia (e a tag `:preview`, padrão da promoção) só muda com as duas frentes verdes. Como o push de `c-$SHA` continua em `checks`, uma imagem cujo E2E falhou pode existir no registro sem a tag `:preview`; promover por `digest` explícito exige conferir que o CI daquele commit ficou verde. O E2E sempre rodou do código-fonte (uvicorn + `frontend/dist`), não da imagem; a imagem segue validada pelo smoke test.

## 9. `scripts/deploy/verify_release.py URL --digest D --stage {preview,production}`

Só biblioteca padrão, com até 30 tentativas de 2 s por causa do mínimo zero de instâncias. Verificações:

- prontidão por `/api/public/version` (200, chaves `commit` e `image`), porque `/healthz` é reservado no Cloud Run (R-011);
- `/api/public/version`.image == D;
- `/api/public/site`.preview == (stage == preview), sem `approval`;
- `X-Robots-Tag` contém `noindex` sse stage == preview;
- `/` 200 sem `__SITE_TITLE__`.

Imprime apenas o resultado e os códigos.

## 10. Emendas posteriores à implementação (001 com conteúdo real e 003)

Registradas em 06/12/2026, depois que a 002 foi implementada. Não alteram os contratos travados da 002 (4/4 verdes).

- **Novos bloqueios em `production_issues` (via `publication_issues`):** `invalid-conversion-content`, `invalid-measurement` e `missing-privacy-notice` (ADR-008, 003). Entram no passo 3 da ordem do §2, antes dos arquivos e do vínculo.
- **Alertas não bloqueantes:** `production_warnings(config)` devolve `measurement-disabled`, `seo-incomplete` e `seo-address-mismatch`. O CLI do §3 imprime `release-gate: warning: <códigos>` e depois `release-gate: ok` (exit 0). A promoção só falha se houver `blocked`.
- **Hash do aceite:** `site_digest` cobre o objeto `site` cru inteiro, então qualquer campo novo ou editado (conteúdo real da 001, `hero.tagline`, `contact.whatsappMessage`, `seo.*`, `privacy`, `measurement`) invalida o aceite anterior. O hash precisa ser recalculado e conferido pela casa sobre o conteúdo **final** antes de promover.
- **Perfil de exemplo:** `belotti.production.example.json` bloqueia hoje por `content-not-approved, missing-institution-content, invalid-contact, missing-public-media, invalid-measurement, missing-privacy-notice`. `belotti.preview.json` (conteúdo real) bloqueia só por `content-not-approved`, que é o esperado até existir o registro de aceite.
- **Superfície de produção nova:** `/privacidade` (404 sem `site.privacy`), `/robots.txt` e `/sitemap.xml`, e CSP com os domínios do Google só quando `site.measurement` existe. Na prévia: `robots.txt` com `Disallow: /`, sitemap 404 e `measurement: null` forçado.
- **Fora do que a 002 verifica:** `verify_release.py` continua checando só digest, estágio e indexação. A validação no Google real (Rich Results, Search Console) e a ativação da medição pertencem à primeira publicação oficial (003, quickstart §5).
