# Quickstart — 006-residentes-cadastro-qr

Só dados **fictícios**. Comandos em PowerShell, a partir de `J:\NeoNurHome` (unidade maiúscula).

## 1. Pré-requisitos

- `npm.cmd --prefix frontend ci`; `.venv` sincronizado (`uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock`), já com `google-cloud-storage` e `segno` depois da T005.
- PostgreSQL local: `docker compose -f docker-compose.dev.yml up -d db`.
- Migrar: `$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'; .\.venv\Scripts\python.exe -m app.db.migrate` (deve listar `0002_residents`).
- Arquivos locais: `$env:FILES_STORAGE='local'; $env:FILES_LOCAL_DIR="$PWD\.test-tmp\files-dev"` (fora de `frontend/dist`).

## 2. Verificações automáticas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_006_residentes.py --basetemp=.test-tmp/q006-c -q   # 5/5
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/q006-all   # conformidade PostgreSQL NÃO pode aparecer como ignorada
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test; npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e; npm.cmd run test:e2e:access; cd ..
foreach ($s in '001-landing-institucional','002-deploy-landing','003-landing-seo-conversao','004-acesso-equipe','005-ajustes-landing-login','006-residentes-cadastro-qr') { .\.planning\scripts\powershell\check-contract-tests.ps1 -Slug $s }
```

Depois do E2E, restaurar evidências de outras features se forem regravadas: `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao` (e 004, se não for intencional).

## 3. Cenário manual (390, 768 e 1440 px; celular real recomendado)

Subir: `$env:ACCESS_COOKIE_SECURE='false'; $env:ACCESS_ALLOWED_ORIGINS='http://127.0.0.1:8000'; $env:APP_STAGE='preview'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --loop app.loop:selector_loop_factory`. Contas fictícias: gestor (bootstrap), enfermeiro e cuidador criados pela tela de equipe.

1. Enfermeiro: "Residentes" → "Cadastrar residente" → só o nome → "Salvar cadastro" → abre o perfil com "Não informado".
2. Enfermeiro: "Editar cadastro" → foto pela câmera (celular) → prévia → salvar; foto no cartão e no perfil. **Cronometrar SC-001** (nome + foto, meta < 2 min, pessoa que não desenvolveu).
3. Enfermeiro: CPF, RG, mensalidade, contratos e documentos aparecem como `***********`, sem permitir digitar.
4. Gestor: preencher CPF, mensalidade e anexar um PDF em "Documentos digitalizados"; tentar o mesmo CPF em outro residente → aviso de CPF já usado.
5. Gestor: "Equipe" → visibilidade → mostrar CPF para o enfermeiro; enfermeiro recarrega e vê o CPF; cuidador continua com `***********`.
6. Duas abas (gestor e enfermeiro) no mesmo residente: salvar numa, depois na outra → aviso de que o cadastro mudou, sem perder nada.
7. QR: abrir "QR do residente" → "Imprimir etiqueta" (QR + nome + nome da casa, sem foto/CPF) e "Baixar QR". Ler o QR impresso com a câmera de um celular **sem sessão** → login → abre o mesmo residente.
8. Arquivar e reativar; filtro de arquivados; histórico mostra autor, data e valor anterior, sem valores ocultos para o enfermeiro.
9. Remover um anexo: alerta de remoção definitiva; confirmar; some e aparece no histórico.
10. Teclado e texto a 200% nas telas de lista, cadastro, perfil e etiqueta.

## 4. Publicação na prévia (passo operacional, SÓ com autorização do usuário)

Nada disto é gate técnico da feature; cada passo mexe em nuvem ou no GitHub.

1. **Antes do push para `main`:** aplicar `0002_residents` no banco da prévia: `.\infra\db.ps1 -Environment preview -Migrate` (conta do cliente no gcloud). Sem isso o deploy da prévia falha (R-001).
2. Variáveis da prévia: `scripts/deploy/provision.ps1 -Step preview-files` (dry-run por padrão) define `FILES_STORAGE=gcs` e `FILES_BUCKET=app-casa-repouso-arquivos-teste` no serviço `neonurhome-preview`. A conta `run-preview` já tem `storage.objectUser` nesse bucket.
3. Push autorizado → CI publica a prévia; conferir `/api/public/version`, login com conta fictícia, cadastro, foto e QR pelo endereço `run.app`.
4. **Produção:** não ligar. Antes de qualquer promoção futura da `main`, aplicar `0002_residents` no `neonurhome` (`-AllowProduction`); sem `RESIDENTS_ENABLED=true` o módulo segue desligado.

## 5. Gate para residentes reais (documentar, não cumprir aqui — FR-041)

- Backup de arquivos definido e aprovado (ADR-011 §7) e restauração de banco **e** arquivos ensaiada.
- Senha mínima de 6 revisada (ADR-010) e retenção do registro de acessos decidida.
- Instância do banco e custo (Cloud SQL, Cloud Storage, mínimo 1) conferidos dentro do teto.
- Aceite do cliente sobre o escopo ampliado do cadastro (termo §6).
- Só então: `RESIDENTS_ENABLED=true` na produção, com autorização.
