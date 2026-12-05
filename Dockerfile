FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM ghcr.io/astral-sh/uv:0.11.29@sha256:eb2843a1e56fd9e30c7276ce1a52cba86e64c7b385f5e3279a0e08e02dd058fc AS uv-tools

FROM python:3.14-slim@sha256:f57c4c23b985d95deea5bc5249e2f9c8a512b4cc9d5d3fd31900cbd2f5f0a604 AS runtime
ARG APP_COMMIT=
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080 APP_STAGE=preview APP_COMMIT=${APP_COMMIT} \
    PYTHONPATH=/app/backend
WORKDIR /app
COPY backend/requirements.lock backend/requirements.lock
RUN --mount=from=uv-tools,source=/uv,target=/bin/uv \
    uv pip sync --system --no-cache --require-hashes backend/requirements.lock \
    && useradd --uid 10001 --create-home appuser
COPY --chown=10001:10001 backend/app/ backend/app/
# Perfis e registros de aceite (sem dados pessoais) viajam na imagem; fora dos mounts públicos (ADR-007).
COPY --chown=10001:10001 content/ content/
COPY --from=frontend-build --chown=10001:10001 /build/frontend/dist/ frontend/dist/
USER 10001:10001
EXPOSE 8080
CMD ["sh", "-c", "exec python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port \"${PORT:-8080}\""]
