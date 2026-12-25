# ==============================================================================
# Stage 1: Build Frontend (Vite)
# Node 22+ is required: server/db.js uses the built-in node:sqlite module.
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Cache package manifests
COPY package*.json ./
RUN npm ci

# Vite inlines VITE_* vars at build time; pass them as build args, e.g.
#   docker build --build-arg VITE_STRIPE_PUBLISHABLE_KEY=pk_live_...
# (docker-compose.yml forwards them from .env automatically.)
ARG VITE_STRIPE_PUBLISHABLE_KEY=
ARG VITE_FIREBASE_API_KEY=
ARG VITE_FIREBASE_AUTH_DOMAIN=
ARG VITE_FIREBASE_PROJECT_ID=
ARG VITE_FIREBASE_STORAGE_BUCKET=
ARG VITE_FIREBASE_MESSAGING_SENDER_ID=
ARG VITE_FIREBASE_APP_ID=
ARG VITE_FIREBASE_APPCHECK_KEY=
ARG VITE_SITE_URL=
ARG VITE_API_URL=/api
ARG VITE_GA_MEASUREMENT_ID=
ENV VITE_STRIPE_PUBLISHABLE_KEY=$VITE_STRIPE_PUBLISHABLE_KEY \
    VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
    VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
    VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID \
    VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET \
    VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID \
    VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID \
    VITE_FIREBASE_APPCHECK_KEY=$VITE_FIREBASE_APPCHECK_KEY \
    VITE_SITE_URL=$VITE_SITE_URL \
    VITE_API_URL=$VITE_API_URL \
    VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID

# Copy source (.dockerignore keeps node_modules/dist/.env/*.db out) and build.
# Vite copies public/ into dist/, so the runner does not need public/.
COPY . .
RUN npm run build

# ==============================================================================
# Stage 2: Production Unified Server
# Runtime needs only server/ (incl. server/data catalogue JSON), dist/ and
# production node_modules. No src/ at runtime.
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
# Default port; override with -e PORT=... (EXPOSE below is documentation).
ENV PORT=3001
# SQLite DB on the persistent volume (see VOLUME + docker-compose.yml).
# Absolute path: server/db.js resolves DATABASE_FILE against the cwd,
# and an absolute value wins over the cwd.
ENV DATABASE_FILE=/app/data/eshop.db

# Install only production dependencies
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Backend + compiled frontend
COPY server/ ./server/
COPY --from=builder /app/dist ./dist

# Data dir owned by the non-root runtime user. Declared before VOLUME so a
# fresh named volume inherits this ownership and node can write the DB.
RUN mkdir -p /app/data && chown -R node:node /app
VOLUME ["/app/data"]

USER node

EXPOSE 3001

# Healthcheck for container orchestrators (Docker, Kubernetes, Cloud Run).
# Shell form so a runtime PORT override is honoured.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider "http://127.0.0.1:${PORT:-3001}/api/health" || exit 1

CMD ["node", "server/index.js"]
