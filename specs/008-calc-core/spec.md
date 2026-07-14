# Feature Specification: Чистое расчётное ядро `src/calc.ts` (Фаза 2)

**Feature Branch**: `008-calc-core` (форк-контур: работа в `origin/main`, отдельная ветка не заводится)

**Created**: 2026-07-14

**Status**: Draft

**Input**: User description: "Вынос чистого расчётного ядра src/calc.ts (Фаза 2 рефакторинга). Содержание и требования — в docs/phase-2-task-spec.md. Behavior-preserving под защитой golden-master (Фаза 1)."

> Источник истины по содержанию — [docs/phase-2-task-spec.md](../../docs/phase-2-task-spec.md)
> (REQ-2.1..2.6, порядок извлечения 1→6, отклонения) и
> [docs/refactoring-roadmap.md](../../docs/refactoring-roadmap.md) (Фаза 2).
> Корневая причина и находки C/F — [docs/architecture-review.md](../../docs/architecture-review.md) §0.

## User Scenarios & Testing *(mandatory)*

Это внутренний технический рефактор (Фаза 2 рефакторинг-роадмапа). «Пользователь» здесь —
разработчик, сопровождающий калькулятор, и — косвенно — менеджер опта, для которого числа на
экране и в документах обязаны остаться **бит-в-бит прежними**.

### User Story 1 - Формулы можно вызвать и протестировать без рендера (Priority: P1)

Расчётное ядро (маржа, транши, скоринг, обратные формулы) вынесено в чистый модуль `src/calc.ts`,
который не зависит от React/zustand/DOM. Разработчик может импортировать функцию расчёта, передать
вход и получить результат в юнит-тесте — без монтирования компонента вкладки.

**Why this priority**: Это корневая причина техдолга (architecture-review §0). Без чистого слоя
формулы нельзя протестировать, они дублируются и расходятся. Всё остальное (Фазы 3–4) зависит от P1.

**Independent Test**: Импортировать `computeWholesaleDeal`/`computeContractDeal`/`computeAgencyDeal`
и примитивы из `src/calc.ts` в юнит-тесте, прогнать на пиновой фикстуре — тест проходит без рендера.

**Acceptance Scenarios**:

1. **Given** пиновая фикстура `api-snapshot-2026-07-13.json`, **When** вызываю `computeXxxDeal`
   напрямую (без React), **Then** получаю тот же результат, что рендер вкладки выдаёт сейчас.
2. **Given** модуль `src/calc.ts`, **When** grep по импортам, **Then** нет `import` React/zustand/DOM.

### User Story 2 - Дубли формул устранены, единый источник истины (Priority: P1)

Логика, скопированная 3–6 раз (скоринг ≥6×, `safeLoss` 8×, `calculatorRows` 3×, цикл траншей,
цена металла, ключ строки, обратные формулы, `calculateGoldPrice`), заменена вызовами одной
реализации в `src/calc.ts`. `useMemo`-тела вкладок и zustand-редьюсеры становятся тонкими
обёртками, которые лишь делегируют арифметику в ядро.

**Why this priority**: Дубли тихо расходятся (клэмпы, НДС, reset) — это источник расхождений
«документ ≠ экран». Единый источник истины устраняет класс регрессий.

**Independent Test**: grep по кодовой базе не находит повторов `scoringMap`/`safeLoss`/
`calculatorRows`/цикла траншей вне `src/calc.ts`; тела `useMemo`/`applyMassAction` зовут `calc.*`.

**Acceptance Scenarios**:

1. **Given** три вкладки, **When** каждая строит строки калькулятора, **Then** все зовут единый
   `buildCalculatorRows(exportData, opts)` с флагами (`includeSilver`/`includeDiamonds`/`metalOrder`).
2. **Given** редьюсеры `applyMassAction`/сеттеры цены золота, **When** им нужна арифметика,
   **Then** они вызывают функции `calc.ts`, а стор владеет лишь `set()`/историей.

### User Story 3 - Поведение сохранено бит-в-бит (Priority: P1)

После выноса числа на экране и в документах не изменились. Это доказывается зелёным golden-master
Фазы 1: снапшоты `tests/golden/__snapshots__/` не тронуты.

**Why this priority**: Продукт критичен к расчёту (Конституция, Принцип I). Любое расхождение =
финансовая/юридическая ошибка. Golden-master — контракт этой фичи.

**Independent Test**: `npm run test:golden` зелёный; `git diff` по `tests/golden/__snapshots__/` пуст.

**Acceptance Scenarios**:

1. **Given** golden-master Фазы 1, **When** прогоняю после каждого шага извлечения (1→6),
   **Then** снапшоты не меняются (зелёный бит-в-бит).
2. **Given** реально разошедшаяся копия (напр. агентский НДС без fallback), **When** извлекаю её,
   **Then** сохраняю ТЕКУЩУЮ форму дословно (не унифицирую) — golden остаётся зелёным.

### Edge Cases

- **Механическая унификация разошедшегося поведения**: замена «всех копий» может случайно
  выровнять то, что расходится намеренно (агентский НДС без `||1.2`, односторонний `clampLoss`,
  варианты клэмпа скидки). Это **изменит числа** → golden покраснеет. Правило: извлекать текущее
  поведение дословно; при красном golden — STOP и разбор, НЕ обновлять снапшот.
- **Реально разошедшиеся копии** (не ошибка выноса): зафиксировать место, оставить исходную форму
  на сайте, пометить TODO на Фазу 3, golden оставить зелёным.
- **Двухпроходность Agency / двойная корзина + `metalDeltas` Опта**: структурно уникальны —
  НЕ сливать в единый параметризованный проход, оставить три раздельные `computeXxxDeal`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (REQ-2.1)**: `src/calc.ts` MUST существовать как чистый плоский модуль-сиблинг в `src/`
  без импортов React/zustand/DOM; MUST экспортировать примитивы + `computeWholesaleDeal`/
  `computeContractDeal`/`computeAgencyDeal` + обратные формулы. Проверка: grep импортов; `tsc` зелёный.
- **FR-002 (REQ-2.2)**: Все перечисленные дубли MUST быть заменены вызовами ядра (скоринг ≥6×,
  `safeLoss` 8×, `calculatorRows` 3×, цикл траншей, цена металла, ключ строки, обратные формулы,
  `calculateGoldPrice`), включая `priceListTable` обеих зон. Проверка: grep не находит повторов вне `calc.ts`.
- **FR-003 (REQ-2.3)**: `useMemo`-тела вкладок и zustand-редьюсеры-обёртки MUST лишь делегировать в
  `calc.ts`. Стор по-прежнему владеет `set()`/историей. Проверка: тела `useMemo`/`applyMassAction` зовут `calc.*`.
- **FR-004 (REQ-2.4)**: Поведение MUST быть сохранено бит-в-бит: `npm run test:golden` зелёный,
  снапшоты Фазы 1 без изменений. Изменение снапшота = STOP + разбор (не обновление эталона).
- **FR-005 (REQ-2.5)**: Ядро MUST быть покрыто новыми юнит-тестами: примитивы (табличные края) +
  `computeXxxDeal` на пиновой фикстуре. Проверка: тесты `calc.ts` присутствуют и зелёные.
- **FR-006 (REQ-2.6)**: Гейты MUST быть зелёными: `typecheck:strict`, `lint`, `npm test` exit 0.
- **FR-007**: Извлечение MUST идти в порядке 1→6 (безопасное → рискованное), коммит по шагу
  (маленький diff), golden зелёный после **каждого** шага. Порядок шагов 2–4 можно варьировать;
  шаг 5 (`computeXxxDeal`) — только после примитивов/скоринга.
- **FR-008**: Разошедшиеся копии MUST сохраняться как есть (агентский `applyMassAction` без
  fallback НДС — оставить; `clampLoss` = `x>=1?0.9999:x` односторонний — оставить; `getNds` =
  `parseNum(...)||1.2` применять только там, где fallback уже есть). Двусторонний клэмп и fallback — Фаза 3.

### Out of Scope (что точно не входит)

- **Починка багов** (`agency-nds-no-fallback`, `safeloss-one-sided-clamp`, унификация клэмпа скидки) — Фаза 3.
- **«Документ==экран»** (вынос `baseSum`/`basePriceDisplay` в `CalcResult`, единое округление) — Фаза 4.
- Фабрика стора / persist-migrate — Фаза 5. Дедуп UI-компонентов (кроме `ClientEditBlock`) — Фаза 6.
- Любое изменение чисел/вывода.

### Key Entities *(include if feature involves data)*

- **`src/calc.ts`**: чистый расчётный модуль — единый источник истины финформул. Вход: снимок
  справочников + пользовательский ввод сделки; выход: результат расчёта (`CalcResult`-подобная форма).
- **Примитивы ядра**: `clampLoss`, `metalPricePerGram`, `getBasePurity`, `getNds`,
  `extractNumberFromCell`, `buildRowKey` — чистые функции без побочных эффектов.
- **Блоки скоринга/цен/траншей**: `buildScoringMap`, `pickTier`, `computeEvalSum`,
  `buildWeightedPriceMap`, `buildTrancheSchedule`.
- **Compute-функции сделок**: три раздельные `computeWholesaleDeal`/`computeContractDeal`/
  `computeAgencyDeal` (уникальные проходы сохранены).
- **Обратные формулы**: `discountForTargetMargin`, `discountForTargetPrice`, `calculateGoldPrice`.
- **Golden-master (контракт)**: `tests/golden/__snapshots__/` — замороженное поведение Фазы 1.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% golden-снапшотов Фазы 1 остаются неизменными (`git diff` пуст) после всех шагов.
- **SC-002**: 0 импортов React/zustand/DOM в `src/calc.ts` (grep).
- **SC-003**: 0 повторов извлечённых формул вне `calc.ts` (скоринг/`safeLoss`/`calculatorRows`/
  транши/обратные формулы) — по grep.
- **SC-004**: `typecheck:strict`, `lint`, `npm test`, `npm run test:golden` — все exit 0.
- **SC-005**: Новые юнит-тесты на `calc.ts` (примитивы + `computeXxxDeal`) присутствуют и зелёные.
- **SC-006**: Каждый из 6 шагов извлечения — отдельный коммит с зелёным golden (история ревьюабельна).

## Assumptions

- Golden-master Фазы 1 (97 тестов, фикстура `api-snapshot-2026-07-13.json`, хук `posttool-check`)
  — рабочий и является контрактом; предусловие выполнено.
- Разошедшиеся копии (агентский НДС, односторонний `clampLoss`, варианты клэмпа) — намеренное
  текущее поведение (память `calc-opt-product-decisions`); их починка — Фаза 3, вне этой фичи.
- `calc.ts` как плоский flat-модуль ядра одобрен коротким ADR на `/speckit-plan` (трение с
  правилом «вся логика вкладки в одном файле» снимается ADR).
- Правило «расчёт в `useMemo`» соблюдается: `useMemo` остаётся и делегирует в чистую функцию.
- Работа в форк-контуре `origin/main`; в upstream не уходит (не смена версии). Коммиты по шагам 1→6.
