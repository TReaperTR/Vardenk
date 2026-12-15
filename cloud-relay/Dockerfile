FROM node:24-alpine

WORKDIR /app

# Zero npm dependencies — pure Node.js 24 stdlib + built-in node:sqlite
COPY protocol.mjs server.mjs ./

RUN mkdir -p /data && chown -R node:node /app /data

USER node

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DB_PATH=/data/vardenk-relay.db \
    ALLOWED_ORIGINS=* \
    RATE_LIMIT_MAX=120 \
    TRUST_PROXY=0

EXPOSE 8787

VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
