/**
 * @file calc.ts
 * @summary Чистое расчётное ядро калькулятора оптовых сделок (единый источник истины формул).
 *
 * ЧИСТЫЙ МОДУЛЬ (ADR-001, фича 008-calc-core, Фаза 2 рефакторинга):
 * - НЕ импортирует React / zustand / DOM (`window`/`document`). Только `import type` из ./shared
 *   (интерфейсы) и чистые функции. Проверяется grep-ом (DoD REQ-2.1).
 * - Поведение формул — бит-в-бит как в исходных useMemo/редьюсерах (контракт: golden-master Фазы 1).
 *   Разошедшиеся копии сохранены дословно (Агентский НДС без fallback, односторонний clampLoss,
 *   pickTier-fallback на call-site) — их починка вне объёма (Фаза 3).
 *
 * Направление зависимостей: shared.tsx → calc.ts (runtime); calc.ts → shared.tsx (только типы).
 */

import type {
  ExportRow,
  RowInputState,
  ContractRowInputState,
  AgencyRowInputState,
} from './shared';

// ==========================================
// 0. РЕЗУЛЬТАТ-ТИПЫ (перенесены из вкладок; вкладки импортируют их отсюда)
// ==========================================

/** Строка калькулятора — идентична во всех трёх вкладках (Опт/Подряд/Агент). */
export interface CalculatorRowData {
  id: string;
  metal: string;
  groupName: string;
  analyticalGroupName: string;
  rawRows: ExportRow[];
}

export interface WeightedAverage {
  avgCC: number;
  avgPrice: number;
}

export interface ContractWeightedAverage {
  avgWorkPrice: number;
  avgCC: number;
  avgLossLom: number;
  avgLossChistota: number;
}

export interface AgencyWeightedAverage {
  avgWorkPrice: number;
  avgCC: number;
  avgLossCC: number;
  avgLossClient: number;
}

/** Результат строки — Опт (перенос из WholesaleTab.tsx). */
export interface CalcResult {
  input: RowInputState;
  isActive: boolean;
  massDeal: number;
  avgs: WeightedAverage;
  markupPrice: number;
  markupCC: number;
  sumDeal: number;
  ccDeal: number;
  revenue: number;
  margin: number;
  profitability: number;
  finalDiscount: number;
  scoringDiscount: number;
  localLimitMargin: number;
  virtualSumDeal: number;
  virtualRevenue: number;
  virtualRowMargin: number;
  virtualProfitability: number;
  scoringBase: number;
  isPromoApplied: boolean;
  netProfitabilityRow: number;
}

/** Результат строки — Подряд (перенос из ContractTab.tsx). */
export interface ContractCalcResult {
  input: ContractRowInputState;
  isActive: boolean;
  massDeal: number;
  avgs: ContractWeightedAverage;
  baseMetal: number;
  lossClient: number;
  sumDeal: number;
  ccDeal: number;
  revenue: number;
  cost: number;
  margin: number;
  profitability: number;
  profitabilityWithMetal: number;
  finalDiscount: number;
  scoringDiscount: number;
  localLimitMargin: number;
  virtualProfitability: number;
  equivalentMetalMass: number;
}

/** Результат строки — Агент (перенос из AgencyTab.tsx). */
export interface AgencyCalcResult {
  input: AgencyRowInputState;
  isActive: boolean;
  massDeal: number;
  avgs: AgencyWeightedAverage;
  metalPrice: number;
  lossClient: number;
  markupPrice: number;
  workSum: number;
  workSumWithMarkup: number;
  sumDeal: number;
  cost: number;
  revenue: number;
  margin: number;
  profitability: number;
  finalDiscount: number;
  scoringDiscount: number;
  localLimitMargin: number;
  virtualRevenue: number;
  virtualRowMargin: number;
  virtualProfitability: number;
  equivalentMetalMass: number;
}

// ==========================================
// 1. PURE PARSERS (перенесены из shared.tsx §11; shared ре-экспортирует их отсюда)
// ==========================================

export function parseNum(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val;
  const str = String(val).replace(/\s/g, '').replace(',', '.');
  const num = parseFloat(str);
  return Number.isNaN(num) ? 0 : num;
}

export function parsePercent(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val > 1 ? val / 100 : val;
  const str = String(val).replace(/\s/g, '').replace(',', '.');
  const num = parseFloat(str);
  if (Number.isNaN(num)) return 0;

  return str.includes('%') || num > 1 ? num / 100 : num;
}

export function parseUserInputPercent(val: unknown): number {
  if (val === undefined || val === null || val === '') return 0;
  const str = String(val).replace(/,/g, '.').replace(/[^\d.-]/g, '');
  const num = parseFloat(str);
  return Number.isNaN(num) ? 0 : num / 100;
}
