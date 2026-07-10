# Памятка: работа с агентами и spec-kit в одном окне

Как вести разработку в чате Claude Code на этом проекте.
**Одно окно = одна фича.** Вы говорите с оркестратором (главной сессией) обычным текстом и
слэш-командами; проверяющих агентов запускают сами скилы-гейты — по имени их звать не нужно.

## Принципы

- Одно окно на фичу; отдельные чаты агентам не открываем.
- Пайплайн ведёте слэш-командами `/speckit-*`; оркестратор сам делегирует субагентам.
- Гейты автоматические: хук блокирует правки `src/` без активной фичи; `/speckit-verify` и
  `/speckit-review` сами запускают проверяющих.
- Правки расчётных формул — только полным путём (task-spec → implement → verify). Принцип I конституции.

## Поток одной фичи

| Когда | Команда | Что делает | Кого запускает |
|---|---|---|---|
| старт | (опц.) `git fetch upstream && git merge upstream/main` | подтянуть боевой в форк | — |
| описание | `/speckit-specify «…»` | `spec.md` + `feature.json` → снимает блок хука на `src/` | — |
| неясности | `/speckit-clarify` | ≤5 вопросов в spec | — |
| понять код | назвать явно: «пусть **explorer** покажет, где …» | карта `путь:строка` | `explorer` |
| план/стек | `/speckit-plan` | research / data-model / contracts | может звать explorer |
| задачи | `/speckit-tasks` | `tasks.md` | — |
| качество треб. (риск ≥ сред.) | `/speckit-checklist` | чек-лист | — |
| задачи в GitLab | `/gitlab-issue` | issues | — |
| согласованность | `/speckit-analyze` | spec ↔ plan ↔ tasks | — |
| реализация | `/speckit-implement` | пишет код | — |
| гейт расчёта | `/speckit-verify` | трасса REQ→код→проверка | `formula-verifier` |
| гейт diff | `/speckit-review` | ревью diff, блок на must-fix | `code-reviewer` |
| релиз (обновление версии) | приложить артефакты → MR `origin/main → upstream/main` | выгрузка в боевой | — |

## Оркестратор или отдельные агенты?

- **По умолчанию — оркестратор + слэш-команды.** Он маршрутизирует сам.
- **Явно назвать стоит только `explorer`** («отправь explorer найти, где считается X») — он не завёрнут в скил.
- **`formula-verifier` / `code-reviewer` по имени не зовём** — их запускают `/speckit-verify` и `/speckit-review`.
- **`analyst` / `architect` / `implementer` не вызываем** — сужены под «вне SDD»; их фазы ведут навыки.

## Хук на `src/`

Правка `src/` без активной фичи блокируется сообщением «нужна фича/task-spec». Разблокировать:
- `/speckit-specify` — правильный путь для любой заметной работы; **или**
- для быстрой мелочи — создать маркер `.specify/task-spec.active` (хук его принимает).

Скрипт хука fail-open: при сбое он пропускает правку, а не блокирует всё.

## Пример: правка формулы маржи опта

1. (опц.) `git fetch upstream && git merge upstream/main` — синхронизировать форк с боевым
2. `/speckit-specify «изменить X в расчёте маржи опта»` → spec + `feature.json` (хук разблокировал `src/`)
3. «пусть **explorer** покажет `dealCalculations` / `totalMetrics`» → сверить с базлайном `specs/002`
4. `/speckit-plan` → `/speckit-tasks` → `/speckit-analyze`
5. `/speckit-implement` → правит код
6. `/speckit-verify` → `formula-verifier`: REQ→код→проверка, ручной пересчёт (автотестов нет), «экран == документ»
7. `/speckit-review` → `code-reviewer` по diff
8. Оба PASS → коммит в `main` форка + `git push`. При обновлении версии — MR `origin/main → upstream/main`

## Модель веток

Два контура:
- **Форк (`origin`)** — личный рабочий контур: работаем в `main` форка, частые/промежуточные коммиты, `git push` → форк.
- **Upstream (`ai_dev/…`)** — боевой: значимое уезжает **при обновлении версии проекта** через MR `origin/main → upstream/main`, после гейтов. Прямых коммитов в upstream нет.
- Синхронизация: `git fetch upstream && git merge upstream/main`. CI-guard не даёт форку деплоить.

## Что где лежит

- Агенты: `.claude/agents/` (`explorer`, `formula-verifier`, `code-reviewer`); скилы: `.claude/skills/`.
- Гейт-хук: `.claude/hooks/guard-src.mjs`, подключён в `.claude/settings.json`.
- Конституция: `.specify/memory/constitution.md`. Базлайны действующих формул: `specs/002–005`.
- Активация агентов/хука — в **новой сессии** (скилы доступны сразу).
