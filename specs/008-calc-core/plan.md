# Implementation Plan: Чистое расчётное ядро `src/calc.ts` (Фаза 2)

**Branch**: `008-calc-core` (форк-контур: `origin/main`, отдельная ветка не заводится) | **Date**: 2026-07-14 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-calc-core/spec.md`

## Summary

Вынести финансовые формулы из `useMemo`-тел трёх вкладок и из zustand-редьюсеров `shared.tsx` в
один **чистый плоский модуль `src/calc.ts`** (без импорта React/zustand/DOM). `useMemo`-тела и
редьюсеры становятся тонкими обёртками, делегирующими арифметику в ядро. Поведение — **бит-в-бит
прежнее**, доказывается зелёным golden-master Фазы 1 (снапшоты не тронуты). Извлечение идёт в 6
шагов от безопасного к рискованному, каждый шаг — отдельный коммит с зелёным golden.

Технический подход: (1) перенести типы `CalcResult`/`ContractCalcResult`/`AgencyCalcResult` из
вкладок в `calc.ts`; (2) извлечь примитивы; (3) извлечь shared-скелеты (scoringMap, pickTier,
tranche) с сохранением расходящихся call-site-обёрток; (4) объединить `calculatorRows` через флаги;
(5) три раздельные `computeXxxDeal`, `useMemo` делегирует; (6) обратные формулы, редьюсеры делегируют.
Разошедшиеся копии (Агентский НДС без fallback, `pickTier`-fallback, per-tab evalSum/weighting)
сохраняются дословно — их починка вне объёма (Фаза 3).

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`), React 18.3

**Primary Dependencies**: React 18 (функц. компоненты/хуки), Zustand + persist, `@tanstack/react-table`/`react-virtual`, `exceljs`, `@react-pdf/renderer`. Ядро `calc.ts` — **без** этих зависимостей (чистый TS).

**Storage**: `localStorage` через zustand `persist` (не затрагивается этой фичей).

**Testing**: Vitest (`npm test` = `vitest run`; `npm run test:golden` = `vitest run tests/golden`). Golden-master Фазы 1 (фикстура `tests/fixtures/api-snapshot-2026-07-13.json`) — контракт.

**Target Platform**: браузер (SPA).

**Project Type**: Single project (frontend SPA), плоская файловая структура в `src/`.

**Performance Goals**: без регрессии; `useMemo`-мемоизация сохраняется (ядро — чистые функции, вызываемые из `useMemo` с теми же deps).

**Constraints**: behavior-preserving строго (golden бит-в-бит); `calc.ts` чистый (grep без React/zustand/DOM); `typecheck:strict`/`lint`/`npm test` exit 0.

**Scale/Scope**: ~10 500 строк в `src/`; извлекается расчётное ядро (dealCalculations вкладок ~220–240 строк каждая + редьюсеры + примитивы + скоринг). Ожидаемое снятие дубля — сотни строк.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Точность финансового расчёта (NON-NEGOTIABLE)** — ✅ соблюдается и усиливается. Числа не
  меняются (golden бит-в-бит). Расчёт остаётся вызываемым из `useMemo` (обёртка). «Числа
  экран==документ» этой фичей не трогается (Фаза 4). Трассировка REQ→код→проверка — в
  `/speckit-verify`. **Тонкость:** принцип говорит «переиспользование формул между вкладками —
  только через общие хелперы в `shared.tsx`». Вынос в `calc.ts` вместо `shared.tsx` — осознанное
  отклонение, снятое ADR (см. ниже, Complexity Tracking).
- **II. Фиксированный стек** — ✅ без изменений. Новых зависимостей нет; `calc.ts` — чистый TS.
- **III. Плоская архитектура** — ⚠️→✅ с ADR. Принцип: «плоская структура: App.tsx, shared.tsx,
  *Tab.tsx, documents.tsx; **новые файлы — только по согласованному плану**; общие математические
  хелперы живут в shared.tsx». Добавление `src/calc.ts` — новый плоский файл-сиблинг, согласованный
  **этим планом + ADR**; flat сохраняется (не каталоги). DOM-мутаций/нативных слушателей не вводим.
- **IV. Spec-driven** — ✅ маршрут `/speckit-specify→plan→tasks→analyze→implement`; task-spec есть
  ([docs/phase-2-task-spec.md](../../docs/phase-2-task-spec.md)); `/speckit-analyze` перед MR.
- **V. Безопасность/воспроизводимость** — ✅ секретов не вводим; среда та же; прод не трогаем.

**Итог гейта:** проходит. Единственное отклонение (новый файл `calc.ts` вместо расширения
`shared.tsx`) обосновано в Complexity Tracking + ADR [adr-001-calc-core-flat-module.md](adr-001-calc-core-flat-module.md).

## Project Structure

### Documentation (this feature)

```text
specs/008-calc-core/
├── plan.md                              # This file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output (контракт calc.ts)
├── quickstart.md                        # Phase 1 output (как проверять)
├── adr-001-calc-core-flat-module.md     # ADR: calc.ts как одобренный flat-модуль ядра
├── contracts/
│   └── calc-api.md                      # Публичные сигнатуры ядра calc.ts
├── checklists/requirements.md           # из /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── App.tsx
├── shared.tsx        # + ClientEditBlock (шаг 1); редьюсеры делегируют в calc.ts (шаг 6)
├── calc.ts           # ★ НОВЫЙ чистый модуль ядра (примитивы + computeXxxDeal + обратные формулы + типы)
├── WholesaleTab.tsx  # useMemo dealCalculations → computeWholesaleDeal(...)
├── ContractTab.tsx   # useMemo dealCalculations → computeContractDeal(...)
├── AgencyTab.tsx     # useMemo dealCalculations → computeAgencyDeal(...)
├── documents.tsx     # не трогаем (Фаза 4)
└── TechTab.tsx

tests/
├── fixtures/api-snapshot-2026-07-13.json   # контракт (Фаза 1)
├── golden/                                  # НЕ меняется (снапшоты бит-в-бит)
└── unit/
    └── calc.*.test.ts                       # ★ НОВЫЕ юнит-тесты ядра (примитивы + computeXxxDeal)
```

**Structure Decision**: Single-project SPA, плоский `src/`. Добавляется ровно один новый файл
`src/calc.ts` (обоснован ADR). Новые тесты — в существующем `tests/unit/`. Golden `tests/golden/`
неприкосновенны.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| Новый файл `src/calc.ts` (а не расширение `shared.tsx`) | Корневая причина техдолга — расчёт заперт в React/zustand и не тестируем (architecture-review §0). Нужен модуль **без** импортов React/zustand/DOM, чтобы формулы вызывались/тестировались напрямую. | Расширить `shared.tsx` отклонено: файл уже 2184 строки, содержит React-компоненты и zustand-сторы → импортирует React/zustand, чистоты не достичь; grep «нет React/zustand» провалится; смешение UI и ядра сохранит непроверяемость. `calc.ts` — прецедент flat-сиблинга ядра (как ранее вынесенные хелперы), flat-структура сохраняется. Одобрено ADR-001. |
