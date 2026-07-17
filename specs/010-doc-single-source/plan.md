# Implementation Plan: «Документ == экран» + шапка условий прайса (Фаза 4)

**Branch**: `010-doc-single-source` (форк `origin/main`; отдельная ветка не заводится) | **Date**: 2026-07-17 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/010-doc-single-source/spec.md`

## Summary

Сделать `calc.ts` единственным источником величин для документов: добавить в `*CalcResult` явные поля
`baseSum`/`basePriceDisplay`/`pricePerGram` (+Подряд `virtualRevenue`/`virtualRowMargin` — долг Фазы 3),
чтобы `documents.tsx` только форматировал их, а не пересчитывал. Раскрыть скрытую наценку явной шапкой
условий прайса (Опт/Агент; база прайса — сырой `avgPrice` без наценки, решение №2). Унифицировать
округление денег на слое представления, представление скидки и подсветку убыточности. Типизировать
границу «вкладка↔документ» (снять `any`, включить `no-explicit-any:error`). Импорт/шаблон — через
`buildRowKey` + лог несопоставленного ключа. Всё под сеткой golden `document-payload`; ядро НЕ округляет
(golden `dealCalculations` меняется только добавлением ключей). Ведём под-коммитами по частям A→F.

## Technical Context

**Language/Version**: TypeScript 5.x, React 18.3 (функциональные компоненты + hooks)

**Primary Dependencies**: zustand (persist), `@react-pdf/renderer`, `exceljs`, `file-saver`,
`@tanstack/react-table`/`react-virtual` — набор фиксирован конституцией; новых не добавляем.

**Storage**: N/A (внешний API источник прайса/скоринга; импорт XLSX через exceljs)

**Testing**: vitest (`tests/unit`, `tests/golden`) — golden-master на пиновой фикстуре
`api-snapshot-2026-07-13.json`; `@testing-library/react`.

**Target Platform**: Web (браузер), высокоплотный UI (`h-[97vh]`)

**Project Type**: Single-project SPA (плоская структура: `App.tsx`, `shared.tsx`, `*Tab.tsx`,
`documents.tsx`, `calc.ts`)

**Performance Goals**: без деградации; расчёт в `useMemo` (не трогаем перф — Фаза 6)

**Constraints**: числа на экране и в документах совпадают бит-в-бит (Конституция, Принцип I —
центральная цель фазы); округление — на представлении, НЕ в ядре; без DOM-мутаций/нативных диалогов;
Tailwind utility-only; inline SVG.

**Scale/Scope**: 1 модуль ядра (`calc.ts`), 3 вкладки, 1 модуль документов (~1680 строк), 6 golden-файлов.
Behavior-CHANGING только вывод документов.

## Constitution Check

*GATE: пройдено до Phase 0; повторная сверка после Phase 1 — ниже.*

| Принцип | Статус | Обоснование |
|---|---|---|
| I. Точность расчёта (NON-NEGOTIABLE) | ✅ УСИЛИВАЕТ | Фаза прямо реализует «экран == документ бит-в-бит»: убирает пересчёт в документах, сводит базу прайса. Формулы остаются в `useMemo`/`calc.ts`, изолированы по вкладкам. Числа под golden. Округление — на представлении (ядро полной точности → golden `dealCalculations` не сдвигается). |
| II. Фиксированный стек | ✅ | Новых библиотек нет. `@react-pdf`/`exceljs` — те же. |
| III. Плоская архитектура / React | ✅ | Правки в существующих `calc.ts`/`shared.tsx`/`*Tab.tsx`/`documents.tsx`. Новые типы/форматтеры/`resolveLossBg` — в существующих файлах (`shared.tsx`/`documents.tsx`/`*Tab.tsx`), новых файлов нет. Без DOM-мутаций/нативных слушателей. |
| IV. Spec-driven поток | ✅ | Фича 010 через `/speckit-*`; артефакты в `specs/010-*`. Перед MR — analyze/verify/review. Трасса REQ→код→проверка. |
| V. Безопасность/воспроизводимость | ✅ | Секретов не добавляем; среда та же; форк-контур. |

**Нарушений нет.** Complexity Tracking не заполняется.

**Особое внимание (риск-ловушки, из research.md):**
- Округление держать на представлении, НЕ в ядре (иначе широкий сдвиг golden `dealCalculations`).
- `basePriceDisplay` = сырой `avgPrice` БЕЗ наценки — не путать с `finalPrice`.
- Golden: только добавление ключей + `markupPrice`-аргумент; сдвиг значения = STOP.

## Project Structure

### Documentation (this feature)

```text
specs/010-doc-single-source/
├── plan.md              # этот файл
├── spec.md              # /speckit-specify
├── research.md          # Phase 0 — R1..R9 (пути данных, источник наценки, golden-дисциплина)
├── data-model.md        # Phase 1 — поля *CalcResult, типы границы, форматтеры
├── contracts/
│   └── document-boundary.md   # типизированная граница download*
├── quickstart.md        # Phase 1 — пофазная проверка + DoD
├── checklists/requirements.md
└── tasks.md             # Phase 2 — /speckit-tasks (НЕ здесь)
```

### Source Code (repository root)

```text
src/
├── calc.ts          # часть A: +baseSum/basePriceDisplay/pricePerGram; Подряд +virtualRevenue/virtualRowMargin
├── shared.tsx       # часть D/E: +formatMoneyPlain; именованные типы границы (при общем размещении)
├── WholesaleTab.tsx # части C/E/F: markupPrice в шапку, тип PriceListRow, buildRowKey+лог в импорте
├── ContractTab.tsx  # части E/F + REQ-4.6: сводка из virtualRevenue/virtualRowMargin
├── AgencyTab.tsx    # части C/E/F: markupPrice в шапку, типы, импорт
└── documents.tsx    # части B/C/D/E: без арифметики, шапка, форматтеры/resolveLossBg, снятие any

tests/
├── golden/          # dealCalculations×3, document-payload, edge-cases, reverse-margin (осознанное -u)
└── unit/            # +тест formatMoneyPlain
```

**Structure Decision**: Single-project SPA, плоская структура сохраняется (Принцип III). Все правки —
в существующих файлах; новых модулей не создаём.

## Phase 0 — Research

Завершено → [research.md](research.md). Ключевые решения: R1 (два пути данных — прайс отдельно от
сделки), R2 (источник наценки: Опт `globalPaymentTerm`, Агент `activeGlobalTerm`; Подряд — без наценки,
подтверждено), R3 (формулы новых полей), R4 (virtual Подряда), R5 (форматтеры), R6 (`resolveLossBg`),
R7 (типы границы), R8 (импорт `buildRowKey`), R9 (golden-дисциплина: только +ключи и `markupPrice`).

Открытых `NEEDS CLARIFICATION` нет (вопрос шапки Подряда закрыт владельцем-проксирующим 2026-07-17).

## Phase 1 — Design & Contracts

Завершено → [data-model.md](data-model.md), [contracts/document-boundary.md](contracts/document-boundary.md),
[quickstart.md](quickstart.md).

**Post-Design Constitution re-check:** ✅ без изменений — дизайн не вводит новых файлов/зависимостей/
DOM-путей; усиливает Принцип I. Гейт пройден.

## Phase 2 — Tasks (следующий шаг)

`/speckit-tasks` сгенерирует `tasks.md`, упорядоченный по частям A→F с зависимостями:
A (ядро) → B (документы читают поля) ∥ C (шапка) ∥ D (форматтеры) → E (типизация, ловит рассинхроны) →
F (импорт). Гейты analyze/verify/review — в конце. Golden обновляется пофазно (`vitest -u` + ревью diff).
