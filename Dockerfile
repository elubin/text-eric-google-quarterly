# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json ./
COPY src ./src

ENV TZ=America/New_York
ENV QUARTERLY_MONTHS=1,4,7,10
ENV QUARTERLY_DAY_OF_MONTH=1
ENV RUN_AT=13:00
ENV WEB_PORT=8891
ENV WEB_UI_ENABLED=1

EXPOSE 8891

CMD ["node", "src/index.js"]
