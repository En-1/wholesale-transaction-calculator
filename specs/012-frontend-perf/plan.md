# Implementation Plan: Фронтенд — производительность, де-дуп UI, чистка (Фаза 6, ФИНАЛЬНАЯ)

**Branch**: `012-frontend-perf` | **Date**: 2026-07-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/012-frontend-perf/spec.md`

## Summary

Закрыть последний слой фронтенд-техдолга (тема H архитектурного анализа + смежные nits F/G) **без
изменения расчёта**: корректная мемоизация (модульный `columnHelper`, минимальные deps `columns`,
компаратор строки учитывает `isPromoApplied`), декомпозиция монолита в memo-компоненты, дедуп
`createMemoizedRow` (×3→1), приведение к строгому стеку (нативный `mousedown` меню металлов → `UiPopover`;
`handleWheel` → React-фокус), индикация импорта XLSX, чистка (дедуп фокус-ревалидаций, `migrate`,
`partialize`, удаление `basePriceDisplay`). Технический подход — механический перенос под сеткой golden
(байт-в-байт, кроме удаления ключа `basePriceDisplay`) + обязательный ручной визуальный smoke на стенде.

## Technical Context

**Language/Version**: TypeScript 5.x, React 18.3 (функциональные компоненты + хуки).

**Primary Dependencies**: React 18, Zustand (+`persist`), `@tanstack/react-table`, `@tanstack/react-virtual`,
`@headlessui/react`, `@floating-ui/react`, `react-number-format`, `@react-pdf/renderer`, `exceljs`,
`file-saver`, `sonner`, Tailwind CSS. Стек **зафиксирован** — новые зависимости НЕ вводятся.

**Storage**: `localStorage` через `zustand/persist` (deal-сторы + `appStore`); внешний источник данных —
Google Sheets API v4 (SWR). Фаза 6 состояние/сеть не меняет по поведению — только nits (guard/чистка).

**Testing**: `vitest` (`npm test` = unit+golden). Golden-master заморожен (Фаза 1). `typecheck:strict`
(`tsc --noEmit`, strict), `lint` (`eslint . --max-warnings=0`). Перф/рендер golden НЕ покрывает →
**обязателен ручной визуальный smoke** (SC-010).

**Target Platform**: SPA в браузере (десктоп менеджера опта), высокоплотный UI (`h-[97vh]`).

**Project Type**: Single-project web SPA; плоская структура (`App.tsx`, `shared.tsx`, `*Tab.tsx`,
`documents.tsx`, `calc.ts`).

**Performance Goals**: Отзывчивый ввод в таблицу (колонки не пересобираются на keystroke; шапка/сайдбар
не перерисовываются при вводе); мемоизация строк корректна (нет залипшего промо-бейджа). Метрика —
визуальная сверка + React DevTools Profiler (не автотест).

**Constraints**: **Behavior-preserving по числам** — golden байт-в-байт (единственное допустимое —
удаление ключа `basePriceDisplay`). Строгий стек (Принцип II–III): функциональный React, Tailwind
utility-only, inline SVG, split-zustand, flat; **нативные слушатели/DOM-обращения запрещены** — эта фаза
приводит код в соответствие. Проп-контракт, питающий payload документов, не меняется.

**Scale/Scope**: 3 вкладки (`WholesaleTab` 1908, `ContractTab` 1678, `AgencyTab` 1554 строк) + `shared.tsx`
2479 + `calc.ts` 1167. Затрагиваются: 3 `*Tab.tsx`, `shared.tsx`, `calc.ts`, `App.tsx`, `documents.tsx`
(только удаление поля из типов при F), `tests/unit/calc.docFields.test.ts` + golden-снапшоты (ключ
`basePriceDisplay`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Принцип | Влияние Фазы 6 | Вердикт |
|---|---|---|
| I. Точность расчёта (NON-NEGOTIABLE) | Расчёт **не трогаем** по числам; golden байт-в-байт (кроме удаления ключа `basePriceDisplay` — поле не читается, значения прочих величин не меняются). Формулы в `useMemo`/`calc.ts` остаются. | ✅ PASS |
| II. Фиксированный стек | Новых зависимостей нет. `UiPopover`/`UiListbox` уже на `@headlessui`+`@floating-ui` (разрешены). Функциональный React, Tailwind, inline SVG, split-zustand — сохранены. | ✅ PASS |
| III. Плоская архитектура + дисциплина React | **Фаза приводит код в соответствие**: убирает 3 нативных `document.addEventListener('mousedown')` и чтение `document.activeElement` (нарушения Принципа III), снимает `eslint-disable`. Новые презентационные memo-компоненты — в том же файле вкладки или в `shared.tsx` (flat сохраняется, новых файлов не создаём). | ✅ PASS (устраняет долг) |
| IV. Spec-driven | Фича 012 открыта `/speckit-specify`; `task-spec` = `docs/phase-6-task-spec.md`; перед MR — `/speckit-analyze` + `formula-verifier` + `code-reviewer`. | ✅ PASS |
| V. Безопасность/воспроизводимость | Секретов не добавляем; среда/зависимости не меняются; прод не выкладываем. | ✅ PASS |

**Нарушений нет.** Complexity Tracking не заполняется.

## Project Structure

### Documentation (this feature)

```text
specs/012-frontend-perf/
├── plan.md              # Этот файл
├── spec.md              # /speckit-specify
├── research.md          # Phase 0 (ниже) — решения владельца + карта кода
├── data-model.md        # Phase 1 — сущности рефактора (не данные, а структуры кода)
├── quickstart.md        # Phase 1 — как проверить (golden + smoke чек-лист)
├── contracts/
│   └── refactor-invariants.md  # Инварианты, которые НЕ должны измениться
├── checklists/
│   └── requirements.md  # /speckit-specify
└── tasks.md             # /speckit-tasks (следующий шаг)
```

### Source Code (repository root)

```text
src/
├── App.tsx            # F: in-flight guard фокус-ревалидации (revalidate)
├── shared.tsx         # A/C: createMemoizedRow фабрика; D: UiListbox(multiple)/UiPopover для металлов,
│                      #   NumberInput handleWheel → React-фокус; F: migrate/partialize чистка
├── WholesaleTab.tsx   # A: columnHelper→модуль, columns deps −totalMetrics, компаратор +isPromoApplied;
│                      #   B: декомпозиция (DealHeaderBar/ClientProfilePanel/DealSidebar/модалки memo);
│                      #   C: createMemoizedRow + className-константы/bind; D: попап металлов;
│                      #   E: импорт isImporting+спиннер+guard+тост, удалить isModalReady
├── ContractTab.tsx    # A/B/C/D/E аналогично (нет промо; нет totalMetrics в deps)
├── AgencyTab.tsx       # A/B/C/D/E аналогично (нет промо; нет 'scoring' модалки)
├── calc.ts            # F: удалить basePriceDisplay (интерфейсы 83/109/140 + присвоения 517/741/961)
└── documents.tsx      # F: убрать поле из типов, если фигурирует в сигнатурах (проверить)

tests/
├── unit/calc.docFields.test.ts      # F: убрать ассерты basePriceDisplay (35/56/83/115)
└── golden/__snapshots__/*.snap      # F: удаление ключа basePriceDisplay (vitest -u), прочее байт-в-байт
```

**Structure Decision**: Плоская структура сохраняется. Презентационные memo-компоненты создаются как
именованные `React.memo`-обёртки **внутри файлов вкладок** (или в `shared.tsx`, если презентационный блок
реально общий) — новых файлов не заводим (Принцип III: flat).

## Phase 0 — Research (см. research.md)

Все NEEDS CLARIFICATION сняты. Три решения владельца кода зафиксированы (дефолты):
1. Фабрики входных колонок — **НЕ выносить**; только className-константы + bind-хелпер.
2. `basePriceDisplay` — **убрать** как YAGNI.
3. `isModalReady` — **удалить** мёртвый костыль.

Плюс карта кода (точные строки) по A–F из разведки — в research.md.

## Phase 1 — Design (см. data-model.md, contracts/, quickstart.md)

- `data-model.md` — сущности рефактора: `createMemoizedRow`, memo-компоненты, модульный `columnHelper`,
  `UiPopover`-обёртка меню металлов, `NumberInput` фокус-флаг, импорт `isImporting`, in-flight guard.
- `contracts/refactor-invariants.md` — что обязано остаться неизменным (числа, payload документов,
  проп-контракт, поведение undo/redo/persist/сети).
- `quickstart.md` — процедура верификации: golden diff, grep-проверки, ручной smoke чек-лист.

## Порядок реализации (под-коммит на часть; golden байт-в-байт после каждой)

1. **F-basePriceDisplay** сначала отдельно (единственное касание calc.ts+golden) — чтобы дальше golden
   был стабильным эталоном и любой сдвиг = регрессия. Обновить снапшоты `vitest -u`, проверить, что
   изменилось **только** отсутствие ключа `basePriceDisplay`.
2. **A** мемоизация (модульный columnHelper, deps, компаратор +isPromoApplied) [аудит на Opus в конце].
3. **C** дедуп `createMemoizedRow` + className-константы/bind (структуру columns оставить во вкладке).
4. **B** декомпозиция монолита (memo-компоненты; проп-контракт payload документов неизменен).
5. **D** конвенции (UiPopover меню металлов ×3; handleWheel React-фокус).
6. **E** импорт XLSX индикация+guard+тост; удалить isModalReady.
7. **F-остальное** (дедуп фокус-ревалидаций, migrate else, partialize).

После каждой части: `git diff tests/golden/__snapshots__/` пуст (кроме шага 1); `typecheck:strict`/
`lint`/`test` зелёные; под-коммит.

## Complexity Tracking

Не заполняется — нарушений конституции нет.
