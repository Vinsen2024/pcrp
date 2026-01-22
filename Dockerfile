# ===== Build stage =====
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY services/audit-core/web/package*.json services/audit-core/web/
COPY services/audit-core/server/package*.json services/audit-core/server/
COPY services/audit-core/server/prisma services/audit-core/server/prisma
RUN npm ci

COPY services/audit-core/web services/audit-core/web
COPY services/audit-core/server services/audit-core/server

RUN VITE_BUILD_SHA="$(git rev-parse --short HEAD 2>/dev/null || date -u +%Y%m%d%H%M%S)" \
  npm --prefix services/audit-core/web run build
RUN npm --prefix services/audit-core/server run build || true

# ===== Runtime stage =====
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/services/audit-core/server /app/services/audit-core/server
COPY --from=builder /app/services/audit-core/web/dist /app/services/audit-core/web/dist

WORKDIR /app/services/audit-core/server
RUN npm ci --omit=dev

EXPOSE 3000
ENV WEB_DIST=/app/services/audit-core/web/dist
CMD ["node", "src/index.js"]
