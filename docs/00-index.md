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

## Скиллы Claude Code

- [../.claude/skills/README.md](../.claude/skills/README.md) — состав обязательного набора (14 скиллов).
- Стековые скиллы (React, DB и т.п.) подключаются после `/speckit-plan` по результатам выбора стека.

## Внешние документы (репозиторий стандарта)

Полные процессные документы живут в [http://gitlab.karatov.co/ai_dev/standarts](http://gitlab.karatov.co/ai_dev/standarts):

- `docs/01-start-here.md` — сценарии и матрица артефактов.
- `docs/process/repository-standard.md` — стандарт структуры.
- `docs/process/environments.md` — dev / test / prod.
- `docs/process/quality-gates.md` — обязательные проверки.
- `docs/testing-baseline.md` — команды тестов / `typecheck:strict`, golden-master, когда включать `posttool-check`.
- `docs/process/risk-classification.md` — оценка риска.
- `docs/process/service-deployment-standard.md` — Docker Compose + Traefik.
- `docs/process/service-discovery.md` — поиск и переиспользование сервисов.
- `docs/process/observability.md` — метрики, логи, SLO.
- `docs/process/security-baseline.md` — базовая безопасность.
- `docs/process/gitlab-repositories-and-deploy.md` — два контура (форк + upstream) и выкладка.
- `skills/README.md` — обязательные скиллы и правила обновления.
