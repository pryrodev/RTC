# syntax=docker/dockerfile:1.7

FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV COREPACK_HOME=/corepack
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-venv libgl1 libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=rtc-pnpm-store,target=/pnpm/store \
    corepack enable && corepack install --global pnpm@11.22.0 && pnpm install --frozen-lockfile \
      --store-dir=/pnpm/store \
      --network-concurrency=8 \
      --fetch-retries=5 \
      --fetch-timeout=120000
COPY --from=ghcr.io/astral-sh/uv:0.10.12 /uv /uvx /bin/
COPY ocr-worker/pyproject.toml ocr-worker/uv.lock ./ocr-worker/
RUN --mount=type=cache,id=rtc-uv-store,target=/root/.cache/uv \
    uv sync --project ocr-worker --locked --no-dev --python /usr/bin/python3

FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /corepack /corepack
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/ocr-worker/.venv ./ocr-worker/.venv
COPY . .
RUN corepack enable && pnpm run build

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=10000 HOSTNAME=0.0.0.0 FASTALPR_PYTHON=/app/ocr-worker/.venv/bin/python
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/ocr-worker/worker.py ./ocr-worker/worker.py
COPY --from=deps --chown=node:node /app/ocr-worker/.venv ./ocr-worker/.venv
RUN mkdir -p /app/ocr-worker/.model-home && chown -R node:node /app/ocr-worker/.model-home
USER node
EXPOSE 10000
CMD ["node", "server.js"]
