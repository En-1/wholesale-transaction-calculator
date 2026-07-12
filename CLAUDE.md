# CLAUDE.md — контекст и правила для агента

Калькулятор расчёта оптовых сделок: веб-инструмент для менеджеров опта, моделирует финансовый результат сделки с учётом актуального прайса, скоринга и акций.

- Стек: React + TypeScript + Tailwind CSS + Zustand + sonner. Сборщик и тулинг финализируются через `/speckit-plan` (см. `docs/project-profile.md`).
- Репозиторий проекта: http://gitlab.karatov.co/ai_dev/transaction-calculator
- Каркас собран по стандарту: http://gitlab.karatov.co/ai_dev/standarts
- Движок spec-kit (`.specify/`) сгенерирован пиновано: `uvx --from git+https://github.com/github/spec-kit.git@292eaa6c specify init . --script sh` (spec-kit 0.12.10.dev0). Для воспроизводимого ре-инита использовать этот же коммит.

## Обязательные документы (читать в начале сессии)

- `docs/00-index.md` — карта документов проекта.
- `docs/project-profile.md` — назначение, стек, capabilities, особые правила для LLM.
- `docs/deployment-profile.md` — среды, релиз, наблюдаемость, секреты.
- `docs/service-catalog-entry.yml` — карточка сервиса для Service Catalog MCP.
- `ai/constraints.md` — ограничения.
- `ai/allowed-tools.md` — разрешённые инструменты.
- `ai/self-checks.md` — самопроверка перед сдачей.
- `ai/output-format.md` — формат ответа.
- `ai/anti-patterns.md` — анти-паттерны.
- `ai/escalation-rules.md` — когда останавливаться и звать человека.

## Шаблоны

- `templates/task-spec.md` — описание задачи (минимум на любую новую работу).
- `templates/implementation-plan.md` — план реализации (средний и высокий риск).
- `templates/lightweight-implementation-note.md` — короткая записка по реализации (низкий риск).
- `templates/review-checklist.md` — чек-лист проверки перед MR.
- `templates/release-readiness.md` — готовность к релизу.
- `templates/merge-request-template.md` — шаблон MR.
- `templates/adr-template.md` — архитектурное решение.

## Установленные скиллы (`.claude/skills/`)

Скопированы из стандарта (`http://gitlab.karatov.co/ai_dev/standarts/skills`).

Ядро spec-driven (8):

- `speckit-constitution` — принципы и границы проекта (один раз при старте).
- `speckit-specify` — старт фичи: описание → `specs/NNN-*/spec.md`.
- `speckit-clarify` — до 5 уточняющих вопросов в spec.
- `speckit-plan` — `research.md` с выбором стека, контракты, data-model.
- `speckit-tasks` — `tasks.md` с зависимостями.
- `speckit-checklist` — проверка качества требований (риск ≥ средний).
- `speckit-analyze` — согласованность spec/plan/tasks перед MR.
- `speckit-implement` — исполнение задач из `tasks.md`.

Git-обвязка spec-kit (5):

- `speckit-git-initialize` — старт git.
- `speckit-git-feature` — создать feature-ветку.
- `speckit-git-commit` — авто-коммит после spec-kit команд.
- `speckit-git-validate` — проверка имени ветки перед MR.
- `speckit-git-remote` — определить URL `origin`.

Мост к GitLab (1):

- `gitlab-issue` — после `/speckit-tasks` создать GitLab issue по каждой задаче.

Проектные кодовые гейты (2):

- `speckit-verify` — сверка расчёта перед MR (запускает субагента `formula-verifier`).
- `speckit-review` — ревью diff перед MR (запускает субагента `code-reviewer`).

Стековые скиллы (React и т.п.) **не подключены**. Подключаются после `/speckit-plan`, когда стек зафиксирован в `research.md`.

## SDD-артефакты

- `specs/NNN-<short>/` — каждая фича лежит в своей папке: `spec.md`, `research.md`, `data-model.md`, `tasks.md`.
- Все артефакты создаются скиллами `/speckit-*`. Вручную их не пишем.
- Перед merge — `/speckit-analyze` обязателен.

## Оркестрация агентов

Главная сессия (оркестратор) ведёт SDD-конвейер навыками `/speckit-*` и делегирует субагентам то, чего в навыках нет. Субагенты — read-only, код правит только реализация.

- `explorer` — перед `/speckit-plan`: карта `src/` (где живут формулы и логика), read-only.
- `formula-verifier` — после `/speckit-implement`, до MR: независимая проверка расчёта и трассировка `REQ → код → проверка`. Код не редактирует.
- `code-reviewer` — перед MR: ревью diff. Код не редактирует.

Фазы требований/дизайна/кода ведём навыками (`specify`/`clarify`/`plan`/`implement`) — они владеют артефактами. Личные роли-дублёры `analyst`/`architect`/`implementer` в SDD-потоке не вызываем (они сужены под задачи вне speckit).

Гейты: код в `src/` — только после плана и `task-spec` (энфорсится хуком `.claude/hooks/guard-src.mjs`; запись вероятных секретов блокирует `.claude/hooks/secret-scan.mjs`); MR — только после `/speckit-analyze`, `/speckit-verify` (formula-verifier) и `/speckit-review` (code-reviewer) с приложенными артефактами.

## Планирование и роадмап

- Крупная задача декомпозируется на фичи в **планирующем чате**; результат — `docs/roadmap.md` (эпик → фичи с риском, статусом, порядком). Планирующий чат создаёт/обновляет этот файл после согласования плана.
- Каждая фича — отдельный чат по SDD-маршруту (одно окно = одна фича). В начале чата: если `docs/roadmap.md` существует, прочитать его для контекста эпика и статусов.
- По завершении фичи обновить её строку-статус в `docs/roadmap.md`.

## MCP-серверы

Конфигурация утверждена корпоративным архитектором ПО. Файл `.claude/mcp.json` уже создан:

- GitLab MCP: `http://10.0.3.71:8990/mcp`
- Service Catalog MCP: `http://10.0.3.71:8991/mcp`

Самостоятельно менять `.claude/mcp.json` нельзя.

## Команды проверки

Локально (после того как `package.json` и сборщик добавлены через `/speckit-plan`):

```bash
docker compose -f docker-compose.dev.yml up -d
docker compose -f docker-compose.dev.yml exec app npm run lint
docker compose -f docker-compose.dev.yml exec app npm test -- --run
docker compose -f docker-compose.dev.yml exec app npm run build
```

Те же шаги — в CI (`.gitlab-ci.yml`, стадии `check`, `test`, `build`).

Строгая проверка типов — `npm run typecheck:strict` (реальный `tsc --noEmit`; зелёный = DoD). Конвенции команд, golden-master и условия включения авто-хука `posttool-check` — в [docs/testing-baseline.md](docs/testing-baseline.md). Хук `.claude/hooks/posttool-check.mjs` скопирован, но подключается позже (после зелёного `typecheck:strict` и появления golden-master).

## Ветвление и коммиты (два контура)

Работаем в **двух контурах**:

- **Форк (`origin`) — личный рабочий контур.** Работа идёт прямо в `main` форка: частые и промежуточные коммиты, вся история. `git push` уходит в форк. Ветку на фичу не заводим — фичу задаёт `/speckit-specify` (создаёт `specs/NNN-*/` + `.specify/feature.json`; это же снимает блок хука на `src/`).
- **Upstream (`ai_dev/transaction-calculator`) — боевой контур.** Значимые изменения уезжают в upstream **при обновлении версии проекта** (релиз), после тестирования — через MR из форка (`origin/main` → `upstream/main`). Прямые коммиты в upstream запрещены.
- Гейты перед выгрузкой в upstream: `/speckit-analyze`, `/speckit-verify` (formula-verifier), `/speckit-review` (code-reviewer) + прогон проверок; артефакты приложить к MR.
- CI-guard (`.gitlab-ci.yml`) не даёт форку собирать общий образ и деплоить — сборка/деплой только из upstream.
- Синхронизация с боевым: периодически `git fetch upstream && git merge upstream/main`.
- Ручной коммит — через `git add <конкретные файлы>` (не `git add -A`).

## Безопасность

- Не хранить секреты, токены, пароли, фиктивные ключи в репозитории. Реальные секреты — только в GitLab CI/CD variables.
- Не запускать прод-выкладку самостоятельно: только защищённый ручной job в GitLab CI после approve владельца релиза.
- Не менять конфигурацию MCP.
- Не редактировать существующий код в `src/` без явного `task-spec` — это рабочий калькулятор менеджеров опта, и любые правки в формулах требуют трассировки `REQ → код → проверка`.

## Эскалация

Останавливаемся и зовём человека (см. `ai/escalation-rules.md`), если:

- расчётная формула противоречит существующему коду или прайсу;
- нужен доступ к новому внешнему сервису, которого нет в каталоге;
- сценарий требует данных, которые может предоставить только архитектор/владелец продукта;
- появилось требование, не описанное в `task-spec`.
