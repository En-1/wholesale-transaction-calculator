# Implementation Plan: Дед-код гейт + чистка неиспользуемого (closeout-013)

**Branch**: `013-dead-code-gate` (форк `origin/main`, без отдельной git-ветки — см. CLAUDE.md)
| **Date**: 2026-07-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/013-dead-code-gate/spec.md`

## Summary

Включить постоянный контроль неиспользуемого TS-кода (`tsconfig.json`: `noUnusedLocals`/
`noUnusedParameters: true`; `eslint.config.js`: `@typescript-eslint/no-unused-vars: error` с
`^_`-исключением) и закрыть ровно 20 находок + мёртвый экспорт `TableSkeleton`, замеренные на текущем
HEAD (см. [research.md](research.md)). Правки — только удаление импортов/локалей или `_`-префикс
позиционных параметров общих сигнатур; расчётная логика не трогается, `git diff` по golden-снапшотам
обязан остаться пустым.

## Technical Context

**Language/Version**: TypeScript 5.x (strict), React 18.3, ES2022 — без изменений.

**Primary Dependencies**: без новых зависимостей. `typescript-eslint` (flat config) уже подключён
(Фаза 0, фича 006); задача только меняет значения существующих правил/опций.

**Storage**: N/A.

**Testing**: `vitest` (232 теста: `tests/unit` + `tests/golden`), `tsc --noEmit` (`typecheck:strict`),
`eslint . --max-warnings=0` (`lint`) — все три уже существуют как npm-скрипты, не создаются заново.

**Target Platform**: браузер (Vite SPA) — без изменений; задача не касается runtime, только
build-time/lint-time гейты.

**Project Type**: Single-page web app, плоская структура `src/` (см. конституцию §III) — без
изменений структуры.

**Performance Goals**: N/A (код-гигиена, не UX/perf-фича).

**Constraints**: Behavior-preserving `[=]` — `git diff tests/golden/__snapshots__/` MUST быть пустым;
позиционные параметры общих сигнатур не удаляются (только `_`-префикс), чтобы не сломать вызовы по
позиции.

**Scale/Scope**: 5 файлов `src/` (`WholesaleTab.tsx`, `ContractTab.tsx`, `AgencyTab.tsx`,
`documents.tsx`, `shared.tsx`) + `tsconfig.json` + `eslint.config.js`; ~20 точечных правок, без новых
файлов/модулей.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Принцип I (точность расчёта)** — PASS. Ни одна из 20 находок не относится к расчётной логике
  (`useMemo` с формулами, `calc.ts`); `paymentScheduleTopContent` — чистый UI-виджет без формул;
  `dominantTerm`/`clientInn` — неиспользуемые поля документов, уже задокументированные как известные
  расхождения. Гейт: golden-снапшоты неизменны.
- **Принцип II (фиксированный стек)** — PASS. Не вводится новая библиотека; `knip`/`ts-prune` (если
  использован) — только разовый `npx`-запуск без записи в `package.json`, не становится зависимостью
  проекта.
- **Принцип III (плоская архитектура)** — PASS. Новые файлы не создаются; правки — точечные удаления
  в существующих flat-файлах.
- **Принцип IV (spec-driven поток)** — PASS. Это и есть спек-драйвен проведение задачи: `spec.md` →
  `plan.md` → `tasks.md` → `/speckit-implement` → `/speckit-analyze` → `/speckit-verify` →
  `/speckit-review`.
- **Принцип V (безопасность/воспроизводимость)** — PASS. Секреты не затрагиваются; хук
  `secret-scan.mjs` продолжает действовать; среда (npm-скрипты) не меняется.

Нарушений нет → Complexity Tracking не заполняется.

## Project Structure

### Documentation (this feature)

```text
specs/013-dead-code-gate/
├── plan.md              # этот файл
├── research.md          # Phase 0 — замер 20 находок + решение по каждой + TableSkeleton
├── quickstart.md         # Phase 1 — как проверить гейт и чистку локально
└── tasks.md             # Phase 2 (/speckit-tasks) — НЕ создаётся этой командой
```

`data-model.md` и `contracts/` не создаются: задача не вводит новые сущности данных и не меняет
внешние интерфейсы (API/контракты документов) — только внутренние импорты/локали/dev-тулинг.

### Source Code (repository root)

```text
src/
├── WholesaleTab.tsx      # удалить: import type ExportRow/ScoringRow, import parseUserInputPercent
├── ContractTab.tsx       # то же + удалить const paymentScheduleTopContent (useMemo)
├── AgencyTab.tsx         # то же + удалить весь import Disclosure* (:12) + const paymentScheduleTopContent
├── documents.tsx         # убрать dominantTerm из 3 деструктуризаций; _clientInn в 2 позиционных параметрах
└── shared.tsx            # удалить import FloatingFocusManager; убрать parsePercent/isNotZeroGroup
                          #   из локального импорта (:64) — реэкспорт на :2324 не меняется;
                          #   удалить export function TableSkeleton (:618)

tsconfig.json             # noUnusedLocals/noUnusedParameters: false → true
eslint.config.js          # 'no-unused-vars': 'off' → '@typescript-eslint/no-unused-vars': 'error'
                          #   (+ argsIgnorePattern/varsIgnorePattern: '^_')

tests/                    # без изменений кода тестов; golden-снапшоты — контрольная точка (diff=∅)
```

**Structure Decision**: Single-project (плоская `src/`, конституция §III) — уже зафиксирована
предыдущими фазами, эта задача её не меняет. Все правки — внутри существующих файлов.

## Complexity Tracking

_Нарушений Constitution Check нет — таблица не заполняется._
