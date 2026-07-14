# Research: вынос чистого расчётного ядра `src/calc.ts` (Фаза 2)

Стек зафиксирован ранее (React 18 + TS strict + Zustand + Vitest + golden-master Фазы 1) — новых
технологических неизвестных нет. Исследование здесь — **о безопасной механике извлечения**: что
дублируется идентично (можно дедуплицировать), а что расходится намеренно (дедуп изменил бы числа →
golden покраснеет). Основано на построчной разведке кода 2026-07-14 (см. память
`phase-2-extraction-map`).

## Decision 1 — размещение ядра: новый файл `src/calc.ts`

- **Decision**: чистый плоский TS-модуль `src/calc.ts`, без импортов React/zustand/DOM.
- **Rationale**: REQ-2.1 требует чистоты и тестируемости; `shared.tsx` уже тянет React/zustand.
- **Alternatives**: расширять `shared.tsx` — отклонено (нечисто). Полный разбор — [ADR-001](adr-001-calc-core-flat-module.md).

## Decision 2 — что дедуплицируется БЕЗОПАСНО (идентичные копии)

| Артефакт | Копии (файл:строки) | Форма извлечения |
|---|---|---|
| `ClientEditBlock` | WholesaleTab:2205, ContractTab:1906, AgencyTab:166 (байт-в-байт) | → `shared.tsx`, типизировать пропсы (шаг 1) |
| `buildScoringMap` | 6×: {Wholesale 485,832}, {Contract 376,671}, {Agency 450,860} — различие только фильтр `Договор` | `buildScoringMap(scoring, contractType)` (шаг 3) |
| `buildTrancheSchedule` | Wholesale 760 (деньги), Agency 751 (граммы); Contract траншей нет | `buildTrancheSchedule(term, amount)` — сумма как параметр (шаг 3) |
| `clampLoss`/`safeLoss` | Agency 496/602/737/897, Contract 412, shared 1860 — все `x>=1?0.9999:x` | `clampLoss(x)` дословно односторонний (шаг 2) |
| `metalPricePerGram` | Agency 491/514/597/879 `(goldPrice/basePurity)*rowPurity` | `metalPricePerGram(goldPrice, basePurity, rowPurity)` (шаг 2) |
| `getBasePurity` | Agency 462/877, Contract 390 — `priceType==='Лом'?585:999.9` | `getBasePurity(priceType)` (шаг 2) |
| `getNds` | с fallback: Agency 465, Contract 389, Wholesale 559, shared 1385/1600/1751 | `getNds(constData)` = `parseNum(...)||1.2` — **только там, где fallback уже есть** (шаг 2) |
| `extractNumberFromCell` | WholesaleTab 1043, ContractTab 849, AgencyTab 999 (идентичное тело) | `extractNumberFromCell(cell)` (шаг 2) |
| `buildRowKey` | WholesaleTab 343, ContractTab 301, AgencyTab 371 — `` `${metal}_${group}` `` | `buildRowKey(metal, group)` (шаг 2) |
| `calculatorRows` | WholesaleTab 320, ContractTab 275, AgencyTab 345 | `buildCalculatorRows(exportData, opts)` с флагами (шаг 4) |

`pickTier` — **частичный дедуп**: общий поисковый паттерн
`tiers.find(s => evalSum >= parseNum(s['Сумма']))` извлекается как
`pickTier(sortedTiers, evalSum) → ScoringRow | undefined`; **fallback остаётся на call-site** (см. Decision 3).

## Decision 3 — что НЕ унифицируется (намеренно разошедшиеся копии)

Механическая «замена всех копий» здесь изменила бы числа. Извлекаем **текущее поведение дословно**;
починка — Фаза 3. При красном golden — STOP и разбор, НЕ обновление снапшота.

1. **Агентский НДС без fallback** (`shared.tsx:1858` и `:1861`, `applyMassAction` useAgencyStore):
   делит на `parseNum(constData['НДС Россия'])` **без** `||1.2` и без guard `>0`. Опт (1385) и
   Подряд (1600) — с `||1.2`. → В обёртке Агента вызвать вариант **без** fallback (передавать сырой
   делитель), у Опта/Подряда — `getNds(constData)`. Баг `agency-nds-no-fallback` → Фаза 3.
2. **`pickTier`-fallback различается**: Опт (WholesaleTab:578) `?? groupScoring[last]` (всегда
   находит); Подряд(:446)/Агент(:551) отделяют `limitTier = matchedTier || groupScoring[last]`
   (разделяют тир-для-скидки и тир-для-маржи); Агент priceListTable(:890) — **без** `??` (если тир
   не найден, скидка = 0). → `pickTier` возвращает `undefined`, каждый call-site оставляет свой
   fallback дословно.
3. **`computeEvalSum` различается принципиально**: Опт — рубли + история, **два кармана** (общий +
   бриллианты); Подряд — граммы (`totalEvalMass`); Агент — рубли без истории. → НЕ делать одной
   shared-функцией. База eval живёт **внутри** каждого `computeXxxDeal`.
4. **`buildWeightedPriceMap`/`weightedAverages` различается по полям**: Опт взвешивает
   `avgCC`/`avgPrice` (+ `metalDeltas`, спец-логика бриллиантов); Подряд —
   `avgWorkPrice`/`avgCC`/`avgLossLom`/`avgLossChistota`; Агент —
   `avgWorkPrice`/`avgCC`/`avgLossCC`/`avgLossClient`. → взвешивание живёт внутри каждого
   `computeXxxDeal` (или per-tab хелпер), не cross-tab.
5. **Уникальные проходы** (architecture-review §4): двухпроходность Agency с двойной итерацией
   `rawRows` и per-share взвешиванием; двойная корзина + `metalDeltas` Опта; глобальное vs
   построчное условие оплаты (`dominantTermData`). → три **раздельные** `computeXxxDeal`, НЕ единый
   параметризованный проход.
6. **Клэмп скидки** (`Math.max(0, …)` в Подряде/Агенте vs его отсутствие в Опте; ручной ввод не
   ограничен сверху): сохранить как есть — унификация к `Math.min(x,1)` это Фаза 3 (решение №1).

## Decision 4 — контракт `computeXxxDeal`: вход = текущие deps `useMemo`

Каждый `useMemo` dealCalculations читает фиксированный набор замыканий (== его массив deps). Ядро
принимает их одним объектом-аргументом и возвращает то же, что сейчас:

- `computeWholesaleDeal({ calculatorRows, currentInputs, weightedAverages, terms, scoring, constData, globalPaymentTerm, totalShipment, totalShipmentDiamonds, isPromoMode })` → `Record<string, CalcResult>` (WholesaleTab.tsx:466–690).
- `computeContractDeal({ calculatorRows, currentInputs, weightedAverages, scoring, constData, historyMass, priceType, marginWithMetal })` → `Record<string, ContractCalcResult>` (ContractTab.tsx:366–522).
- `computeAgencyDeal({ calculatorRows, currentInputs, weightedAverages, scoring, constData, priceType, goldPrice, activeGlobalTerm, terms })` → `Record<string, AgencyCalcResult>` (AgencyTab.tsx:434–670).

`useMemo` в каждой вкладке становится `return computeXxxDeal({...})` с тем же массивом deps.
Типы `CalcResult`/`ContractCalcResult`/`AgencyCalcResult` переносятся из вкладок в `calc.ts` и
ре-экспортируются (или импортируются вкладками из `calc.ts`), чтобы `TableRowData` и т.п. не сломались.

## Decision 5 — обратные формулы и `calculateGoldPrice` (шаг 6)

- `discountForTargetMargin` / `discountForTargetPrice` — извлечь арифметику из `applyMassAction`
  трёх сторов (shared.tsx 1380–1421, 1595–1642, 1836–1879). Ветки `discount`/`price`/`margin`
  различаются (Подряд имеет 2 формулы margin с/без `marginWithMetal`; Агент — без fallback НДС).
  Ядро экспортирует чистые функции; **редьюсер по-прежнему владеет** `set()`/историей и лишь зовёт `calc.*`.
- `calculateGoldPrice` (shared.tsx:1748–1755) читает `useApiStore.getState()` — crossstore. Ядро
  получает `constData` **аргументом** (чистота); чтение `getState()` остаётся в обёртке-редьюсере.

## Decision 6 — порядок и защита

- Порядок 1→6 (безопасное→рискованное); шаги 2–4 можно варьировать; шаг 5 — после примитивов/скоринга.
- Каждый шаг — отдельный коммит; golden зелёный ПОСЛЕ каждого. Хук `posttool-check` гоняет
  `test:golden` на правку расчётных файлов автоматически.
- DoD: golden бит-в-бит (diff `tests/golden/__snapshots__/` пуст); grep чистоты `calc.ts`; grep
  «нет дублей»; новые юнит-тесты; `typecheck:strict`/`lint`/`npm test` зелёные.
