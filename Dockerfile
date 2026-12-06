# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json ./
COPY src ./src

ENV TZ=America/New_York
ENV RUN_AT=13:00,19:00

CMD ["node", "src/index.js"]
