# Quickstart — validação de 001-landing-institucional

## Estado após a execução local

Landing e backend estão implementados; build, testes locais, Chromium e imagem foram exercitados. A versão é uma prévia identificada. Conteúdo real, contas/nuvem, publicação e aceite continuam pendentes. Resultados e limites em `evidence.md`; o handoff anterior é o retrato do planejamento, não o status vivo.

## Comandos disponíveis agora

Na raiz do repositório:

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run test:contract
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional
```

Contratos finais: 3/3 verdes, typecheck/lint verdes, trava íntegra. A baseline vermelha histórica permanece em `contract-baseline.json`; não chamar `--write` para acomodar mudanças. Não existem outras features com trava.

## Preparar o ambiente Python e verificar

Os comandos seguintes usam os locks gerados em T001. No Windows observado, criar `.test-tmp` e usar um nome novo para `--basetemp` em cada execução:

```powershell
uv venv --python 3.14 .venv
uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock
New-Item -ItemType Directory -Path .test-tmp -Force | Out-Null
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/quickstart-run
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

T001 gera os locks após criar o manifesto; depois, regenerar somente ao alterar dependências:

```powershell
uv pip compile backend/pyproject.toml --python-version 3.14 --generate-hashes --output-file backend/requirements.lock
uv pip compile backend/pyproject.toml --extra dev --python-version 3.14 -c backend/requirements.lock --generate-hashes --output-file backend/requirements-dev.lock
```

Configurar pytest no projeto backend com `pythonpath = ["."]`. Usar uv 0.11.29 no desenvolvimento, CI e Docker. Na imagem, sincronizar apenas `backend/requirements.lock` usando `uv pip sync --system --no-cache --require-hashes`; o binário uv é montado temporariamente a partir da imagem oficial fixada por digest. Não incluir ferramentas de testes no runtime. O subcomando `uv pip` pertence ao uv e não executa o pip.

Para desenvolvimento, em terminais separados na raiz:

```powershell
$env:APP_STAGE='preview'
$env:PUBLIC_SITE_CONFIG='content/belotti.preview.json'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

```powershell
npm.cmd --prefix frontend run dev
```

Abrir `http://127.0.0.1:5173`. O proxy `/api` usa a porta 8000. No pacote compilado, HTML/API/assets serão servidos pelo mesmo processo Python. Não adicionar CORS amplo como atalho.

## Cenário de conferência

1. Sem sessão, conferir marca, apresentação, seções, equipe, contato e aviso visível de prévia. Dados não fornecidos aparecem como pendência, sem inventar telefone.
2. Navegar até Contato; conferir título não coberto pelo cabeçalho e recuperação da navegação ao retornar.
3. Com massa sintética apenas no teste automatizado, verificar destino WhatsApp sem abri-lo/enviar mensagem. Com o número real aprovado, a conferência de titularidade depende da instituição.
4. Sem contato, verificar “Contato em preparação” e ausência de link falso.
5. Acionar os dois pontos “Acesso da equipe” por mouse/teclado: mensagem acessível, sem login, perfil ou sessão.
6. Simular erro de vídeo e reduced motion; a capa permanece, há controle de pausa quando houver reprodução e navegação não depende da mídia.
7. Conferir visualmente 390/768/1440 px e zoom 200%, foco, leitura, rótulos e ausência de overflow. DOM em jsdom não comprova isso.
8. Conferir `GET /api/public/site`: nenhum `approval`, segredo ou campo privado. Produção incompleta deve falhar no startup e no CLI; 404 de API não retorna landing.

## Polish e artefato

Chromium deve estar instalado: executar `npx.cmd playwright install chromium` na pasta frontend uma vez. A suíte inicia FastAPI com o build compilado, sem depender de cloud. Não usa conta staging.

```powershell
npm.cmd --prefix frontend run test:e2e
docker build -t neonurhome:001-landing .
docker run --rm -p 127.0.0.1:18880:8080 -e APP_STAGE=preview -e PUBLIC_SITE_CONFIG=content/belotti.preview.json neonurhome:001-landing
```

Em outro terminal, executar `python scripts/smoke-image.py http://127.0.0.1:18880` e conferir a página. A porta 8080 do host estava ocupada; 18880 evita interferir no serviço existente. Registrar digest/versão/resultados e não confundir execução da imagem com publicação em Cloud Run.

## Condição de publicação

Depois de receber os materiais, produzir candidato real e referência de aprovação verificável. Então executar:

```powershell
npm.cmd --prefix frontend run publication:check -- ../content/belotti.production.json
```

Arquivo ausente ou conteúdo incompleto deve reprovar. A recusa é o resultado correto enquanto faltarem materiais; não usar a fixture dos contratos como conteúdo da casa. Um candidato sintético aprovado só comprova o software em teste, não o aceite humano ou SC-007 em produção.

Conferir conta/faturamento do cliente, permissões delegadas, região, custo, observabilidade, configuração e promoção manual da mesma imagem antes do uso remoto. Sem persistência clínica nesta feature, backup SQL/R2 não é pré-requisito artificial; políticas continuam obrigatórias quando esses dados forem introduzidos. Teste em hardware específico é recomendação até serem acordados dispositivos reais de aceite.
