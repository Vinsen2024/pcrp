# WeChat Cloud Hosting compatible Dockerfile (Prisma stable)
# Use bullseye-slim to match Prisma's openssl-1.1.x expectation

FROM node:20-bullseye-slim AS builder
WORKDIR /app

# Install SSL libs required by Prisma engines
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# Optional: registry mirror (helps in CN networks)
RUN npm config set registry https://registry.npmmirror.com \
 && npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 120000

# Install deps per app (no root lockfile required)
COPY services/audit-core/apps/web/package*.json services/audit-core/apps/web/
COPY services/audit-core/apps/server/package*.json services/audit-core/apps/server/
COPY services/audit-core/apps/server/prisma services/audit-core/apps/server/prisma
RUN npm --prefix services/audit-core/apps/web install --legacy-peer-deps
RUN npm --prefix services/audit-core/apps/server install --legacy-peer-deps

# Copy source
COPY services/audit-core/apps/web services/audit-core/apps/web
COPY services/audit-core/apps/server services/audit-core/apps/server
COPY services/extensions services/extensions

# Build web
RUN npm --prefix services/audit-core/apps/web run build

FROM node:20-bullseye-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# Install SSL libs required by Prisma engines (runtime)
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app/services/audit-core/apps/server
COPY --from=builder /app/services/audit-core/apps/server/package*.json ./
COPY --from=builder /app/services/audit-core/apps/server/prisma ./prisma
RUN npm config set registry https://registry.npmmirror.com \
 && npm install --omit=dev --legacy-peer-deps --no-audit --no-fund \
 && npm install express --omit=dev --legacy-peer-deps --no-audit --no-fund

COPY --from=builder /app/services/audit-core/apps/server/src ./src
COPY --from=builder /app/services/audit-core/apps/web/dist /app/services/audit-core/apps/web/dist
COPY --from=builder /app/services/extensions /app/services/extensions

EXPOSE 3000
ENV WEB_DIST=/app/services/audit-core/apps/web/dist
CMD ["node", "src/index.js"]
