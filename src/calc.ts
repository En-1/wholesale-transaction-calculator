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
  ScoringRow,
  TermsRow,
  ConstDict,
  DealGrouping,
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

export function isNotZeroGroup(val: unknown): boolean {
  if (val === undefined || val === null) return false;
  const s = String(val).trim().replace(',', '.');
  if (s === '') return false;
  if (s === '0' || s === '0.0' || s === '-') return false;
  const n = parseFloat(s);
  if (!Number.isNaN(n) && n === 0) return false;
  return true;
}

// ==========================================
// 2. ЧИСТЫЕ ПРИМИТИВЫ РАСЧЁТА (перенос дословно; поведение — как в исходных копиях)
// ==========================================

/**
 * Клэмп потерь. ⚠️ ОДНОСТОРОННИЙ (только верхняя граница), как во всех 6 копиях `safeLoss`
 * (AgencyTab/ContractTab/shared). Двусторонний клэмп [0, 0.9999] — Фаза 3 (safeloss-one-sided-clamp).
 * НЕ «улучшать» здесь: golden покраснеет.
 */
export function clampLoss(x: number): number {
  return x >= 1 ? 0.9999 : x;
}

/** Цена металла за грамм: `(цена золота / базовая проба) * проба строки`. */
export function metalPricePerGram(goldPrice: number, basePurity: number, rowPurity: number): number {
  return (goldPrice / basePurity) * rowPurity;
}

/** Базовая проба по типу цены: 'Лом' → 585, иначе (Чистота) → 999.9. */
export function getBasePurity(priceType: string): number {
  return priceType === 'Лом' ? 585 : 999.9;
}

/**
 * Коэффициент НДС из справочника с фолбэком `|| 1.2`. Применять ТОЛЬКО там, где фолбэк уже есть
 * (Опт/Подряд/Wholesale, все три `applyMassAction` кроме Агента). Агентский `applyMassAction`
 * делит БЕЗ фолбэка (баг agency-nds-no-fallback → Фаза 3) — там getNds НЕ использовать.
 */
export function getNds(constData: ConstDict): number {
  return parseNum(constData['НДС Россия']) || 1.2;
}

/** Минимальная форма ячейки таблицы (без зависимости от exceljs) для extractNumberFromCell. */
export type NumericCellLike = { value: unknown } | null | undefined;

/**
 * Извлечь число из ячейки импортируемого XLSX: разворачивает формульную ячейку (`{ result }`),
 * ошибочную (`{ error }`) → 0, иначе `parseNum`. Перенос трёх идентичных копий из handleFileUpload.
 */
export function extractNumberFromCell(cell: NumericCellLike): number {
  if (!cell || cell.value === null || cell.value === undefined) return 0;

  let rawValue: unknown = cell.value;

  if (typeof rawValue === 'object' && rawValue !== null && 'result' in rawValue) {
    rawValue = (rawValue as { result?: unknown }).result ?? 0;
  }

  if (typeof rawValue === 'object' && rawValue !== null && 'error' in rawValue) {
    return 0;
  }

  return parseNum(rawValue);
}

/** Ключ строки калькулятора: `` `${metal}_${group}` `` (metal = «Металл Проба»). */
export function buildRowKey(metal: string, group: string): string {
  return `${metal}_${group}`;
}

// ==========================================
// 3. СКОРИНГ / ТРАНШИ (дедуп ≥6 копий; расходящийся fallback pickTier — на call-site)
// ==========================================

/**
 * Карта скоринга по аналитической группе для заданного типа договора. Дословный перенос
 * 6 идентичных блоков (dealCalculations + priceListTable × 3 вкладки); различие — только
 * `contractType` ('ДКП'/'Подряд'/'Агентский'). Группа = `АналитическаяГруппа || Группа`;
 * внутри группы — сортировка по `Сумма` DESC.
 */
export function buildScoringMap(
  scoring: ScoringRow[],
  contractType: 'ДКП' | 'Подряд' | 'Агентский',
): Map<string, ScoringRow[]> {
  const scoringMap = new Map<string, ScoringRow[]>();
  scoring.forEach(s => {
    if (s['Договор'] === contractType) {
      const group = s['АналитическаяГруппа'] || s['Группа'];
      if (group) {
        if (!scoringMap.has(group)) scoringMap.set(group, []);
        scoringMap.get(group)!.push(s);
      }
    }
  });
  scoringMap.forEach(arr => arr.sort((a, b) => parseNum(b['Сумма']) - parseNum(a['Сумма'])));
  return scoringMap;
}

/**
 * Подбор тарифа: первый тир (в отсортированном по `Сумма` DESC списке), чью границу `Сумма`
 * достигает `evalValue`. Возвращает `undefined`, если ни один не подходит. ⚠️ Fallback
 * (`?? последний тир` / `limitTier` / отсутствие) РАЗЛИЧАЕТСЯ по вкладкам — остаётся на
 * call-site дословно (не унифицировать здесь: golden покраснеет).
 */
export function pickTier(sortedTiers: ScoringRow[], evalValue: number): ScoringRow | undefined {
  return sortedTiers.find((s: ScoringRow) => evalValue >= parseNum(s['Сумма']));
}

/**
 * График траншей для ОДНОЙ строки: карта `{дни → сумма}`. Цикл `i=1..4` по
 * `Транш i Доля`/`Транш i Дни`; при отсутствии активных траншей — весь `amount` на день 0.
 * `amount` — деньги (Опт) или граммы металла (Агент). Вызывающий мержит в общий аккумулятор.
 */
export function buildTrancheSchedule(term: TermsRow | undefined, amount: number): Map<number, number> {
  const schedule = new Map<number, number>();
  let hasTranches = false;

  if (term) {
    for (let i = 1; i <= 4; i++) {
      const shareStr = term[`Транш ${i} Доля` as keyof TermsRow];
      const daysStr = term[`Транш ${i} Дни` as keyof TermsRow];
      if (shareStr) {
        const share = parsePercent(shareStr);
        const days = parseNum(daysStr);
        if (share > 0) {
          hasTranches = true;
          const amt = amount * share;
          schedule.set(days, (schedule.get(days) || 0) + amt);
        }
      }
    }
  }

  if (!hasTranches) {
    schedule.set(0, (schedule.get(0) || 0) + amount);
  }

  return schedule;
}

// ==========================================
// 4. СТРОКИ КАЛЬКУЛЯТОРА (дедуп 3 копий через флаги)
// ==========================================

export interface BuildCalculatorRowsOpts {
  /** Выбранные металлы (фильтр по «Металл Проба» или «Металл»). */
  selectedMetals: string[];
  /** Текущая группировка (определяет ключ группы). */
  grouping: DealGrouping;
  /** Включать серебро (Опт=true; Подряд/Агент=false → отфильтровать серебро). */
  includeSilver: boolean;
  /** Включать бриллианты (Опт=true; Подряд/Агент=false → отфильтровать «Бриллианты»). */
  includeDiamonds: boolean;
  /** Порядок металлов в сортировке. */
  metalOrder: Record<string, number>;
  /** Ставить «Бриллианты» первыми внутри металла (только Опт). */
  diamondsFirst: boolean;
}

/**
 * Построение строк калькулятора из выгрузки. Дедуп трёх копий (`calculatorrows-triplicated-identical`):
 * Опт — суперсет (серебро+бриллианты, diamondsFirst); Подряд/Агент — без серебра/бриллиантов, без
 * diamondsFirst. Различия вынесены в флаги; логика фильтра/группировки/сортировки — дословный перенос.
 */
export function buildCalculatorRows(
  exportData: ExportRow[],
  opts: BuildCalculatorRowsOpts,
): CalculatorRowData[] {
  const { selectedMetals, grouping, includeSilver, includeDiamonds, metalOrder, diamondsFirst } = opts;

  let groupKey: keyof ExportRow = 'АналитическаяГруппа';
  if (grouping === 'Прайсовая группа') groupKey = 'Группа прайс';
  if (grouping === 'Группа Рарус') groupKey = 'ГруппаРарус';

  const filtered = exportData.filter((r: ExportRow) => {
    const combinedMetal = `${r['Металл'] ?? ''} ${r['Проба'] ?? ''}`.trim();
    const isMetalMatch =
      selectedMetals.includes(combinedMetal) ||
      selectedMetals.includes(r['Металл'] ?? '');
    const isNotZero =
      isNotZeroGroup(r['АналитическаяГруппа']) &&
      isNotZeroGroup(r[groupKey]);
    const isNotSilver = includeSilver || !(r['Металл']?.toLowerCase().includes('серебро'));
    const isNotDiamond = includeDiamonds || r['АналитическаяГруппа'] !== 'Бриллианты';
    return isMetalMatch && isNotZero && isNotSilver && isNotDiamond;
  });

  const uniqueMap = new Map<string, CalculatorRowData>();

  filtered.forEach((row: ExportRow) => {
    const metal = `${row['Металл'] ?? ''} ${row['Проба'] ?? ''}`.trim();
    const group = row[groupKey];
    const analyticalGroupName = row['АналитическаяГруппа'] ?? '';
    if (!group) return;
    const key = buildRowKey(metal, group);
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, {
        id: key,
        metal,
        groupName: group,
        analyticalGroupName,
        rawRows: [],
      });
    }
    uniqueMap.get(key)!.rawRows.push(row);
  });

  const rowsArray = Array.from(uniqueMap.values());

  return rowsArray.sort((a, b) => {
    if (metalOrder[a.metal] !== metalOrder[b.metal]) {
      return (metalOrder[a.metal] ?? 99) - (metalOrder[b.metal] ?? 99);
    }
    if (diamondsFirst) {
      const isADiamond = a.groupName === 'Бриллианты';
      const isBDiamond = b.groupName === 'Бриллианты';
      if (isADiamond && !isBDiamond) return -1;
      if (!isADiamond && isBDiamond) return 1;
    }
    return a.groupName.localeCompare(b.groupName, 'ru');
  });
}
