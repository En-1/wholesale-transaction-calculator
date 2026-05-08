# syntax=docker/dockerfile:1.7
#
# Многостадийная сборка SPA «Калькулятор расчёта оптовых сделок».
# Стадии:
#   - deps    : установка зависимостей (использует package-lock.json).
#   - dev     : dev-сервер для docker-compose.dev.yml (target: dev).
#   - build   : проверка качества и продовая сборка статики.
#   - runtime : nginx с собранной статикой для прод-выкладки.
#
# TODO: проект сейчас не содержит package.json и конфиг сборщика.
# До их появления (через /speckit-plan) сборка не пройдёт. Это ожидаемо —
# Dockerfile подготовлен заранее под целевой стек React + TypeScript + Vite.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM deps AS dev
WORKDIR /app
ENV NODE_ENV=development
EXPOSE 8080
# Vite по умолчанию слушает 5173. В dev-контейнере привязываем к 8080
# и слушаем на 0.0.0.0, чтобы порт мапился из docker-compose.dev.yml.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "8080"]

FROM deps AS build
COPY . .
RUN npm run lint
RUN npm test -- --run
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
RUN addgroup -S app && adduser -S app -G app
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
