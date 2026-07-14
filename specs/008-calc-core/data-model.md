# Data Model: расчётное ядро `src/calc.ts` (Фаза 2)

Это рефактор без изменения данных: формы входа/выхода **те же**, что сейчас читают/возвращают
`useMemo` и редьюсеры. Здесь фиксируется, какие типы переезжают в `calc.ts` и какие сигнатуры
ядро экспортирует. Полный контракт сигнатур — [contracts/calc-api.md](contracts/calc-api.md).

## Типы, переносимые в `calc.ts` (из вкладок)

| Тип | Откуда | Примечание |
|---|---|---|
| `CalcResult` | WholesaleTab.tsx:93 | результат строки Опт; вкладка импортирует из `calc.ts` |
| `ContractCalcResult` | ContractTab.tsx:93 | результат строки Подряд |
| `AgencyCalcResult` | AgencyTab.tsx:90 | результат строки Агент |
| `CalculatorRowData` | вкладки | форма строки калькулятора (вход `buildCalculatorRows`) |

`TableRowData`/`ContractTableRowData` и т.п. (композиты `CalculatorRowData & { calc }`) остаются во
вкладках, но ссылаются на перенесённые типы из `calc.ts`.

## Типы, переиспользуемые из `shared.tsx` (не переносятся)

`ExportRow`, `TermsRow`, `ScoringRow`, `MetalRow`, `ConstDict`, `ApiDataSnapshot`, `RowInputState`,
`ContractRowInputState`, `AgencyRowInputState`, `TotalMetrics`. `calc.ts` **импортирует их из
`shared.tsx`** (чистые интерфейсы/типы — импорт типов не нарушает чистоту: нет рантайм-зависимости
от React/zustand; при необходимости — `import type`).

> Инвариант чистоты: `calc.ts` может делать `import type { ... } from './shared'` (только типы) и
> импортировать **чистые** рантайм-хелперы (`parseNum`, `parsePercent`, `parseUserInputPercent`),
> которые уже живут в `shared.tsx` и не тянут React. Если это создаёт цикл/загрязнение — чистые
> парсеры дублируются/переносятся в `calc.ts`. Решение фиксируется в реализации; grep-проверка
> «нет `from 'react'`/`zustand`/DOM» — обязательна.

## Сущности расчёта (перенос поведения без изменений)

### Примитивы (шаг 2)

- `clampLoss(x): number` — `x >= 1 ? 0.9999 : x` (односторонний, дословно; двусторонний — Фаза 3).
- `metalPricePerGram(goldPrice, basePurity, rowPurity): number` — `(goldPrice / basePurity) * rowPurity`.
- `getBasePurity(priceType): number` — `priceType === 'Лом' ? 585 : 999.9`.
- `getNds(constData): number` — `parseNum(constData['НДС Россия']) || 1.2` (применять только где fallback уже есть).
- `extractNumberFromCell(cell): number` — читает `result` формульной ячейки → `parseNum`.
- `buildRowKey(metal, group): string` — `` `${metal}_${group}` ``.

### Скоринг / цены / транши (шаг 3)

- `buildScoringMap(scoring, contractType): Map<string, ScoringRow[]>` — фильтр `Договор ===
  contractType`, группировка по `АналитическаяГруппа||Группа`, сортировка по `Сумма` DESC.
- `pickTier(sortedTiers, evalSum): ScoringRow | undefined` — `find(evalSum >= parseNum(Сумма))`;
  **fallback остаётся на call-site**.
- `buildTrancheSchedule(term, amount): Map<number, number>` — цикл `i=1..4`
  `Транш i Доля`/`Транш i Дни`; fallback — весь `amount` на день 0.
- `computeEvalSum` / `buildWeightedPriceMap` — **не** cross-tab; живут внутри `computeXxxDeal`
  (различаются рубли/граммы/поля — см. research Decision 3).

### `buildCalculatorRows` (шаг 4)

`buildCalculatorRows(exportData, opts): CalculatorRowData[]`, где
`opts = { includeSilver, includeDiamonds, metalOrder, diamondsFirst }`.
- Опт: `includeSilver=true`, `includeDiamonds=true`, `metalOrder={585:1,375:2,Серебро925:3}`, `diamondsFirst=true`.
- Подряд/Агент: `includeSilver=false`, `includeDiamonds=false`, `metalOrder={585:1,375:2}`, `diamondsFirst=false`.

### Compute-функции сделок (шаг 5) — три раздельные

Вход = текущие deps `useMemo` (см. research Decision 4); выход = `Record<string, XxxCalcResult>`.
Сохранить: двухпроходность Agency (двойная итерация `rawRows`), двойную корзину/`metalDeltas` Опта,
глобальное vs построчное условие оплаты. НЕ сливать в один проход.

### Обратные формулы (шаг 6)

- `discountForTargetMargin(...)`, `discountForTargetPrice(...)` — чистые; варианты per-store
  (Подряд: 2 формулы margin; Агент: делитель НДС без fallback — дословно).
- `calculateGoldPrice(constData, type): number` — чистая; `constData` аргументом (чтение
  `getState()` остаётся в обёртке).

## Инварианты (что обязано сохраниться)

- Числовой выход ядра === текущий выход `useMemo`/редьюсеров бит-в-бит (golden-master — контракт).
- Разошедшиеся копии сохранены дословно (Агент НДС, pickTier-fallback, клэмпы) — Фаза 3.
- `calc.ts` не импортирует React/zustand/DOM.
- `useMemo` остаётся (Принцип I) и лишь делегирует; стор владеет `set()`/историей.
