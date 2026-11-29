# syntax=docker/dockerfile:1

# ---- deps: install production dependencies only ----
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---- runtime ----
FROM node:26-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    STATIC_DIR=/app/public \
    DB_PATH=/data/eclat.db \
    NODE_OPTIONS=--disable-warning=ExperimentalWarning

RUN apk add --no-cache tini && mkdir -p /data && chown node:node /data
WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node server ./server
# Only the public website files go into the static directory.
COPY --chown=node:node *.html *.css *.js *.webp *.jpg *.jpeg *.png *.avif ./public/
RUN rm -f ./public/eslint.config.js

# Run as the unprivileged built-in "node" user, never root.
USER node
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1

# tini forwards signals so the server shuts down gracefully on `docker stop`.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server/index.js"]
