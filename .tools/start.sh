#!/usr/bin/env bash
# Inicia o app NeoNurHome localmente COM banco (PostgreSQL local em Docker), a partir de qualquer pasta.
#
#   .tools/start.sh                 sobe o banco, migra, cria o gestor se ainda não houver contas e inicia o app
#   .tools/start.sh --manager       redefine/cria o gestor de teste (dr.gestor) mesmo que já haja contas
#   .tools/start.sh --build         força o build do frontend antes de iniciar
#   .tools/start.sh --port 8001     troca a porta (padrão 8000)
#
# Uso LOCAL: banco e credenciais são descartáveis e fictícios (docker-compose.dev.yml).
# Nunca aponte DATABASE_URL para um banco com dados reais. Pare com Ctrl+C.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PORT=8000
FORCE_BUILD=0
MANAGER=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --build) FORCE_BUILD=1 ;;
    --manager) MANAGER=1 ;;
    --port) PORT="${2:?informe a porta}"; shift ;;
    -h | --help) sed -n '2,10p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "Opção desconhecida: $1 (use --help)" >&2; exit 2 ;;
  esac
  shift
done
[[ "$PORT" =~ ^[0-9]{2,5}$ ]] || { echo "Porta inválida: $PORT" >&2; exit 2; }

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }

# Python do ambiente do projeto (Windows usa Scripts/, Linux e macOS usam bin/).
if [[ -x .venv/Scripts/python.exe ]]; then PY=.venv/Scripts/python.exe
elif [[ -x .venv/bin/python ]]; then PY=.venv/bin/python
else
  echo "Ambiente Python ausente. Crie com:" >&2
  echo "  uv venv --python 3.14 .venv" >&2
  echo "  uv pip sync --require-hashes --python $([[ -d .venv/Scripts ]] && echo .venv/Scripts/python.exe || echo .venv/bin/python) backend/requirements-dev.lock" >&2
  exit 1
fi
command -v docker >/dev/null || { echo "Docker não encontrado: abra o Docker Desktop e tente de novo." >&2; exit 1; }

# Frontend compilado: o FastAPI serve frontend/dist.
if [[ "$FORCE_BUILD" == 1 || ! -f frontend/dist/index.html ]]; then
  say "Compilando o frontend"
  [[ -d frontend/node_modules ]] || npm --prefix frontend ci
  npm --prefix frontend run build
fi

export APP_STAGE="${APP_STAGE:-preview}"
export PYTHONPATH="$ROOT/backend${PYTHONPATH:+:$PYTHONPATH}"
export DATABASE_URL="${DATABASE_URL:-postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev}"
export ACCESS_COOKIE_SECURE="${ACCESS_COOKIE_SECURE:-false}"
export ACCESS_ALLOWED_ORIGINS="${ACCESS_ALLOWED_ORIGINS:-http://127.0.0.1:$PORT,http://localhost:$PORT}"
# Residentes (006): fotos e anexos numa pasta local descartável, fora de frontend/dist.
export FILES_STORAGE="${FILES_STORAGE:-local}"
export FILES_LOCAL_DIR="${FILES_LOCAL_DIR:-$ROOT/.test-tmp/files-dev}"

say "Subindo o PostgreSQL local (docker-compose.dev.yml)"
docker compose -f docker-compose.dev.yml up -d --wait db

say "Aplicando as migrações"
"$PY" -m app.db.migrate

# Sem nenhuma conta ainda, ninguém conseguiria entrar: cria o gestor de teste agora.
ACCOUNTS=$("$PY" - <<'PYEOF'
import os, psycopg
with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
    print(conn.execute("SELECT count(*) FROM access_accounts").fetchone()[0])
PYEOF
)
if [[ "$MANAGER" == 1 || "$ACCOUNTS" == 0 ]]; then
  say "Gestor de teste dr.gestor: defina a senha (não aparece na tela; mínimo 6 caracteres)"
  # O getpass do Python não recebe o teclado no terminal do Git Bash (mintty) no Windows:
  # a senha é lida pelo próprio Bash e passada pela entrada padrão (nunca pela linha de comando).
  while :; do
    read -rsp "Senha: " MANAGER_PASSWORD; echo
    read -rsp "Repita a senha: " MANAGER_CONFIRM; echo
    if [[ "$MANAGER_PASSWORD" != "$MANAGER_CONFIRM" ]]; then echo "As senhas não conferem. Tente de novo."
    elif (( ${#MANAGER_PASSWORD} < 6 )); then echo "Use pelo menos 6 caracteres."
    else break
    fi
  done
  unset MANAGER_CONFIRM
  printf '%s\n' "$MANAGER_PASSWORD" | "$PY" -m app.access.bootstrap create-manager \
      --username dr.gestor --name "Gestor de Teste" --password-stdin 2>/dev/null \
    || printf '%s\n' "$MANAGER_PASSWORD" | "$PY" -m app.access.bootstrap reset-password \
      --username dr.gestor --password-stdin
  unset MANAGER_PASSWORD
  # Redefinir a senha não reativa a conta: o gestor de TESTE volta ativo e desbloqueado (só banco local).
  "$PY" - <<'PYEOF'
import os
from urllib.parse import urlparse

import psycopg

url = os.environ["DATABASE_URL"]
if urlparse(url).hostname not in ("127.0.0.1", "localhost"):
    raise SystemExit("Banco não local: o gestor de teste não foi reativado.")
with psycopg.connect(url) as conn:
    conn.execute(
        "UPDATE access_accounts SET active = true, failed_attempts = 0, locked_until = NULL"
        " WHERE username = 'dr.gestor'"
    )
print("Gestor de teste dr.gestor ativo.")
PYEOF
fi

# O psycopg assíncrono não roda no loop padrão do Windows.
LOOP_ARGS=()
case "$(uname -s)" in MINGW* | MSYS* | CYGWIN*) LOOP_ARGS=(--loop app.loop:selector_loop_factory) ;; esac

say "App em http://127.0.0.1:$PORT/entrar  ·  Ctrl+C para parar"
exec "$PY" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port "$PORT" "${LOOP_ARGS[@]}"
