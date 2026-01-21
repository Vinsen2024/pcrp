# WeChat Cloud Hosting compatible Dockerfile (Prisma stable)
# Use bullseye-slim to match Prisma's openssl-1.1.x expectation

############################
# 1) Builder
############################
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

# Copy web source (explicitly list inputs to ensure cache invalidation)
COPY services/audit-core/apps/web/index.html services/audit-core/apps/web/
COPY services/audit-core/apps/web/tsconfig.json services/audit-core/apps/web/
COPY services/audit-core/apps/web/vite.config.ts services/audit-core/apps/web/
COPY services/audit-core/apps/web/src services/audit-core/apps/web/src

# Copy server source + extensions
COPY services/audit-core/apps/server services/audit-core/apps/server
COPY services/extensions services/extensions

# Build web
RUN npm --prefix services/audit-core/apps/web run build

# Generate Prisma Client in builder (force Prisma 5.22.0 to avoid Prisma 7 breaking changes)
# (Even if local deps change, this command always uses v5.22.0)
RUN cd services/audit-core/apps/server \
 && npx prisma@5.22.0 generate --schema prisma/schema.prisma


############################
# 2) Runner
############################
FROM node:20-bullseye-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# Install SSL libs required by Prisma engines (runtime)
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

# Workdir for server
WORKDIR /app/services/audit-core/apps/server

# Copy only what we need for installing prod deps
COPY --from=builder /app/services/audit-core/apps/server/package*.json ./
COPY --from=builder /app/services/audit-core/apps/server/prisma ./prisma
RUN sed -i 's/\r$//' ./prisma/init-db.sh && chmod +x ./prisma/init-db.sh

# IMPORTANT:
# - do NOT run lifecycle scripts in runtime image
# - install prod deps + express + prisma CLI pinned to 5.22.0
ENV npm_config_ignore_scripts=true
RUN npm config set registry https://registry.npmmirror.com \
 && npm install --omit=dev --legacy-peer-deps --no-audit --no-fund \
 && npm install express prisma@5.22.0 --omit=dev --legacy-peer-deps --no-audit --no-fund

# Copy generated Prisma client engines + @prisma client files from builder
COPY --from=builder /app/services/audit-core/apps/server/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/services/audit-core/apps/server/node_modules/@prisma ./node_modules/@prisma

# Copy server source + built web dist + extensions
COPY --from=builder /app/services/audit-core/apps/server/src ./src
COPY --from=builder /app/services/audit-core/apps/web/dist /app/services/audit-core/apps/web/dist
COPY --from=builder /app/services/extensions /app/services/extensions

EXPOSE 3000
ENV WEB_DIST=/app/services/audit-core/apps/web/dist

# Start server after DB init / migrate / seed
CMD ["/bin/sh", "-c", "./prisma/init-db.sh && node src/index.js"]
