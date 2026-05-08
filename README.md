# Калькулятор расчёта оптовых сделок

Веб-инструмент для менеджеров опта. Моделирует финансовый результат сделки с учётом актуального прайса, скоринга клиента и акционных предложений и формирует договорные документы по утверждённому расчёту.

- Тип проекта: web (SPA, frontend-only).
- Стек: React + TypeScript + Tailwind CSS + Zustand + sonner. Сборщик уточняется (Vite / CRA — фиксируется через `/speckit-plan`).
- Репозиторий: http://gitlab.karatov.co/ai_dev/transaction-calculator
- Стандарт, по которому собран каркас: http://gitlab.karatov.co/ai_dev/standarts

Подробнее — в `docs/project-profile.md`. Работа агента — в `CLAUDE.md`.

## Структура репозитория

```
README.md                       общая точка входа
CLAUDE.md                       контекст и правила для ИИ-агента
.gitlab-ci.yml                  пайплайн (test → prod, ручной approve)
CODEOWNERS                      владельцы кода (нужно заполнить группы)
Dockerfile                      сборка SPA в nginx-образ (TODO под текущий стек)
docker-compose.dev.yml          локальный dev-стек: только app
.env.example                    шаблон переменных окружения (.env не коммитится)
.claude/
  mcp.json                      адреса корпоративных MCP-серверов
  skills/                       обязательный набор Claude Code (14 скиллов)
ai/                             правила агента: ограничения, инструменты, самопроверка
docs/
  00-index.md                   карта документов
  project-profile.md            назначение, стек, capabilities
  deployment-profile.md         среды, релиз, наблюдаемость
  service-catalog-entry.yml     карточка для Service Catalog MCP
templates/                      шаблоны задач, плана, MR, релиза, ADR
specs/                          spec-driven артефакты (создаются /speckit-*)
deploy/prod/                    скаффолд прод-выкладки (compose + CI пример)
src/                            существующий React-код калькулятора
```

## Локальный запуск (Docker)

На хост ставятся только Git, Docker, IDE. Остальное — внутри контейнеров.

```bash
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d
docker compose -f docker-compose.dev.yml logs -f app
```

> Для запуска нужны корневые манифесты фронтенда (`package.json`, конфиг сборщика, `index.html`). См. секцию **TODO для человека**: они генерируются `/speckit-plan` или добавляются вручную при первом запуске. Без них `Dockerfile` сейчас не соберётся.

Остановка и очистка:

```bash
docker compose -f docker-compose.dev.yml down
docker compose -f docker-compose.dev.yml down -v   # с удалением томов
```

## Проверки перед коммитом

После того как стек зафиксирован через `/speckit-plan`, в `Dockerfile` уже подключены `npm run lint`, `npm test -- --run`, `npm run build`. Локально:

```bash
docker compose -f docker-compose.dev.yml exec app npm run lint
docker compose -f docker-compose.dev.yml exec app npm test -- --run
docker compose -f docker-compose.dev.yml exec app npm run build
```

Эти же шаги выполняет CI на стадии `check` / `test` / `build` (см. `.gitlab-ci.yml`).

## Работа по spec-driven потоку

Стандарт предполагает spec-kit (CLI), который ставится через `uvx`. Для Claude Code обязательный набор скиллов уже скопирован в `.claude/skills/`. Стандартный путь по фиче:

```
/speckit-constitution     один раз при старте — принципы и границы
/speckit-specify «...»    создаёт specs/NNN-*/spec.md
/speckit-clarify          до 5 уточняющих вопросов, ответы зашиваются в spec
/speckit-plan             research.md, выбор стека, контракты, data-model
/speckit-tasks            tasks.md с зависимостями
/speckit-checklist        качество требований (для среднего/высокого риска)
/speckit-analyze          согласованность spec/plan/tasks перед MR
/speckit-implement        исполнение задач из tasks.md
/gitlab-issue             экспорт задач в GitLab issues
```

Git-обвязка spec-kit (`speckit-git-*`) и `gitlab-issue` уже подключены.

## Модель веток

Используется `main`-only (по согласованию: ветка `develop` для этого проекта не нужна).

```
feature/* ──► main ──(ручной деплой)──► production
hotfix/*  ──► main
```

- `main` всегда равна проду; прямых коммитов нет, только MR.
- Прод-деплой — только защищённый ручной job в GitLab CI (`deploy_prod`).
- Feature-ветки короткие: часы или дни.

## Безопасность

- Не коммитим `.env`, токены, ключи, пароли.
- Реальные секреты — в GitLab CI/CD variables (masked + protected).
- Прод-выкладку самостоятельно ИИ не запускает.

## TODO для человека

- [ ] Добавить корневые манифесты фронтенда: `package.json`, `tsconfig.json`, конфиг сборщика (Vite/CRA), `index.html`. Без них Docker-сборка не пройдёт. Лучше — через `/speckit-plan` после уточнений.
- [ ] Заполнить `CODEOWNERS` реальными группами GitLab.
- [ ] Заполнить TODO в `docs/deployment-profile.md` (test-стенд, prod host, владелец релиза, ротация секретов).
- [ ] Заполнить TODO в `docs/service-catalog-entry.yml` (id внешних сервисов, контакты, environments).
- [ ] Заполнить TODO в `docs/project-profile.md` (точные эндпоинты внешних API, провайдер аутентификации).
- [ ] Подтвердить `.gitlab-ci.yml`: на текущем шаге это болванка стандарта; для прод-выкладки SPA через Traefik можно перенести содержимое из `deploy/prod/gitlab-ci.example.yml`.
- [ ] Согласовать с архитектором адрес test-стенда, `PUBLIC_BASE_DOMAIN`, `TRAEFIK_CERT_RESOLVER`.
- [ ] Создать переменные `PROD_SSH_PRIVATE_KEY`, `PROD_HOST`, `PROD_USER`, `PROD_DEPLOY_PATH`, `CI_REGISTRY_*` в GitLab CI/CD variables.
