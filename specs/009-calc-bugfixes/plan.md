# Implementation Plan: Починка подтверждённых краевых багов расчёта (Фаза 3)

**Branch**: `009-calc-bugfixes` (форк `origin/main`) | **Date**: 2026-07-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-calc-bugfixes/spec.md`

## Summary

Первая behavior-CHANGING фаза рефакторинга. Устраняем 5 подтверждённых краевых багов расчёта строго по
решениям владельца (`calc-opt-product-decisions`): фолбэк НДС в обратной марже Агента (REQ-3.1); единый
верхний клэмп скидки без нижней границы — наценка допустима везде (REQ-3.2); двусторонний `clampLoss`
(REQ-3.3); единая политика `NaN` + дедуп virtual-НДС Подряда (REQ-3.4); комментарий-инвариант у
`parsePercent` (REQ-3.5). Правки локальны, под сеткой golden-master + новых юнит-тестов на каждый край.

**Технический подход**: точечные правки в фактических call-site. Вопреки упрощённой формулировке task-spec
(«все правки в calc.ts»), после Фазы 2 источники багов распределены: делитель НДС и клэмпы `Math.min/max`
остались в редьюсерах `applyMassAction` (`shared.tsx`); ручной клэмп ввода — в `compute*Deal` (`calc.ts`);
агрегаты и virtual-НДС сводки — в `*Tab.tsx`. `clampLoss` централизован (`calc.ts`). Правки выполняются
на своих местах; поведение меняется ТОЛЬКО на целевых краях.

## Technical Context

**Language/Version**: TypeScript 5.x, React 18.3.1 (функциональные компоненты)

**Primary Dependencies**: zustand (сплит-сторы + persist), @tanstack/react-table/-virtual; расчёт — чистый
модуль `src/calc.ts` (ADR-001, Фаза 2). Без новых зависимостей.

**Storage**: N/A (справочники из внешнего API кэшируются в `useApiStore`; фикстура для тестов — пиновый JSON).

**Testing**: vitest (`npm test` — unit + golden); `npm run test:golden`; `npm run typecheck:strict`; `npm run lint`.

**Target Platform**: Веб (SPA), браузер.

**Project Type**: Single-project SPA (плоская структура: `App.tsx`, `shared.tsx`, `*Tab.tsx`, `documents.tsx`, `calc.ts`).

**Performance Goals**: N/A для этой фичи (правки арифметики, без влияния на рендер/бандл).

**Constraints**: Behavior-changing под golden-сеткой — несвязанные снапшоты байт-в-байт неизменны;
изменяются только целевые краевые снапшоты, осознанно. `calc.ts` остаётся чистым (без React/DOM/zustand).

**Scale/Scope**: 5 фиксов, 4 файла (`calc.ts`, `shared.tsx`, `AgencyTab.tsx`, `ContractTab.tsx`) + тесты.

## Constitution Check

*GATE: пройден до Phase 0 и повторно после Phase 1.*

- **I. Точность финансового расчёта (NON-NEGOTIABLE)**: ✅ Это профильная фича — корректность расчёта.
  Каждый фикс несёт трассу REQ→код→проверка (см. research.md §трассировка) и покрыт юнит-тестом на край.
  Числа «экран == документ» не расходятся сильнее (baseSum-документ — Фаза 4; здесь корень
  `doc-basesum-negative` лишь снимается верхним клэмпом скидки). Сводный борд 4-строчный — не трогаем.
  Расчёт живёт в `calc.ts` (ADR-001, Фаза 2) — принцип «логика в useMemo» скорректирован этим ADR.
- **II. Фиксированный стек**: ✅ Без новых библиотек/файлов; правки в существующих модулях.
- **III. Плоская архитектура / дисциплина React**: ✅ Новых файлов нет; DOM-мутаций/нативных слушателей
  не добавляем; `calc.ts` остаётся чистым.
- **IV. Spec-driven**: ✅ `spec.md`/`plan.md`/`tasks.md` — через `/speckit-*`; `/speckit-analyze` +
  `/speckit-verify` (formula-verifier) + `/speckit-review` перед выгрузкой.
- **V. Безопасность/воспроизводимость**: ✅ Без секретов; фикстура пиновая; без прод-выкладки.

**Вывод**: нарушений нет. Complexity Tracking не требуется.

## Project Structure

### Documentation (this feature)

```text
specs/009-calc-bugfixes/
├── plan.md              # этот файл
├── spec.md              # требования (REQ-3.1..3.5)
├── research.md          # решения по подходу + трассировка баг→фикс→тест→решение
├── data-model.md        # инварианты величин (скидка/потери/НДС)
├── quickstart.md        # как прогнать/проверить фазу локально
├── contracts/           # N/A (внешних интерфейсов фича не добавляет) — не создаётся
├── checklists/
│   └── requirements.md  # чек-лист качества спецификации (из /speckit-specify)
└── tasks.md             # /speckit-tasks (не создаётся этим командой)
```

### Source Code (repository root) — фактические сайты правок

```text
src/
├── calc.ts          # REQ-3.3 clampLoss:179; REQ-3.2 ручной клэмп в compute*Deal (Опт ~560, Подряд ~740, Агент ~947);
│                    # REQ-3.5 комментарий parsePercent:142; обновить frozen-комментарии (заголовок:9, clampLoss:174, getNds:192, agencyDiscountForMargin:1087)
├── shared.tsx       # REQ-3.1 getNds в редьюсере Агента:1879,1881 (+обновить frozen-коммент 1877);
│                    # REQ-3.2 убрать Math.max(0,…) в редьюсерах Подряда:1661 и Агента:1885
├── AgencyTab.tsx    # REQ-3.4 убрать `|| 0` в агрегатах totalMetrics:370-379
└── ContractTab.tsx  # REQ-3.4 virtual-НДС сводки через getNds:340 (+добавить getNds в импорт из ./calc:80)

tests/
├── unit/            # НОВЫЕ юнит-тесты на каждый фикс (calc.ts — clampLoss, compute*Deal клэмп)
└── golden/          # обновить ТОЛЬКО целевые снапшоты (reverse-margin: Агент пустой НДС; при наличии —
                     # Агент target=0.99 отрицат.); обновить комментарии frozen-багов (reverse-margin, edge-cases)
```

**Structure Decision**: Single-project SPA, плоская структура сохранена. Никаких новых файлов —
только точечные правки в 4 исходниках + новые тесты в `tests/unit`, осознанное обновление целевых
`tests/golden` снапшотов.

## Порядок реализации (из task-spec §Допустимые отклонения)

Сперва источники `NaN`, затем клэмп скидки, затем `NaN`-политика — так к моменту снятия `|| 0`
источников `NaN` уже нет. **Коммит по фиксу.**

1. REQ-3.1 (НДС-фолбэк Агента, `shared.tsx`) — источник `NaN`.
2. REQ-3.3 (двусторонний `clampLoss`, `calc.ts`) — источник искажения/деления.
3. REQ-3.2 (единый клэмп скидки: редьюсеры + `compute*Deal`).
4. REQ-3.4 (`NaN`-политика: `|| 0` Агента + virtual-НДС Подряда).
5. REQ-3.5 (комментарий-инвариант `parsePercent`).

Каждый шаг: правка → новый юнит-тест на край → `test:golden` (хук `posttool-check` прогоняет авто) →
разбор любого красного снапшота (целевой → обновить осознанно; иной → STOP).

## Complexity Tracking

Нарушений конституции нет — таблица не заполняется.
