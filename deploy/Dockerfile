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
COPY apps/web/package*.json apps/web/
COPY apps/server/package*.json apps/server/
COPY apps/server/prisma apps/server/prisma
RUN npm --prefix apps/web install --legacy-peer-deps
RUN npm --prefix apps/server install --legacy-peer-deps

# Copy source
COPY apps/web apps/web
COPY apps/server apps/server

# Build web
RUN npm --prefix apps/web run build

FROM node:20-bullseye-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# Install SSL libs required by Prisma engines (runtime)
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app/apps/server
COPY --from=builder /app/apps/server/package*.json ./
COPY --from=builder /app/apps/server/prisma ./prisma
RUN npm config set registry https://registry.npmmirror.com \
 && npm install --omit=dev --legacy-peer-deps

COPY --from=builder /app/apps/server/src ./src
COPY --from=builder /app/apps/web/dist /app/apps/web/dist

EXPOSE 3000
CMD ["node", "src/index.js"]
