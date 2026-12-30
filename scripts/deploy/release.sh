#!/usr/bin/env bash
# Promoção e retorno da landing (002-deploy-landing, logic/release-flow.md §6-7).
# Executado por .github/workflows/release.yml com a identidade de produção (ambiente "production").
# Entradas (env): ACTION=promote|rollback, TARGET=production|rehearsal, INPUT_DIGEST (opcional),
#                 GCP_PROJECT, GCP_REGION, IMAGE.
# Saída: apenas resultados e códigos [a-z-]+; nunca conteúdo de perfil ou aceite.
set -euo pipefail

: "${ACTION:?}" "${TARGET:?}" "${GCP_PROJECT:?}" "${GCP_REGION:?}" "${IMAGE:?}"
PREVIEW_SERVICE=neonurhome-preview
RUNTIME_SA="run-prod@${GCP_PROJECT}.iam.gserviceaccount.com"
PROD_CONFIG=/app/content/belotti.production.json
G=(--project="$GCP_PROJECT" --region="$GCP_REGION" --quiet)
VERIFY=(python3 scripts/deploy/verify_release.py)

fail() { echo "release: blocked: $1"; exit 1; }
note() { echo "$1"; echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }
is_digest() { [[ "$1" =~ ^sha256:[0-9a-f]{64}$ ]]; }

case "$TARGET" in
  production) SERVICE=neonurhome; STAGE=production ;;
  rehearsal) SERVICE=neonurhome-rehearsal; STAGE=preview ;;
  *) fail invalid-target ;;
esac
case "$ACTION" in promote | rollback) ;; *) fail invalid-action ;; esac

# 004-acesso-equipe (ADR-007 e ADR-010): com banco, a instância mínima é 1 (sem espera de
# partida a frio para quem entra) e o segredo e as origens autorizadas são obrigatórios.
# Tudo é validado ANTES de qualquer chamada ao gcloud. Sem CLOUDSQL_INSTANCE nada muda.
# O ensaio (rehearsal) NUNCA usa o banco de produção: fora da produção a configuração do banco
# é descartada, mesmo que o workflow a repasse.
if [[ "$TARGET" != production ]]; then
  unset CLOUDSQL_INSTANCE DATABASE_URL_SECRET ACCESS_ALLOWED_ORIGINS MODULES FILES_BUCKET
fi
MIN_INSTANCES="${MIN_INSTANCES:-0}"
MIN_FLAG=(--min-instances=0)
DB_FLAGS=()
UPDATE_FLAGS=()
if [[ -n "${CLOUDSQL_INSTANCE:-}" ]]; then
  [[ "$MIN_INSTANCES" =~ ^[0-9]+$ ]] || fail invalid-min-instances
  ((MIN_INSTANCES >= 1)) || fail min-instances-with-database
  [[ "$CLOUDSQL_INSTANCE" =~ ^[a-z0-9-]+:[a-z0-9-]+:[a-z0-9-]+$ ]] || fail invalid-cloudsql-instance
  [[ "${DATABASE_URL_SECRET:-}" =~ ^[A-Za-z0-9_-]+$ ]] || fail missing-database-secret
  [[ "${ACCESS_ALLOWED_ORIGINS:-}" =~ ^[A-Za-z0-9:/.,-]+$ ]] || fail missing-allowed-origins
  MIN_FLAG=(--min-instances="$MIN_INSTANCES")
  DB_FLAGS=(--add-cloudsql-instances="$CLOUDSQL_INSTANCE"
    --set-secrets="DATABASE_URL=${DATABASE_URL_SECRET}:latest")
  UPDATE_FLAGS=("${MIN_FLAG[@]}" "${DB_FLAGS[@]}")
elif [[ -n "${DATABASE_URL_SECRET:-}" ]]; then
  fail database-secret-without-instance
fi
# 021 (FR-021, FR-022, D-009): os cinco módulos saem sempre explícitos, ligados ou desligados, com
# o bucket de arquivos da produção. Assim nada depende do que ficou configurado no serviço.
MODULE_ENVS=""
if [[ -n "${MODULES:-}" ]]; then
  known=(residents care medication supplies reports)
  [[ "$MODULES" =~ ^[a-z]+(,[a-z]+)*$ ]] || fail invalid-modules
  for module in ${MODULES//,/ }; do
    [[ " ${known[*]} " == *" $module "* ]] || fail invalid-modules
  done
  [[ "${FILES_BUCKET:-}" =~ ^[a-z0-9][a-z0-9._-]+$ ]] || fail missing-files-bucket
  [[ "$FILES_BUCKET" != *-teste ]] || fail test-bucket-in-production
  [[ -n "${CLOUDSQL_INSTANCE:-}" ]] || fail modules-without-database
  for module in "${known[@]}"; do
    [[ ",$MODULES," == *",$module,"* ]] && state=true || state=false
    MODULE_ENVS+=",${module^^}_ENABLED=${state}"
  done
  MODULE_ENVS+=",FILES_STORAGE=gcs,FILES_BUCKET=${FILES_BUCKET}"
fi
# As origens têm vírgulas: com banco, as variáveis passam a usar o delimitador alternativo "@".
with_access_envs() {
  if [[ -n "${CLOUDSQL_INSTANCE:-}" ]]; then
    printf '^@^%s@ACCESS_ALLOWED_ORIGINS=%s@ACCESS_COOKIE_SECURE=true' "${1//,/@}" "$ACCESS_ALLOWED_ORIGINS"
  else
    printf '%s' "$1"
  fi
}

service_exists() {
  gcloud run services describe "$1" "${G[@]}" --format='value(metadata.name)' >/dev/null 2>&1
}
service_json() { gcloud run services describe "$1" "${G[@]}" --format=json; }
# Revisão com 100% do tráfego (vazio se não houver).
serving_revision() {
  service_json "$1" | python3 -c '
import json, sys
traffic = json.load(sys.stdin).get("status", {}).get("traffic", [])
full = [t.get("revisionName", "") for t in traffic if t.get("percent") == 100]
print(full[0] if full else "")'
}
# Campo ("revisionName" ou "url") da entrada de tráfego com a tag informada.
tag_field() {
  service_json "$1" | python3 -c '
import json, sys
tag, field = sys.argv[1], sys.argv[2]
traffic = json.load(sys.stdin).get("status", {}).get("traffic", [])
print(next((t.get(field, "") for t in traffic if t.get("tag") == tag), ""))' "$2" "$3"
}
service_url() { gcloud run services describe "$1" "${G[@]}" --format='value(status.url)'; }
# Digest com que a revisão foi publicada: a variável APP_IMAGE_DIGEST da revisão, a mesma
# exposta em /api/public/version. Não usar status.imageDigest nem spec.containers[].image:
# o Cloud Run os reescreve com o manifesto resolvido, que difere do digest publicado
# quando a imagem é um índice multiplataforma (R-012).
revision_digest() {
  gcloud run revisions describe "$1" "${G[@]}" --format=json | python3 -c '
import json, re, sys
containers = json.load(sys.stdin).get("spec", {}).get("containers", [{}])
env = {e.get("name"): e.get("value", "") for e in containers[0].get("env", [])}
value = env.get("APP_IMAGE_DIGEST", "")
print(value if re.fullmatch(r"sha256:[0-9a-f]{64}", value) else "")'
}
mark_registry() { # $1 = digest servido agora, $2 = digest anterior (opcional); só produção
  [[ "$TARGET" == production ]] || return 0
  gcloud artifacts docker tags add "${IMAGE}@$1" "${IMAGE}:prod" --quiet
  if is_digest "${2:-}"; then
    gcloud artifacts docker tags add "${IMAGE}@$2" "${IMAGE}:prod-previous" --quiet
  fi
}

rollback() {
  service_exists "$SERVICE" || fail no-service
  local start prev cur prev_digest cur_digest url
  start=$(date +%s)
  prev=$(tag_field "$SERVICE" previous revisionName)
  [[ -n "$prev" ]] || fail no-previous-revision
  cur=$(serving_revision "$SERVICE")
  prev_digest=$(revision_digest "$prev")
  cur_digest=$(revision_digest "$cur")
  gcloud run services update-traffic "$SERVICE" "${G[@]}" --to-revisions="${prev}=100"
  gcloud run services update-traffic "$SERVICE" "${G[@]}" --update-tags="previous=${cur}"
  url=$(service_url "$SERVICE")
  "${VERIFY[@]}" "$url" --digest "$prev_digest" --stage "$STAGE" || fail rollback-verification-failed
  mark_registry "$prev_digest" "$cur_digest"
  note "Retorno concluído em $(($(date +%s) - start)) s: ${cur} → ${prev} (${prev_digest})."
}

promote() {
  local preview_rev preview_digest digest ref envs url old_rev old_digest new_rev cand_url
  preview_rev=$(serving_revision "$PREVIEW_SERVICE")
  preview_digest=$(revision_digest "$preview_rev")
  digest="${INPUT_DIGEST:-$preview_digest}"
  is_digest "$digest" || fail invalid-digest
  if [[ "$TARGET" == production && "$digest" != "$preview_digest" ]]; then
    fail not-validated-in-preview
  fi
  ref="${IMAGE}@${digest}"
  envs="APP_STAGE=${STAGE},APP_IMAGE_DIGEST=${digest}${MODULE_ENVS}"

  if [[ "$TARGET" == production ]]; then
    # Gate na própria imagem candidata, ANTES de qualquer comando de implantação (ADR-007).
    gcloud auth configure-docker "${GCP_REGION}-docker.pkg.dev" --quiet
    # Imagem ausente (p. ex. removida pela retenção): recusa com código, sem traceback do shell.
    docker pull --quiet "$ref" >/dev/null || fail image-unavailable
    docker run --rm "$ref" python -m app.release_gate \
      --config "$PROD_CONFIG" --static /app/frontend/dist || fail production-gate
    envs="${envs},PUBLIC_SITE_CONFIG=${PROD_CONFIG}"
  fi
  envs=$(with_access_envs "$envs")

  if ! service_exists "$SERVICE"; then
    # Primeira criação: o Cloud Run não aceita --no-traffic (ADR-007 §3).
    gcloud run deploy "$SERVICE" "${G[@]}" --image="$ref" --service-account="$RUNTIME_SA" \
      --no-invoker-iam-check "${MIN_FLAG[@]}" "${DB_FLAGS[@]}" --max-instances=2 \
      --memory=512Mi --cpu=1 --set-env-vars="$envs"
    url=$(service_url "$SERVICE")
    if ! "${VERIFY[@]}" "$url" --digest "$digest" --stage "$STAGE"; then
      gcloud run services update "$SERVICE" "${G[@]}" --invoker-iam-check
      fail verification-failed-access-withdrawn
    fi
    mark_registry "$digest"
    note "Serviço ${SERVICE} criado servindo ${digest}."
    return 0
  fi

  old_rev=$(serving_revision "$SERVICE")
  old_digest=$(revision_digest "$old_rev")
  gcloud run deploy "$SERVICE" "${G[@]}" --image="$ref" --no-traffic --tag=candidate \
    "${UPDATE_FLAGS[@]}" --update-env-vars="$envs"
  cand_url=$(tag_field "$SERVICE" candidate url)
  new_rev=$(tag_field "$SERVICE" candidate revisionName)
  [[ -n "$cand_url" && -n "$new_rev" ]] || fail candidate-not-found
  if ! "${VERIFY[@]}" "$cand_url" --digest "$digest" --stage "$STAGE"; then
    gcloud run services update-traffic "$SERVICE" "${G[@]}" --remove-tags=candidate
    fail candidate-verification-failed
  fi
  gcloud run services update-traffic "$SERVICE" "${G[@]}" --to-revisions="${new_rev}=100"
  gcloud run services update-traffic "$SERVICE" "${G[@]}" --remove-tags=candidate
  gcloud run services update-traffic "$SERVICE" "${G[@]}" --update-tags="previous=${old_rev}"
  url=$(service_url "$SERVICE")
  if ! "${VERIFY[@]}" "$url" --digest "$digest" --stage "$STAGE"; then
    note "Verificação pós-troca falhou; retornando à revisão anterior."
    rollback
    fail post-switch-verification-failed
  fi
  mark_registry "$digest" "$old_digest"
  note "Promoção concluída: ${old_rev} (${old_digest}) → ${new_rev} (${digest}) em ${SERVICE}."
}

"$ACTION"
