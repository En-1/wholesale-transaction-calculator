---
description: "Task list — фича 008-calc-core (Фаза 2: чистое расчётное ядро src/calc.ts)"
---

# Tasks: Чистое расчётное ядро `src/calc.ts` (Фаза 2)

**Input**: Design documents from `/specs/008-calc-core/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/calc-api.md, adr-001

**Организация:** это behavior-preserving рефактор. Фазы = **6 шагов извлечения** из
[research.md](research.md) (безопасное→рискованное). Каждый шаг — отдельный коммит, golden-master
зелёный ПОСЛЕ каждого шага. Три user story (US1 тестируемость, US2 дедуп, US3 поведение бит-в-бит)
**сквозные** — каждый шаг продвигает все три; US3 проверяется golden в КАЖДОЙ задаче.

**Инвариант всех задач (US3):** после правки — `npm run test:golden` зелёный и
`git diff tests/golden/__snapshots__/` ПУСТ. Если снапшот покраснел → **STOP**, разбор (ошибка
выноса ИЛИ реально разошедшаяся копия → вернуть исходную форму + TODO Фаза 3). НЕ `vitest -u`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: можно параллельно (разные файлы, нет зависимостей)
- **[Story]**: US1 (тестируемость) / US2 (дедуп) / US3 (поведение) — сквозные

---

## Phase 1: Setup

- [X] T001 Зафиксировать baseline: `npm run test:golden` зелёный (20 golden-тестов, 6 файлов), `npm test` зелёный, `npm run typecheck:strict` + `npm run lint` exit 0. Записать хэш baseline-коммита.
- [X] T002 Создать `src/calc.ts` с шапкой-комментарием (чистый модуль ядра, ADR-001); чистые парсеры `parseNum`/`parsePercent`/`parseUserInputPercent` перенесены сюда, `shared.tsx` ре-экспортирует (направление shared→calc, без цикла); grep `src/calc.ts` — нет `from 'react'`/`zustand`/DOM.

**Checkpoint:** baseline зафиксирован, `calc.ts` заведён, гейты зелёные.

---

## Phase 2: Foundational — перенос типов результата (BLOCKS шаги 2–6)

**⚠️ CRITICAL**: типы результата должны жить в `calc.ts` до переноса compute-функций.

- [X] T003 [US1] Перенести `CalcResult` (из WholesaleTab.tsx:93), `ContractCalcResult` (ContractTab.tsx:93), `AgencyCalcResult` (AgencyTab.tsx:90) и `CalculatorRowData` (+`WeightedAverage`/`*WeightedAverage`) в `src/calc.ts`; вкладки импортируют их оттуда и ре-экспортируют `*CalcResult` (`export type`); `*TableRowData` и `documents.tsx` работают без правок. Числа не трогаем.
- [X] T004 [US3] `npm run typecheck:strict` RC=0 + `npm run test:golden` 20/20 зелёный, снапшоты не изменились, lint RC=0. Коммит: `refactor(008): перенос типов CalcResult/*CalcResult в calc.ts`.

**Checkpoint:** типы в ядре; вкладки компилируются; golden зелёный.

---

## Phase 3: Шаг 1 — `ClientEditBlock` → `shared.tsx` (нулевой риск)

**Goal:** убрать тройную копию UI-компонента; типизировать пропсы. **Independent Test:** grep — одно определение; golden зелёный.

- [ ] T005 [US2] Вынести `ClientEditBlock` в `shared.tsx` (единственное определение), типизировать пропсы (`clientName: string`, `setClientName: (v:string)=>void`, `clientInn: string`, `setClientInn: (v:string)=>void`) вместо `any`; удалить eslint-disable-комментарий Фазы 2.
- [ ] T006 [US2] Удалить локальные определения `ClientEditBlock` в WholesaleTab.tsx:2205, ContractTab.tsx:1906, AgencyTab.tsx:166; импортировать из `shared.tsx`; сохранить оба вызова в каждой вкладке.
- [ ] T007 [US3] `npm run typecheck:strict` + `lint` + `test:golden` зелёные, снапшоты не тронуты. grep `ClientEditBlock = ` → одно определение. Коммит: `refactor(008): ClientEditBlock в shared.tsx, типизированные пропсы (шаг 1)`.

**Checkpoint:** ClientEditBlock единый; golden зелёный.

---

## Phase 4: Шаг 2 — примитивы → `calc.ts` (+юнит-тесты)

**Goal:** извлечь чистые примитивы дословно, покрыть тестами, заменить все копии. **Independent Test:** юнит-тесты примитивов зелёные; grep инлайн-копий пуст; golden зелёный.

- [ ] T008 [P] [US1] Реализовать в `src/calc.ts` примитивы дословно: `clampLoss(x)=x>=1?0.9999:x` (⚠️ односторонний — НЕ делать двусторонним, это Фаза 3); `metalPricePerGram(goldPrice,basePurity,rowPurity)`; `getBasePurity(priceType)`; `getNds(constData)=parseNum(...)||1.2`; `extractNumberFromCell(cell)`; `buildRowKey(metal,group)`.
- [ ] T009 [P] [US1] Юнит-тесты `tests/unit/calc.primitives.test.ts`: табличные края (`clampLoss`: 0, 0.5, 0.9999, 1, 1.5, отриц.; `getBasePurity`: 'Лом'/'Чистота'/иное; `getNds`: пусто→1.2, '1.15'→1.15; `buildRowKey`; `metalPricePerGram`).
- [ ] T010 [US2] Заменить копии `safeLoss` вызовом `clampLoss`: AgencyTab.tsx:496, 602, 737, 897; ContractTab.tsx:412. ⚠️ shared.tsx:1860 (`applyMassAction` Агента) — заменить тоже на `clampLoss`, но делитель НДС на строках 1858/1861 оставить **БЕЗ** fallback (см. T017/ловушка).
- [ ] T011 [US2] Заменить копии `metalPricePerGram` (AgencyTab.tsx:491, 514, 597, 879) и `getBasePurity` (AgencyTab.tsx:462, 877; ContractTab.tsx:390) вызовами ядра.
- [ ] T012 [US2] Заменить `getNds` **только там, где fallback уже есть** (Agency 465, Contract 389, Wholesale 559, shared 1385/1600/1751); НЕ добавлять fallback туда, где его нет (shared 1858/1861 Агент, Contract 544). Заменить 3 копии `extractNumberFromCell` (WholesaleTab:1043, ContractTab:849, AgencyTab:999) и `buildRowKey` (WholesaleTab:343, ContractTab:301, AgencyTab:371).
- [ ] T013 [US3] `npm test` (вкл. новые юнит-тесты) + `test:golden` зелёные, снапшоты не тронуты. grep `>= 1 \? 0.9999`, `(parsedGoldPrice / basePurity)` вне `calc.ts` — пусто. Коммит: `refactor(008): примитивы calc.ts + замена копий (шаг 2)`.

**Checkpoint:** примитивы в ядре, покрыты, копии убраны; golden зелёный.

---

## Phase 5: Шаг 3 — скоринг/цены/транши → `calc.ts`

**Goal:** дедуп scoringMap/pickTier/tranche; сохранить расходящиеся fallback на call-site. **Independent Test:** grep scoringMap-build вне ядра пуст; golden зелёный.

- [ ] T014 [P] [US1] Реализовать в `calc.ts`: `buildScoringMap(scoring, contractType)` (фильтр `Договор`, группировка, сортировка по `Сумма` DESC — дословно); `pickTier(sortedTiers, evalSum)` → `find(evalSum>=parseNum(Сумма))` **без** fallback (возвращает `undefined`); `buildTrancheSchedule(term, amount)` (цикл i=1..4, `Транш i Доля/Дни`, fallback amount@day0).
- [ ] T015 [P] [US1] Юнит-тесты `tests/unit/calc.scoring.test.ts`: `buildScoringMap` для 'ДКП'/'Подряд'/'Агентский'; `pickTier` — попадание в тир, ниже минимума (→undefined), пустой список; `buildTrancheSchedule` — с траншами и fallback.
- [ ] T016 [US2] Заменить 6 scoringMap-build-блоков вызовом `buildScoringMap`: WholesaleTab 485+832, ContractTab 376+671, AgencyTab 450+860 (обе зоны: dealCalculations + priceListTable).
- [ ] T017 [US2] ⚠️ ЛОВУШКА pickTier-fallback: заменить поиск тира на `pickTier(...)`, но **сохранить fallback дословно на каждом call-site**: Опт (WholesaleTab:578, 858) `?? groupScoring[last]`; Подряд(:446,:694)/Агент(:551) `limitTier = matched || last`; Агент priceListTable(:890) — **без** `??` (скидка 0 если не найден). НЕ унифицировать.
- [ ] T018 [US2] Заменить циклы траншей вызовом `buildTrancheSchedule`: WholesaleTab:760 (по деньгам), AgencyTab:751 (по граммам). ContractTab — без траншей, не трогать.
- [ ] T019 [US3] `npm test` + `test:golden` зелёные, снапшоты не тронуты. grep `s['Договор'] ===`, ручного `new Map<string, ScoringRow[]>` в `*Tab.tsx` — пусто (кроме вызовов). Коммит: `refactor(008): buildScoringMap/pickTier/buildTrancheSchedule + замена ≥6 копий (шаг 3)`.

**Checkpoint:** скоринг/транши в ядре; расходящиеся fallback сохранены; golden зелёный.

---

## Phase 6: Шаг 4 — `buildCalculatorRows(exportData, opts)` → `calc.ts`

**Goal:** объединить три `calculatorRows` через флаги. **Independent Test:** три вкладки зовут `buildCalculatorRows`; golden зелёный.

- [ ] T020 [P] [US1] Реализовать `buildCalculatorRows(exportData, {includeSilver, includeDiamonds, metalOrder, diamondsFirst})` в `calc.ts` — дословный перенос логики фильтрации/группировки/сортировки (Wholesale-вариант — суперсет с серебром/бриллиантами/diamondsFirst).
- [ ] T021 [P] [US1] Юнит-тест `tests/unit/calc.rows.test.ts` на фикстуре: Опт-опции (серебро+бриллианты, diamondsFirst) и Подряд/Агент-опции (без серебра/бриллиантов) дают ожидаемый порядок/состав строк.
- [ ] T022 [US2] Заменить `calculatorRows` useMemo во всех трёх вкладках вызовом `buildCalculatorRows(exportData, opts)`: WholesaleTab:320 (`{includeSilver:true,includeDiamonds:true,metalOrder:{'Золото 585':1,'Золото 375':2,'Серебро 925':3},diamondsFirst:true}`), ContractTab:275 и AgencyTab:345 (`{includeSilver:false,includeDiamonds:false,metalOrder:{'Золото 585':1,'Золото 375':2},diamondsFirst:false}`). `useMemo` сохраняется, тело делегирует.
- [ ] T023 [US3] `npm test` + `test:golden` зелёные, снапшоты не тронуты. Коммит: `refactor(008): buildCalculatorRows с флагами, замена 3 копий (шаг 4)`.

**Checkpoint:** calculatorRows единый; golden зелёный.

---

## Phase 7: Шаг 5 — три раздельные `computeXxxDeal` → `calc.ts`

**Goal:** вынести тела dealCalculations useMemo; useMemo делегирует. **Independent Test:** юнит-тесты computeXxxDeal на фикстуре зелёные; golden зелёный. ⚠️ НЕ сливать в один проход.

- [ ] T024 [US1][US2] `computeWholesaleDeal(input)` в `calc.ts` — дословный перенос тела WholesaleTab.tsx:466–690; вход = 10 deps useMemo; сохранить **двухпроходность**, **двойную корзину** all/diamonds, чтение `weightedAverages` (metalDeltas). ⚠️ per-tab evalSum (рубли+история) остаётся внутри функции.
- [ ] T025 [US2][US3] WholesaleTab useMemo dealCalculations → `return computeWholesaleDeal({...})` с тем же массивом deps. `npm test` + `test:golden` зелёные, снапшоты не тронуты.
- [ ] T026 [US1][US2] `computeContractDeal(input)` — дословный перенос ContractTab.tsx:366–522; revenue=work+metal, база в **граммах** (`totalEvalMass`), без промо; ⚠️ getNds с fallback (Contract 389) — сохранить; per-tab weighting внутри.
- [ ] T027 [US2][US3] ContractTab useMemo → `return computeContractDeal({...})`. `npm test` + `test:golden` зелёные, снапшоты не тронуты.
- [ ] T028 [US1][US2] `computeAgencyDeal(input)` — дословный перенос AgencyTab.tsx:434–670; ⚠️ сохранить **двойную итерацию rawRows** (Pass1+Pass2 с per-share взвешиванием — уникально Agency), goldPrice из стора (не constData), базу eval в рублях без истории.
- [ ] T029 [US2][US3] AgencyTab useMemo → `return computeAgencyDeal({...})`. `npm test` + `test:golden` зелёные, снапшоты не тронуты.
- [ ] T030 [P] [US1] Юнит-тесты `tests/unit/calc.deals.test.ts`: `computeWholesaleDeal`/`computeContractDeal`/`computeAgencyDeal` на пиновой фикстуре `api-snapshot-2026-07-13.json` (сценарии S1–S4) — проверяют ключевые поля результата (sumDeal/revenue/margin/discount).
- [ ] T031 [US3] Коммит(ы) по-вкладочно (T025/T027/T029 можно тремя коммитами): `refactor(008): computeWholesaleDeal|Contract|Agency, useMemo делегирует (шаг 5)`.

**Checkpoint:** ядро расчёта вынесено, три раздельные функции; golden зелёный бит-в-бит.

---

## Phase 8: Шаг 6 — обратные формулы → `calc.ts`; редьюсеры делегируют

**Goal:** вынести арифметику из zustand-редьюсеров; стор владеет set()/историей. **Independent Test:** reverse-margin golden зелёный; grep формул в редьюсерах пуст.

- [ ] T032 [US1] Реализовать в `calc.ts`: `discountForTargetMargin(...)` (варианты per-store: Опт shared:1400–1407, Подряд:1615–1629 — **две** формулы margin с/без `marginWithMetal`, Агент:1855–1866); `discountForTargetPrice(...)` (Опт:1395, Подряд:1613, Агент:1853); `calculateGoldPrice(constData, type)` (перенос shared:1748–1755, `constData` аргументом).
- [ ] T033 [US2] ⚠️ ЛОВУШКА Агент НДС: в `computeAgencyDeal`-обратной ветке делитель НДС передавать **БЕЗ** fallback (сырой `parseNum(constData['НДС Россия'])`, как shared.tsx:1858/1861) — воспроизвести баг дословно. Опт/Подряд — с `getNds`. Добавить комментарий-TODO `agency-nds-no-fallback → Фаза 3`.
- [ ] T034 [US2] Переписать `applyMassAction` трёх сторов (shared:1380–1421, 1595–1642, 1836–1879) на вызовы `calc.discountForTargetMargin/Price`; `set()`/история/фильтр строк — остаются в сторе. `calculateGoldPrice` (setPriceType/resetDeal/resetFilters useAgencyStore) → вызов `calc.calculateGoldPrice(useApiStore.getState().const.parsed, type)` (чтение getState в обёртке).
- [ ] T035 [P] [US1] Юнит-тесты `tests/unit/calc.reverse.test.ts`: `discountForTargetMargin` (target=0 no-op-граница, target=0.99, обе формулы Подряда), `discountForTargetPrice`, `calculateGoldPrice`; в т.ч. кейс деления Агента без fallback.
- [ ] T036 [US3] `npm test` + `test:golden` зелёные (особо `tests/golden/reverse-margin.test.tsx`), снапшоты не тронуты. Коммит: `refactor(008): обратные формулы + calculateGoldPrice в calc.ts, редьюсеры делегируют (шаг 6)`.

**Checkpoint:** обратные формулы в ядре; редьюсеры — тонкие обёртки; golden зелёный.

---

## Phase 9: Polish & Гейты (DoD)

- [ ] T037 [US1] grep чистоты `src/calc.ts`: нет `from 'react'`/`zustand`/`document.`/`window.`/`useApiStore`/`getState(` (кроме `import type` из `./shared`). Приложить вывод к трассе.
- [ ] T038 [US2] grep устранения дублей: scoringMap-build, `>= 1 ? 0.9999`, ручные `calculatorRows`, циклы траншей, обратные формулы больше не встречаются в `*Tab.tsx`/`shared.tsx` (только вызовы `calc.*`). Приложить вывод.
- [ ] T039 [US3] Полный прогон гейтов: `npm run typecheck:strict`, `npm run lint`, `npm test`, `npm run test:golden` — все exit 0; `git diff tests/golden/__snapshots__/` ПУСТ.
- [ ] T040 Обновить статус Фазы 2 в `docs/refactoring-roadmap.md` (◀ ТЕКУЩАЯ → ✅ ЗАКРЫТА с датой/коммитами) — после зелёных гейтов.
- [ ] T041 `/speckit-analyze` (согласованность spec↔plan↔tasks) — устранить расхождения при наличии.
- [ ] T042 `/speckit-verify` (formula-verifier): трасса REQ→код→проверка на КАЖДЫЙ перенос (примитивы, scoring, computeXxxDeal, обратные формулы); подтвердить сохранение разошедшихся копий.
- [ ] T043 `/speckit-review` (code-reviewer) на суммарном diff; закрыть must-fix.

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (типы, BLOCKS)** → **Phases 3–8 строго последовательно** (шаги 1→6: safe→risky; golden после каждого). **Phase 9** — после 3–8.
- Внутри шага: реализация в `calc.ts` (+тесты) [P] → замена копий → гейт+коммит.
- Шаг 5 (computeXxxDeal) — только после шагов 2–3 (примитивы/скоринг готовы).
- Шаг 6 — после шага 5 (computeAgencyDeal определяет форму НДС-делителя Агента).

## Parallel Opportunities

- T008+T009 (реализация примитивов + тесты) [P]; T014+T015; T020+T021; T030; T035 — реализация ядра и её юнит-тесты пишутся параллельно, ДО замены копий.
- Замены копий внутри одного шага — последовательны (общие файлы вкладок).

## Notes

- **US3 (поведение) — в каждой задаче:** golden зелёный + пустой diff снапшотов. Красный = STOP.
- **Ловушки (НЕ унифицировать):** T033 (Агент НДС без fallback), T017 (pickTier fallback на call-site), T024/T026/T028 (per-tab evalSum/weighting, уникальные проходы).
- Коммит по каждому шагу (маленький diff для code-reviewer, лёгкий откат).
- Форк-контур `origin/main`; в upstream не уходит (не смена версии).
