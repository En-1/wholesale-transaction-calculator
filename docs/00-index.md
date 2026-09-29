# Каталог документов проекта

Главная точка входа — [README.md](../README.md). Правила работы для ИИ-агента — [CLAUDE.md](../CLAUDE.md).

## Профили проекта

- [project-profile.md](project-profile.md) — назначение, стек, зоны ответственности.
- [deployment-profile.md](deployment-profile.md) — среды, прод-БД, релиз и наблюдаемость.
- [service-catalog-entry.yml](service-catalog-entry.yml) — карточка сервиса для Service Catalog MCP.

## Правила для ИИ

- [../ai/constraints.md](../ai/constraints.md) — ограничения.
- [../ai/allowed-tools.md](../ai/allowed-tools.md) — разрешённые инструменты.
- [../ai/self-checks.md](../ai/self-checks.md) — самопроверка.
- [../ai/output-format.md](../ai/output-format.md) — формат ответа.
- [../ai/anti-patterns.md](../ai/anti-patterns.md) — анти-паттерны.
- [../ai/escalation-rules.md](../ai/escalation-rules.md) — когда звать человека.
- [../ai/gitlab-work-items.md](../ai/gitlab-work-items.md) — работа с GitLab issues.

## Шаблоны

- [../templates/task-spec.md](../templates/task-spec.md) — описание задачи.
- [../templates/implementation-plan.md](../templates/implementation-plan.md) — план реализации.
- [../templates/lightweight-implementation-note.md](../templates/lightweight-implementation-note.md) — короткая записка по реализации.
- [../templates/review-checklist.md](../templates/review-checklist.md) — чек-лист проверки.
- [../templates/release-readiness.md](../templates/release-readiness.md) — готовность к релизу.
- [../templates/merge-request-template.md](../templates/merge-request-template.md) — шаблон MR.
- [../templates/adr-template.md](../templates/adr-template.md) — шаблон ADR.
- [../templates/gitlab-issue-template.md](../templates/gitlab-issue-template.md) — шаблон GitLab issue.
- [../templates/gitlab-milestone-template.md](../templates/gitlab-milestone-template.md) — шаблон milestone.
- [../templates/gate-verdict-template.md](../templates/gate-verdict-template.md) — вердикт гейта (`docs/gates/<NNN>-<gate>.md`).
- [../templates/handoff-template.md](../templates/handoff-template.md) — заморозка и передача между окнами (`docs/handoff/<NNN>-freeze.md`).
- [../templates/phase-opening-prompt.md](../templates/phase-opening-prompt.md) — стартовый промпт фазы — вход следующего окна при плановом разрезе (`docs/handoff/<NNN>-opening.md`); пишется тем же коммитом, что и заморозка.
- [process/model-and-effort.md](process/model-and-effort.md) — почему модели такие, кто и когда переключает, цена переключения, что наследуют субагенты.
- [process/discrepancy-triage.md](process/discrepancy-triage.md) — разбор расхождения с владельцем, исправление в том же окне, реестр допущений расчёта ([шаблон реестра](../templates/calc-assumptions-template.md), [стартовый промпт](../templates/discrepancy-triage-prompt.md)).

## Скиллы Claude Code

- [../.claude/skills/README.md](../.claude/skills/README.md) — состав обязательного набора (14 скиллов).
- Стековые скиллы (React, DB и т.п.) подключаются после `/speckit-plan` по результатам выбора стека.

## Тесты и проверки

- [testing-baseline.md](testing-baseline.md) — команды (`typecheck:strict`), golden-master, «одна команда — одно число», когда включать `posttool-check`.

## Процесс работы в чате

- [agent-workflow.md](agent-workflow.md) — поток одной фичи, окна и пороги контекста, ротация планирующего чата, точки фиксации и handoff, закрытый мандат, гигиена контекста.
- [planning-handoff.md](planning-handoff.md) — записка передачи планирующего контура; ведётся непрерывно, читается при ротации.
- [../templates/planning-chat-prompt.md](../templates/planning-chat-prompt.md) — стартовый промпт планирующего чата.
- [../templates/planning-handoff-template.md](../templates/planning-handoff-template.md) — канон структуры записки.
- [backlog.md](backlog.md) — отложенные находки: с измеренным эффектом / косметика. Планирующий чат читает при декомпозиции.
- `gates/` — вердикты гейтов (`<NNN>-verify.md`, `<NNN>-review.md`); появляются по ходу работы.
- `handoff/` — артефакты заморозки и передачи между окнами; появляются по ходу работы.

## Архитектурный анализ и рефакторинг

- [architecture-review.md](architecture-review.md) — архитектурный анализ (8 измерений, 71 находка, корневая причина).
- [refactoring-roadmap.md](refactoring-roadmap.md) — дорожная карта рефакторинга (Фазы 0–6, зависимости, риск).
- [phase-0-task-spec.md](phase-0-task-spec.md) — task-spec на Фазу 0 (гейты качества, behavior-preserving). ✅ закрыта.
- [phase-1-task-spec.md](phase-1-task-spec.md) — task-spec на Фазу 1 (golden-master, заморозка поведения). ✅ закрыта.
- [phase-2-task-spec.md](phase-2-task-spec.md) — task-spec на Фазу 2 (вынос чистого `src/calc.ts`, behavior-preserving). ✅ закрыта.
- [phase-3-task-spec.md](phase-3-task-spec.md) — task-spec на Фазу 3 (починка багов расчёта, behavior-changing). ✅ закрыта.
- [phase-4-task-spec.md](phase-4-task-spec.md) — task-spec на Фазу 4 («документ == экран» + шапка прайса + типизация границы). ✅ закрыта.
- [phase-5-task-spec.md](phase-5-task-spec.md) — task-spec на Фазу 5 (состояние/поток данных: фабрика стора, persist-migrate, SWR, tech-auth). ✅ закрыта.
- [phase-6-task-spec.md](phase-6-task-spec.md) — task-spec на Фазу 6 (фронтенд: перф, де-дуп UI, чистка; ФИНАЛЬНАЯ). ✅ закрыта.
- [closeout-dead-code-task-spec.md](closeout-dead-code-task-spec.md) — closeout 013 (дед-код гейт + чистка неиспользуемого; пре-релиз). ✅ закрыта.
- [closeout-014-prerelease-task-spec.md](closeout-014-prerelease-task-spec.md) — closeout 014 (flaky-тест + Клиент/ИНН из PDF-прайса + гейты 013). ◀ текущая.
- [release-readiness.md](release-readiness.md) — готовность к релизу в upstream (фичи 006–014, блокеры, план выкладки/отката). ◀ пре-релиз.
- [proposal-api-migration.md](proposal-api-migration.md) — предложение: уход с Google Apps Script на проектные API (варианты A–D, рекомендация BFF-шов). Продуктовый эпик, вне роадмапа рефакторинга.

## Эпики и архитектурные решения

- [roadmap.md](roadmap.md) — дорожная карта **эпиков** (эпик → фичи; ведёт планирующий чат). Эпик 1 — уход с Google Apps Script на RU-доступный источник (Шаг-0 разведка + фичи F1–F4).
- [adr/0001-api-migration-source-and-architecture.md](adr/0001-api-migration-source-and-architecture.md) — ADR по Эпику 1: архитектурный шов (BFF, вариант D) + выбор RU-источника (Proposed; гейт на эскалации E1–E8).

## Внешние документы (форк стандарта)

Процессные документы живут в форке стандарта [http://gitlab.karatov.co/eslavyaninov/standarts](http://gitlab.karatov.co/eslavyaninov/standarts):

- [repository-standard](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/repository-standard.md) — стандарт структуры.
- [environments](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/environments.md) — dev / test / prod.
- [quality-gates](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/quality-gates.md) — обязательные проверки.
- [risk-classification](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/risk-classification.md) — оценка риска.
- [service-deployment-standard](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/service-deployment-standard.md) — Docker Compose + Traefik.
- [service-discovery](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/service-discovery.md) — поиск и переиспользование сервисов.
- [observability](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/observability.md) — метрики, логи, SLO.
- [security-baseline](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/security-baseline.md) — базовая безопасность.
- [gitlab-repositories-and-deploy](http://gitlab.karatov.co/eslavyaninov/standarts/-/blob/main/docs/process/gitlab-repositories-and-deploy.md) — два контура (форк + upstream) и выкладка.
