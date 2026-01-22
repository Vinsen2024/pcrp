# ===== Build stage =====
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY services/audit-core/apps/web/package*.json services/audit-core/apps/web/
COPY services/audit-core/apps/server/package*.json services/audit-core/apps/server/
COPY services/audit-core/apps/server/prisma services/audit-core/apps/server/prisma
RUN npm ci

COPY services/audit-core/apps/web services/audit-core/apps/web
COPY services/audit-core/apps/server services/audit-core/apps/server

RUN VITE_BUILD_SHA="$(git rev-parse --short HEAD 2>/dev/null || date -u +%Y%m%d%H%M%S)" \
  npm --prefix services/audit-core/apps/web run build
RUN npm --prefix services/audit-core/apps/server run build || true

# ===== Runtime stage =====
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/services/audit-core/apps/server /app/services/audit-core/apps/server
COPY --from=builder /app/services/audit-core/apps/web/dist /app/services/audit-core/apps/web/dist

WORKDIR /app/services/audit-core/apps/server
RUN npm ci --omit=dev

EXPOSE 3000
ENV WEB_DIST=/app/services/audit-core/apps/web/dist
CMD ["node", "src/index.js"]
