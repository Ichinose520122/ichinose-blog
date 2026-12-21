FROM node:24-bookworm-slim AS editor
WORKDIR /build
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit
COPY editor/ ./editor/
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends fonts-wqy-zenhei \
    && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci --ignore-scripts --omit=dev --no-audit && npm cache clean --force
COPY *.mjs ./
COPY admin/ ./admin/
COPY --from=editor /build/admin/editor-bundle.js ./admin/
COPY assets/ ./assets/
COPY vendor/ ./vendor/
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV HOST=0.0.0.0 PORT=4317 DATA_DIR=/app/data
EXPOSE 4317
CMD ["node","server.mjs"]
