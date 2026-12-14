FROM node:24-bookworm-slim
WORKDIR /app
COPY *.mjs ./
COPY admin/ ./admin/
COPY assets/ ./assets/
COPY vendor/ ./vendor/
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV HOST=0.0.0.0 PORT=4317 DATA_DIR=/app/data
EXPOSE 4317
CMD ["node","server.mjs"]
