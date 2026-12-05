# Research — 001-landing-institucional

Consulta em 04/12/2026. As decisões abaixo completam escolhas técnicas desta feature; não substituem as ADRs.

## R1. Ferramentas do frontend e contratos

**Decisão:** React/React DOM 19.3.1, TypeScript 7.0.2, Vite 8.4.1, plugin React 6.3.1, Vitest 5.1.2, Testing Library React 16.3.3, jsdom 28.0.0 e Biome 2.6.10 para lint. Dependências diretas fixadas em `frontend/package.json`; transitivas em `package-lock.json`.

**Justificativa:** não existia runner. Node local 22.16.0 satisfaz Vite/Vitest selecionados. jsdom 31.0.1 exigia Node 22.22.2 ou superior nas linhas suportadas; 28.0.0 declara compatibilidade com 22.12+. Instalação e typecheck passaram; três casos foram coletados e falharam por comportamento ainda ausente, sem erro de importação/tipo. Não atualizar Node global nesta tarefa.

**Alternativas:** não usar jsdom incompatível nem instalar framework de aplicativo diferente. Os contratos usam DOM em memória, não substituem navegador real. Sem kit de UI, router, gerenciador global de estado ou biblioteca de vídeo.

Fontes: [Vite](https://vite.dev/guide/), [Vitest e ambientes](https://vitest.dev/guide/environment.html), [Vitest list](https://vitest.dev/guide/cli.html), [Testing Library](https://testing-library.com/docs/react-testing-library/intro/), metadados oficiais [Vite](https://registry.npmjs.org/vite/8.4.1), [Vitest](https://registry.npmjs.org/vitest/5.1.2) e [jsdom](https://registry.npmjs.org/jsdom/28.0.0). Documentação de Vite, Vitest e FastAPI consultada também por Context7.

## R2. Conteúdo e estágio em runtime

**Decisão:** arquivo JSON controlado fora do diretório público; FastAPI carrega e valida o conteúdo no startup e expõe apenas `PublicSiteConfiguration` em `GET /api/public/site`. `APP_STAGE=preview|production` define o estado, sem depender de valor enviado pelo navegador. Registro de aprovação permanece interno. Sem banco, CMS, R2 ou login para esta feature.

**Justificativa:** preserva a mesma imagem na promoção e permite configuração de ambiente sem recompilar o frontend. O endpoint tem lista fechada de campos públicos. A configuração institucional e seus arquivos mudam como versão controlada do conteúdo, sem exigir engine de temas ou plataforma multi-instituição.

**Alternativas:** não embutir segredos em variáveis de build; não enviar o arquivo interno integralmente; não inserir JSON arbitrário em script HTML. Metadados HTML serão preenchidos com escape pelo servidor, sem renderizar texto institucional como HTML confiável.

Fontes: [Vite: variáveis de ambiente](https://vite.dev/guide/env-and-mode.html), [FastAPI: lifespan](https://fastapi.tiangolo.com/advanced/events/), [arquivos estáticos](https://fastapi.tiangolo.com/tutorial/static-files/).

## R3. Backend, imagem e qualidade

**Decisão de implementação:** Python 3.14; candidatos fixos verificados no PyPI: FastAPI 0.165.1, Uvicorn 0.55.0, pytest 9.2.0, HTTPX 0.29.0 e Ruff 0.17.6. Criar ambiente local e manifesto no T001, testar compatibilidade e registrar lock antes da imagem. Não foram instalados nem testados nesta etapa. Node só participa do build; runtime serve via Python.

**Justificativa:** Python local 3.14.3; os pacotes declaram versões de Python compatíveis. Metadados não substituem teste de instalação/execução. Usar StaticFiles/FileResponse e rotas explícitas; não depender de fallback geral que esconda 404 de API ou invente login.

**Alternativas:** não inicializar PostgreSQL, autenticação, broker ou armazenamento remoto para uma landing pública. Biome fornece lint frontend sem acrescentar uma cadeia de plugins. Ruff será configurado para o backend introduzido.

**Reprodutibilidade:** uv 0.11.29 está disponível localmente. T001 deve gerar `requirements.lock` e `requirements-dev.lock` com hashes; o segundo usa o primeiro como constraint. Consumir o lock de desenvolvimento com `uv pip sync` e instalar apenas runtime com hashes na imagem. Configurar pytest com `pythonpath = ["."]` relativo ao projeto backend, dispensando instalação editável fora do lock.

Fontes: metadados oficiais [FastAPI](https://pypi.org/pypi/fastapi/0.165.1/json), [Uvicorn](https://pypi.org/pypi/uvicorn/0.55.0/json), [pytest](https://pypi.org/pypi/pytest/9.2.0/json), [HTTPX](https://pypi.org/pypi/httpx/0.29.0/json), [Ruff](https://pypi.org/pypi/ruff/0.17.6/json).

Ferramentas: [uv: compilação de locks](https://docs.astral.sh/uv/pip/compile/), [Biome: configuração](https://biomejs.dev/reference/configuration/), [Docker multi-stage](https://docs.docker.com/build/building/multi-stage/) e [Playwright](https://playwright.dev/docs/intro).

## R4. Trava de contratos

**Decisão:** completar o adaptador Node ausente que o wrapper PowerShell já chamava. A trava registra SHA-256 dos testes/fixture e os três nomes coletados pelo Vitest; verificação confere hashes, quantidade, nomes e modificadores desabilitadores conhecidos.

**Limites:** adaptador restrito ao Vitest/frontend, sem alegação de suporte universal ou proteção contra alteração maliciosa do ambiente de execução. A coleta real é a contagem; o bloqueio sintático não é um analisador geral de todo JavaScript. Não usar aliases, casos parametrizados ou modificadores para reduzir o contrato. A flag `--json` deve ser a última na listagem: um caminho depois dela é arquivo de saída, não filtro.
