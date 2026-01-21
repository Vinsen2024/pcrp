# ===== Build stage =====
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY apps/web/package*.json apps/web/
COPY apps/server/package*.json apps/server/
COPY apps/server/prisma apps/server/prisma
RUN npm ci

COPY apps/web apps/web
COPY apps/server apps/server

RUN VITE_BUILD_SHA="$(git rev-parse --short HEAD 2>/dev/null || date -u +%Y%m%d%H%M%S)" \
  npm --prefix apps/web run build
RUN npm --prefix apps/server run build || true

# ===== Runtime stage =====
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/apps/server /app/apps/server
COPY --from=builder /app/apps/web/dist /app/apps/web/dist

WORKDIR /app/apps/server
RUN npm ci --omit=dev

EXPOSE 3000
CMD ["node", "src/index.js"]
