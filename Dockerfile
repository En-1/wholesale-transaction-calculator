# syntax=docker/dockerfile:1.7
#
# Многостадийная сборка SPA «Калькулятор расчёта оптовых сделок».
# Стадии:
#   - deps    : установка зависимостей (использует package-lock.json при наличии).
#   - dev     : Vite dev server для docker-compose.dev.yml (target: dev).
#   - build   : проверка качества и продовая сборка статики (Vite -> dist/).
#   - runtime : nginx с собранной статикой для прод-выкладки.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
# Используем npm ci, если есть lock-файл; иначе npm install.
# Для воспроизводимой сборки в CI обязателен package-lock.json
# — он создаётся автоматически при первом npm install и должен коммититься.
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi

FROM deps AS dev
WORKDIR /app
ENV NODE_ENV=development
EXPOSE 8080
CMD ["npm", "run", "dev"]

FROM deps AS build
ENV NODE_ENV=production
COPY . .
RUN npm run lint
RUN npm test
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
RUN addgroup -S app && adduser -S app -G app
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
