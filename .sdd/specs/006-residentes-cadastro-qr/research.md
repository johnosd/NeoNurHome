# Research — 006-residentes-cadastro-qr

Data: 2026-12-07. Fontes: Context7 (`/googleapis/python-storage`, `/heuer/segno`), código do repositório e ADRs.

## R1. Cliente do Cloud Storage

- **Decisão:** `google-cloud-storage` (cliente oficial), usado só em `GcsFileStorage` (`backend/app/residents/files.py`), com `storage.Client()` sem credenciais explícitas (credenciais padrão do ambiente = identidade do Cloud Run `run-preview`/`run-prod`, ADR-011 §2). Chamadas bloqueantes em `asyncio.to_thread`. `put` usa `blob.upload_from_string(data, content_type=…, if_generation_match=0)` (cria só se não existir, nunca sobrescreve); `get` usa `download_as_bytes()` (`NotFound` vira `StoredFileMissing`); `delete` usa `blob.delete()` e ignora `NotFound`.
- **Justificativa:** é o caminho documentado para credenciais padrão; evita escrever autenticação por metadados à mão. O domínio só vê o `FileStorage` (ADR-004).
- **Alternativas:** chamar a API JSON por HTTP com token do servidor de metadados (menos dependências, mas autenticação feita à mão: rejeitada); `gcloud-aio-storage` (assíncrono, mas traz `aiohttp` e não é oficial: rejeitada); Firebase Admin SDK (camada extra sem ganho, ADR-011).
- **Custo:** a dependência traz `google-auth`, `google-api-core`, `google-resumable-media`, `google-crc32c` e `requests`. A versão é fixada na execução (T005), com `uv pip compile --generate-hashes`, e conferida no PyPI. Não inventar versão.

## R2. Armazenamento local (desenvolvimento, E2E, testes)

- **Decisão:** `LocalFileStorage(root)`, gravando em `root/residents/<resident_id>/<file_id>`, com `FILES_STORAGE=local` e `FILES_LOCAL_DIR`. A partida recusa `FILES_LOCAL_DIR` dentro de `STATIC_DIR` (nunca servir arquivo privado como estático). Nos testes, `InMemoryFileStorage` (travado).
- **Alternativa:** emulador do Cloud Storage em Docker (pesado; rejeitada para esta feature).

## R3. Geração do QR

- **Decisão:** `segno` (Python puro, sem dependências), no servidor: `segno.make(url, error="m").save(buffer, kind="png", scale=10, border=4)`. Endpoint `GET /api/residents/{id}/qr.png`. A tela mostra a imagem por `<img src>` do mesmo endereço (CSP `img-src 'self'` já permite).
- **Justificativa:** sem biblioteca nova no navegador; PNG serve para imprimir e baixar.
- **Alternativas:** biblioteca de QR no frontend (dependência nova no bundle e geração duplicada); SVG (bom, mas PNG é o formato mais simples de baixar e imprimir em qualquer aparelho).

## R4. Conteúdo do QR e endereço base

- **Decisão:** o QR codifica `<origem>/app/residentes/<uuid>`, em que `<origem>` é a **primeira** origem de `ACCESS_ALLOWED_ORIGINS` (na produção, o domínio oficial; na prévia, o endereço `run.app`). Nunca `Host` da requisição (o Firebase Hosting reescreve o `Host`, ADR-009).
- **Consequência:** a ordem de `ACCESS_ALLOWED_ORIGINS` passa a importar; documentar em `infra/README.md` e no quickstart. QR impresso na prévia aponta para a prévia (dados fictícios).

## R5. Envio de arquivos sem `python-multipart`

- **Decisão:** corpo bruto (`Content-Type` do arquivo), com `category`, `name` e `requestId` na query string. Leitura por `request.stream()` com corte em `limite + 1` byte (não lê arquivo gigante para a memória). Tipo detectado pelos bytes iniciais: JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF????WEBP`, PDF `%PDF-`. O `Content-Type` enviado pelo navegador não decide nada.
- **Alternativa:** `UploadFile` do FastAPI (exige `python-multipart`, dependência a mais para um caso simples): rejeitada.

## R6. Prévia da foto antes de salvar e CSP

- **Decisão:** a prévia usa `URL.createObjectURL` (blob). A CSP base (`img-src 'self'`) bloqueia `blob:`. Acrescentar `blob:` em `img-src` **somente nas respostas de `/app/**`** (`csp_header(..., internal=True)`), sem mudar a CSP da landing (testes `test_public_site.py` fixam a base).
- **Alternativa:** `data:` (mesmo problema e strings grandes em memória): rejeitada.

## R7. Foto de identificação leve

- **Decisão:** a foto de identificação é reduzida no navegador (lado maior 1024 px, JPEG qualidade 0,85, via `createImageBitmap` + `canvas.toBlob`) antes do envio; o limite de 8 MB vale para o arquivo escolhido. Fotos da entrada e documentos vão como foram escolhidos.
- **Justificativa:** a lista mostra a foto de cada residente no celular; 8 MB por cartão seria inviável. Nenhuma biblioteca de imagem no servidor (sem Pillow).
- **Risco:** a redução troca o formato para JPEG; o comportamento visível (foto no cartão e no perfil) não muda. Registrado como R-006 no plano.

## R8. Abertura de anexos e CSP

- **Decisão:** imagens abrem com `Content-Disposition: inline`; PDF sempre `attachment` (download), com `X-Content-Type-Options: nosniff` e `Cache-Control: private, no-store`. O nome no cabeçalho é o nome saneado do arquivo (RFC 5987, `filename*`).
- **Justificativa:** o visualizador de PDF do navegador sob a CSP estrita da aplicação não é garantido; baixar é previsível.
