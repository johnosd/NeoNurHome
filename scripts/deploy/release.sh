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
  envs="APP_STAGE=${STAGE},APP_IMAGE_DIGEST=${digest}"

  if [[ "$TARGET" == production ]]; then
    # Gate na própria imagem candidata, ANTES de qualquer comando de implantação (ADR-007).
    gcloud auth configure-docker "${GCP_REGION}-docker.pkg.dev" --quiet
    # Imagem ausente (p. ex. removida pela retenção): recusa com código, sem traceback do shell.
    docker pull --quiet "$ref" >/dev/null || fail image-unavailable
    docker run --rm "$ref" python -m app.release_gate \
      --config "$PROD_CONFIG" --static /app/frontend/dist || fail production-gate
    envs="${envs},PUBLIC_SITE_CONFIG=${PROD_CONFIG}"
  fi

  if ! service_exists "$SERVICE"; then
    # Primeira criação: o Cloud Run não aceita --no-traffic (ADR-007 §3).
    gcloud run deploy "$SERVICE" "${G[@]}" --image="$ref" --service-account="$RUNTIME_SA" \
      --no-invoker-iam-check --min-instances=0 --max-instances=2 --memory=512Mi --cpu=1 \
      --set-env-vars="$envs"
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
    --update-env-vars="$envs"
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
