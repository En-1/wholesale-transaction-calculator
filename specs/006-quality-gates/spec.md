# Feature Specification: Фаза 0 — реальные гейты качества и гигиена

**Feature Branch**: `006-quality-gates` (форк: работа в `origin/main`, отдельная ветка не заводится)

**Created**: 2026-07-13

**Status**: Draft

**Input**: User description: "Фаза 0 — реальные гейты (typecheck:strict, ESLint, vitest, CI) + гигиена, без изменения расчёта"

**Источник требований**: [docs/phase-0-task-spec.md](../../docs/phase-0-task-spec.md) (REQ-0.1…0.7),
[docs/refactoring-roadmap.md](../../docs/refactoring-roadmap.md) (Фаза 0).

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Разработчик получает автоматическую защиту от регрессий (Priority: P1)

Разработчик (или CI) запускает проверки типов, линта и тестов и получает реальный вердикт вместо
echo-заглушек. Ошибки типов и нарушения правил ловятся до слияния.

**Why this priority**: Это цель всей Фазы 0 — без реальных гейтов последующий рефактор расчёта идёт
вслепую. Все прочие фазы роадмапа зависят от этого.

**Independent Test**: Запустить `npm run typecheck:strict`, `npm run lint`, `npm test` локально и в CI;
убедиться, что они выполняют реальные команды и возвращают корректный exit-код.

**Acceptance Scenarios**:

1. **Given** чистый рабочий каталог, **When** запускается `npm run typecheck:strict`, **Then** exit 0, 0 ошибок.
2. **Given** намеренно внесённая ошибка в зависимости хука (`exhaustive-deps`), **When** запускается `npm run lint`, **Then** линт падает (правило активно).
3. **Given** пуш в форк, **When** отрабатывает CI, **Then** стадии `check`/`test` выполняют реальные `lint`/`tsc`/`vitest`, а не echo.

---

### User Story 2 — Конфигурируемый endpoint и единый источник секрета (Priority: P2)

Endpoint внешнего API берётся из переменной окружения, а пароль тех-раздела имеет единственный источник.

**Why this priority**: Устраняет хардкод URL в бандле и дублирование пароля; готовит почву для сред.

**Independent Test**: Изменить `VITE_SCRIPT_URL` в окружении — источник данных меняется без правки кода;
grep по коду показывает единственный литерал пароля.

**Acceptance Scenarios**:

1. **Given** заданный `VITE_SCRIPT_URL`, **When** приложение делает запрос, **Then** используется значение из env (fallback — текущий литерал для локалки).
2. **Given** код `App.tsx` и `shared.tsx`, **When** ищем пароль тех-раздела, **Then** он определён в одном месте и импортируется.

---

### User Story 3 — Инвариант поведения сохранён (Priority: P1)

После всех правок финансовые числа калькулятора не меняются.

**Why this priority**: Фаза 0 объявлена behavior-preserving; любое изменение чисел — выход за рамки.

**Independent Test**: Ручная сверка по одной сделке на каждой вкладке (Опт/Подряд/Агентский) с
[docs/test-scenarios.md](../../docs/test-scenarios.md) — числа совпадают.

**Acceptance Scenarios**:

1. **Given** контрольная сделка из test-scenarios, **When** прогоняется в приложении после правок, **Then** борд и таблица дают те же числа, что до правок.

### Edge Cases

- `strict:true` вскрывает ошибки сверх измеренных 6 → включать `noImplicitAny`/`strictNullChecks`/`strict` поэтапно, довести до зелёного, зафиксировать в task-spec.
- Бамп `@types/react` даёт побочные ошибки → предпочесть локальный каст в `shared.tsx:1111`.
- CI-гейт краснит форк на этапе внедрения → вводить через `allow_failure:true`, снимать после зелёного; `.fork_guard` на `check`/`test` НЕ распространять.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (REQ-0.1)**: `npm run typecheck:strict` MUST возвращать exit 0 после починки 6 поведение-эквивалентных ошибок типов.
- **FR-002 (REQ-0.2)**: `tsconfig.json` MUST иметь `strict:true`; echo-заглушка скрипта `typecheck` удалена; включение поэтапное (`noImplicitAny`→`strictNullChecks`→`strict`).
- **FR-003 (REQ-0.3)**: ESLint (flat config, eslint@9) MUST быть настроен с активным `react-hooks/exhaustive-deps=error` и `no-restricted-*` на DOM-мутации и нативные диалоги; `npm run lint` = `eslint . --max-warnings=0` проходит.
- **FR-004 (REQ-0.4)**: `vitest` MUST быть в devDependencies; `npm test` = `vitest run` запускается (рабочий раннер, допустимо 0 тестов).
- **FR-005 (REQ-0.5)**: CI-стадии `check`/`test` MUST выполнять реальные `lint`/`typecheck:strict`/`vitest`; вводить через `allow_failure:true`, снимать после зелёного; ранняя обратная связь на форке.
- **FR-006 (REQ-0.6)**: Endpoint MUST браться из `import.meta.env.VITE_SCRIPT_URL` (fallback на текущий литерал); пароль тех-раздела — единый источник (`TECH_PASSWORD` из `shared.tsx`).
- **FR-007 (REQ-0.7)**: Финансовое поведение MUST быть сохранено — ручная сверка чисел на контрольной сделке каждой вкладки.
- **FR-008**: Quick wins — удалить мёртвый `isLoading`; решить судьбу неиспользуемого листа `Metal`; `.env.example` дополнить `VITE_SCRIPT_URL`.

### Key Entities

- **Гейт качества**: набор команд (`typecheck:strict`/`lint`/`test`), выполняемых локально и в CI.
- **ApiDataSnapshot**: снимок внешнего API (прайс/скоринг/акции); для Фазы 0 не пинуется (это Фаза 1), но лист `Metal` — часть источника данных.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `typecheck:strict`, `lint`, `test` зелёные локально и в CI (0 ошибок типов, 0 warnings линта).
- **SC-002**: Намеренная ошибка `exhaustive-deps` детектируется линтом (гейт реально работает).
- **SC-003**: Смена `VITE_SCRIPT_URL` меняет источник данных без правки исходников.
- **SC-004**: Числа на 3 контрольных сделках (по вкладке) совпадают до и после правок — 0 расхождений.

## Assumptions

- Стек зафиксирован (React+TS+Vite+Tailwind+Zustand); ESLint/vitest подключаются к нему без смены сборщика.
- Долг типов ограничен 6 измеренными ошибками (замер подтверждён `tsc --noEmit --strict`).
- Golden-master ещё нет (Фаза 1) → страховка поведения ручная.
- Работа ведётся в форке `origin/main`; в upstream не пушится (двухконтурная модель).

## Что точно не входит (Out of Scope)

- Вынос чистого расчётного слоя `calc.ts` (Фаза 2).
- Golden-master и тесты формул (Фаза 1).
- Любые правки, меняющие числа/вывод документов (Фазы 3–4).
- Реальная защита тех-раздела на бэкенде (эскалация — вне фронта).
