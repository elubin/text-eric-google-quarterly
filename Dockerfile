# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json ./
COPY src ./src

ENV TZ=America/New_York
ENV RUN_AT=13:00,19:00
ENV WEB_PORT=8787
ENV WEB_UI_ENABLED=1

EXPOSE 8787

CMD ["node", "src/index.js"]
