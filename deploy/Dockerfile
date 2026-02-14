# WeChat Cloud Hosting compatible Dockerfile (Prisma stable)
FROM node:20-bullseye-slim AS builder
WORKDIR /app

RUN sed -i '/bullseye-updates/d' /etc/apt/sources.list \
 && apt-get update -o Acquire::Retries=5 -o Acquire::http::Timeout=30 -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

ARG NPM_REGISTRY=https://registry.npmjs.org
ENV npm_config_registry=${NPM_REGISTRY} \
    npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000

# install deps (web + server)
COPY package*.json ./
COPY services/audit-core/web/package*.json services/audit-core/web/
COPY services/audit-core/server/package*.json services/audit-core/server/
COPY services/audit-core/server/prisma services/audit-core/server/prisma

RUN npm install --legacy-peer-deps --ignore-scripts --no-audit --no-fund --registry=${NPM_REGISTRY}

# copy sources
COPY services/audit-core/web services/audit-core/web
COPY services/audit-core/server services/audit-core/server
COPY services/audit-core/src services/audit-core/src
COPY services/audit-core/scripts services/audit-core/scripts
COPY services/extensions services/extensions

RUN sed -i '/^[[:space:]]*url[[:space:]]*=[[:space:]]*env("DATABASE_URL")[[:space:]]*$/d' services/audit-core/server/prisma/schema.prisma \
 && npm --prefix services/audit-core/server run prisma:generate

# ===== build-time envs (关键) =====
ARG VITE_BUILD_SHA=dev
ARG VITE_BUILD_VERSION=dev
ARG VITE_ENABLE_ASSESSMENT=0

ENV VITE_BUILD_SHA=$VITE_BUILD_SHA
ENV VITE_BUILD_VERSION=$VITE_BUILD_VERSION
ENV VITE_ENABLE_ASSESSMENT=$VITE_ENABLE_ASSESSMENT

# build web (Vite 在这里读取 import.meta.env)
RUN npm --prefix services/audit-core/web run build


############################
# Runner
############################
FROM node:20-bullseye-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN sed -i '/bullseye-updates/d' /etc/apt/sources.list \
 && apt-get update -o Acquire::Retries=5 -o Acquire::http::Timeout=30 -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# server workdir
WORKDIR /app/services/audit-core/server

# prod deps
ARG NPM_REGISTRY=https://registry.npmjs.org
COPY --from=builder /app/services/audit-core/server/package*.json ./
COPY --from=builder /app/services/audit-core/server/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/services/audit-core/server/prisma ./prisma
RUN sed -i 's/\r$//' ./prisma/init-db.sh && chmod +x ./prisma/init-db.sh

ENV npm_config_ignore_scripts=true \
    npm_config_registry=${NPM_REGISTRY} \
    npm_config_fetch_retries=5 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=120000
RUN npm install --omit=dev --legacy-peer-deps --no-audit --no-fund --registry=${NPM_REGISTRY}

# prisma engines
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
RUN mkdir -p ./node_modules/.bin \
 && ln -sf ../prisma/build/index.js ./node_modules/.bin/prisma

# copy runtime code
COPY --from=builder /app/services/audit-core/server/src ./src
COPY --from=builder /app/services/audit-core/server/scripts ./scripts
COPY --from=builder /app/services/audit-core/src /app/services/audit-core/src
COPY --from=builder /app/services/audit-core/web/dist /app/services/audit-core/web/dist
COPY --from=builder /app/services/extensions /app/services/extensions

# IMPORTANT: make entrypoints resolve server deps (express, etc.)
RUN ln -sf /app/services/audit-core/server/node_modules /app/services/audit-core/node_modules \
 && ln -sf /app/services/audit-core/server/node_modules /app/services/node_modules

EXPOSE 3000
ENV WEB_DIST=/app/services/audit-core/web/dist

CMD ["/bin/sh", "-c", "./prisma/init-db.sh && node src/index.js"]

