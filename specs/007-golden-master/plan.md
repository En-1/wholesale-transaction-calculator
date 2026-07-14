# Implementation Plan: Фаза 1 — заморозка поведения расчёта (golden-master)

**Branch**: `007-golden-master` (форк: `origin/main`) | **Date**: 2026-07-13 | **Spec**: [spec.md](spec.md)

**Input**: [spec.md](spec.md); авторитетный источник требований — [docs/phase-1-task-spec.md](../../docs/phase-1-task-spec.md).

## Summary

Заморозить текущее поведение финансового расчёта характеристическими (golden-master) тестами на
пиновой фикстуре `ApiDataSnapshot`, чтобы Фазы 2–4 рефакторинга ловили регрессию бит-в-бит.
Покрытие по приоритету риска: юнит-тесты чистых хелперов → полный `dealCalculations` на вкладку
(Опт/Подряд/Агент) со скорингом → обратная маржа `applyMassAction` → payload документа («документ ==
экран», известные расхождения фиксируются как факт) → края (нулевая/отрицательная маржа). Только
тестовый контур: `src/` не меняется. Риск низкий.

## Technical Context

**Language/Version**: TypeScript ~5.5.4, target ES2022 (без изменений)

**Primary Dependencies**: React 18.3, Vite 5.4, Zustand 4.5 (стек не меняется); тестовый контур —
`vitest` (уже devDep из Фазы 0) + новые devDeps `@testing-library/react`, `@testing-library/jest-dom`,
`jsdom`

**Storage**: N/A (входные данные — закоммиченная фикстура `tests/fixtures/api-snapshot-2026-07-13.json`,
без сети)

**Testing**: vitest c `environment: 'jsdom'`; `@testing-library/react` для монтирования вкладок;
снапшот-тестирование (`toMatchSnapshot`) для golden-эталонов

**Target Platform**: SPA в браузере (не меняется); тесты — Node.js через vitest

**Project Type**: single (плоский `src/`); тесты — новая директория `tests/` вне `src/`

**Constraints**: behavior-preserving (только тесты, `src/**` не меняется); детерминизм — тестовый
путь не зависит от `Date.now()`/`new Date()`; виртуализированная таблица (`react-virtual`) не
скрапится в jsdom

**Scale/Scope**: ~11 чистых хелперов под юнит-тесты; 4 сценария golden (S1–S4) × 3 вкладки; 1 сценарий
обратной маржи × 2 вкладки с известным багом × 2 граничных `target`; 1 контракт payload документа;
2+ краевых сценария; фикстура 565 КБ уже получена

## Constitution Check

*GATE: пройден.*

- **I. Точность расчёта** — соответствует напрямую: это и есть механизм принципа I («числа на экране
  и в документах совпадают бит-в-бит») — golden-тесты фиксируют текущее соответствие/несоответствие
  как измеримый факт. Формулы в `useMemo`/редьюсерах не трогаются (`src/` неизменен).
- **II. Фиксированный стек** — не расширяется рантайм-стек: `@testing-library/react`,
  `@testing-library/jest-dom`, `jsdom` — исключительно devDependencies тестового контура, в бандл
  не попадают (аналогично добавлению `vitest` в Фазе 0 — прецедент `specs/006-quality-gates/plan.md`
  не требовал ADR для dev-инструментов). Никаких новых UI/чарт/рантайм-библиотек.
- **III. Плоская архитектура** — `src/` не трогается; новая директория `tests/` — отдельно от `src/`,
  что явно предусмотрено `testing-baseline.md` («Тесты живут в `tests/`, отдельно от `src/`»).
- **IV. Spec-driven поток** — фича идёт по полному маршруту `/speckit-specify → /speckit-plan →
  /speckit-tasks → /speckit-implement → /speckit-analyze`; `/speckit-verify` (formula-verifier)
  опционален по task-spec (формулы не меняются, golden сам — проверка), `/speckit-review` обязателен.
- **V. Безопасность** — фикстура проверена на отсутствие секретов (`phase-1-task-spec.md`); новых
  внешних интеграций нет.
- Гейт `guard-src` — не актуален для этой фичи (правки не идут в `src/`); фича формально открыта через
  `.specify/feature.json`, но хук не должен сработать, т.к. `src/**` не редактируется.

Нарушений нет → Complexity Tracking пуст.

**Re-check после Phase 1 (research/data-model/quickstart)**: решения `research.md` (ResizeObserver-стаб,
сброс zustand-сторов между тестами, мок `documents.tsx` целиком) не добавляют новых рантайм-зависимостей
и не трогают `src/**` — вывод не меняется, гейт пройден повторно.

## Project Structure

### Documentation (this feature)

```text
specs/007-golden-master/
├── plan.md              # этот файл
├── spec.md
├── research.md          # Phase 0 — контракты «засеять useApiStore» / «замокать documents.tsx»
├── data-model.md        # Phase 1 — сущности: ApiDataSnapshot, Golden-эталон, Сценарий, Известное расхождение
├── quickstart.md        # Phase 1 — как запустить/обновить golden локально
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks (следующий шаг)
```

### Source Code (repository root)

```text
tests/
├── setup.ts                          # @testing-library/jest-dom матчеры, глобальная настройка jsdom
├── fixtures/
│   └── api-snapshot-2026-07-13.json  # уже получена (пиновый ApiDataSnapshot)
├── helpers/
│   ├── seedApiStore.ts                # хелпер: fixture.state → useApiStore.setApiData (без сети)
│   ├── resetStores.ts                 # снимок исходного getState() 4 сторов + resetStores()
│   └── scenarios.ts                   # buildWholesaleScenario/buildContractScenario/buildAgencyScenario
│                                       # (реальные rowId из фикстуры + buildRowKey, по мотивам S1–S4)
├── unit/
│   └── shared.helpers.test.ts        # parseNum/parsePercent/.../buildApiSnapshotFromRawMatrices
├── golden/
│   ├── wholesale.dealCalculations.test.tsx   # S1/S2 — сценарии ДКП со скорингом/акцией
│   ├── contract.dealCalculations.test.tsx    # S3 — Подряд, «Маржа с Ме»
│   ├── agency.dealCalculations.test.tsx      # S4 — Агентский, скоринг + обратная маржа с agency-nds-no-fallback
│   ├── reverse-margin.test.tsx               # applyMassAction margin/price @ target=0/0.99, все вкладки
│   ├── document-payload.test.tsx             # снапшот payload → documents.tsx (замокан), известные расхождения
│   └── edge-cases.test.tsx                   # нулевая/отрицательная маржа
└── __snapshots__/                    # авто-генерируемые .snap (коммитятся в git)

# Конфиги тулинга (корень) — правки:
vite.config.ts        # секция test: environment 'jsdom', setupFiles, globals
package.json          # +devDependencies: @testing-library/react, @testing-library/jest-dom, jsdom;
                       # +script test:golden (подмножество tests/golden)
.claude/settings.json  # +PostToolUse: авто-typecheck:strict (блок из testing-baseline.md:50-59)
docs/testing-baseline.md  # обновить: golden-master заведён, статус хука, команда test:golden
```

**Structure Decision**: single-project, плоский `src/` не меняется (соответствует конституции III).
Тесты — новая директория `tests/` на уровне репозитория, вне `src/`, как предписано
`testing-baseline.md`. Внутри `tests/` — деление `unit/`/`golden/`/`fixtures/`/`helpers/` по типу теста
(юнит-хелперы без React vs характеризационные с монтированием компонентов), что отражает разницу в
скорости/хрупкости этих двух категорий тестов, а не произвольное дробление.

## Complexity Tracking

Нарушений конституции нет — таблица не заполняется.
