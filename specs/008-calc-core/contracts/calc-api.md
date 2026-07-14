# Контракт публичного API `src/calc.ts`

Публичные экспорты чистого ядра. Сигнатуры фиксируют **границы извлечения**, а не новую логику:
тело каждой функции — дословный перенос текущего кода (см. [../research.md](../research.md),
`phase-2-extraction-map`). Числовое поведение === текущему (golden-master — контракт).

> Псевдо-TS: точные имена полней/дженериков уточняются при реализации, но форма входа/выхода
> обязана совпадать с текущими `useMemo`/редьюсерами.

## Типы (перенос из вкладок)

```ts
export interface CalcResult { /* из WholesaleTab.tsx:93, без изменений полей */ }
export interface ContractCalcResult { /* из ContractTab.tsx:93 */ }
export interface AgencyCalcResult { /* из AgencyTab.tsx:90 */ }
export interface CalculatorRowData { /* форма строки калькулятора */ }
```

## Примитивы (шаг 2)

```ts
export function clampLoss(x: number): number;                 // x >= 1 ? 0.9999 : x  (односторонний)
export function metalPricePerGram(goldPrice: number, basePurity: number, rowPurity: number): number;
export function getBasePurity(priceType: string): number;      // 'Лом' ? 585 : 999.9
export function getNds(constData: ConstDict): number;          // parseNum(НДС) || 1.2  (только где fallback есть)
export function extractNumberFromCell(cell: ExcelCellLike | undefined): number;
export function buildRowKey(metal: string, group: string): string;   // `${metal}_${group}`
```

## Скоринг / цены / транши (шаг 3)

```ts
export function buildScoringMap(scoring: ScoringRow[], contractType: 'ДКП' | 'Подряд' | 'Агентский'): Map<string, ScoringRow[]>;
export function pickTier(sortedTiers: ScoringRow[], evalSum: number): ScoringRow | undefined;   // fallback — на call-site
export function buildTrancheSchedule(term: TermsRow | undefined, amount: number): Map<number, number>;
```

## Строки калькулятора (шаг 4)

```ts
export interface BuildCalculatorRowsOpts {
  includeSilver: boolean;
  includeDiamonds: boolean;
  metalOrder: Record<string, number>;
  diamondsFirst: boolean;
}
export function buildCalculatorRows(exportData: ExportRow[], opts: BuildCalculatorRowsOpts): CalculatorRowData[];
```

## Расчёт сделки (шаг 5) — три раздельные чистые функции

```ts
export function computeWholesaleDeal(input: {
  calculatorRows: CalculatorRowData[];
  currentInputs: Record<string, RowInputState>;
  weightedAverages: Record<string, WeightedAverage>;
  terms: TermsRow[]; scoring: ScoringRow[]; constData: ConstDict;
  globalPaymentTerm: string;
  totalShipment: string; totalShipmentDiamonds: string;
  isPromoMode: boolean;
}): Record<string, CalcResult>;

export function computeContractDeal(input: {
  calculatorRows: CalculatorRowData[];
  currentInputs: Record<string, ContractRowInputState>;
  weightedAverages: Record<string, WeightedAverageContract>;
  scoring: ScoringRow[]; constData: ConstDict;
  historyMass: string; priceType: string; marginWithMetal: boolean;
}): Record<string, ContractCalcResult>;

export function computeAgencyDeal(input: {
  calculatorRows: CalculatorRowData[];
  currentInputs: Record<string, AgencyRowInputState>;
  weightedAverages: Record<string, WeightedAverageAgency>;
  scoring: ScoringRow[]; constData: ConstDict;
  priceType: string; goldPrice: string; activeGlobalTerm: string; terms: TermsRow[];
}): Record<string, AgencyCalcResult>;
```

Вход каждой функции === массив deps соответствующего `useMemo` (WholesaleTab:679–690,
ContractTab:513–522, AgencyTab:660–670). `useMemo` → `return computeXxxDeal({...})`.

## Обратные формулы (шаг 6)

```ts
// Опт/Подряд: НДС c fallback (getNds). Агент: делитель НДС БЕЗ fallback — дословно (баг → Фаза 3).
export function discountForTargetMargin(args: /* per-store поля: cost, revenue-база, nds, markup, ... */): number;
export function discountForTargetPrice(args: /* targetPrice, basePrice/avgWorkPrice, markup */): number;
export function calculateGoldPrice(constData: ConstDict, type: 'Лом' | 'Чистота'): number;
```

Редьюсеры `applyMassAction`/сеттеры вызывают эти функции; **`set()`/история/чтение `getState()`
остаются в сторе** (обёртка). Подряд `discountForTargetMargin` имеет два варианта (`marginWithMetal`
true/false) — сохранить оба.

## Инварианты контракта

- Ни один экспорт не импортирует React/zustand/DOM (grep-проверка).
- Тела — дословный перенос; расхождения между вкладками сохранены (не унифицированы).
- Все ≥6 вхождений scoringMap, safeLoss (6), calculatorRows (3), tranche, обратных формул заменены
  вызовами этих экспортов.
