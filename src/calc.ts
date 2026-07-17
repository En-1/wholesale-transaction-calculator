/**
 * @file calc.ts
 * @summary Чистое расчётное ядро калькулятора оптовых сделок (единый источник истины формул).
 *
 * ЧИСТЫЙ МОДУЛЬ (ADR-001, фича 008-calc-core, Фаза 2 рефакторинга):
 * - НЕ импортирует React / zustand / DOM (`window`/`document`). Только `import type` из ./shared
 *   (интерфейсы) и чистые функции. Проверяется grep-ом (DoD REQ-2.1).
 * - Поведение формул — бит-в-бит как в исходных useMemo/редьюсерах, КРОМЕ намеренных багфиксов Фазы 3
 *   (фича 009): двусторонний clampLoss [0,0.9999], фолбэк НДС в обратной марже Агента, единый верхний
 *   клэмп скидки. Расхождение pickTier-fallback по вкладкам сохранено дословно (вне объёма Фазы 3).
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
  // Фаза 4 (фича 010): явные величины для документов (presentation-слой их только форматирует).
  baseSum: number; // сумма сделки ДО ручной/скоринговой скидки (заменяет doc-реконструкцию sumDeal/(1-disc))
  basePriceDisplay: number; // сырой avgPrice БЕЗ наценки (база прайса == экран == XLSX == PDF; решение №2)
  pricePerGram: number; // sumDeal/massDeal (правило «бриллиант → скрыть» остаётся в документе)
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
  // Фаза 4 (фича 010): явные величины для документов + закрытие долга Фазы 3 (virtual в сводку).
  baseSum: number; // базовая работа avgWorkPrice*massDeal (заменяет doc-локальный baseWorkSum)
  basePriceDisplay: number; // сырая цена работы avgWorkPrice (БЕЗ наценки — у Подряда наценки нет)
  pricePerGram: number; // sumDeal/massDeal
  virtualRevenue: number; // virtual-выручка строки (для сводки; закрывает дубль ContractTab totalMetrics)
  virtualRowMargin: number; // virtual-маржа строки = virtualRevenue - cost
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
  // Фаза 4 (фича 010): явные величины для документов.
  baseSum: number; // базовая работа avgWorkPrice*massDeal (заменяет doc-локальный baseWorkSum)
  basePriceDisplay: number; // сырая цена работы avgWorkPrice (БЕЗ наценки)
  pricePerGram: number; // workSum/massDeal (Агент показывает работу за грамм)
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

/**
 * Процент → доля. ИНВАРИАНТ ЕДИНИЦ (REQ-3.5, решение владельца №5): в справочнике проценты приходят
 * ТОЛЬКО как `"25%"` или как доля `"0.25"`, НИКОГДА голым числом `"25"`. При этом контракте данных
 * эвристика `str.includes('%') || num > 1 → /100` однозначна (неоднозначность на `1.0` не возникает:
 * `1.0` — это уже доля 100%, а `"100%"`/`"25%"` несут явный `%`). Код НЕ менять без пересмотра контракта.
 */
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
 * Клэмп потерь — ДВУСТОРОННИЙ `[0, 0.9999]` (REQ-3.3, Фаза 3, фича 009). Нижняя граница `0`
 * не даёт отрицательным потерям завышать металл-компенсацию; верхняя `0.9999` — деление `1/(1-loss)`
 * без взрыва/нуля. Единый источник для всех ≥6 call-site (AgencyTab/ContractTab/shared/compute*Deal).
 * Закрыт баг safeloss-one-sided-clamp.
 */
export function clampLoss(x: number): number {
  return Math.min(Math.max(x, 0), 0.9999);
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
 * Коэффициент НДС из справочника с фолбэком `|| 1.2`. Единый источник во ВСЕХ путях расчёта:
 * построчный `compute*Deal`, обратная маржа всех трёх `applyMassAction` (включая Агента — REQ-3.1,
 * Фаза 3), virtual-выручка сводки Подряда (REQ-3.4). Пустой «НДС Россия» → фолбэк 1.2, без Infinity/NaN.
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

// ==========================================
// 5. РАСЧЁТ СДЕЛКИ — три РАЗДЕЛЬНЫЕ чистые функции (НЕ сливать в один проход)
// ==========================================

export interface WholesaleDealInput {
  calculatorRows: CalculatorRowData[];
  currentInputs: Record<string, RowInputState>;
  weightedAverages: Record<string, WeightedAverage>;
  terms: TermsRow[];
  scoring: ScoringRow[];
  constData: ConstDict;
  globalPaymentTerm: string;
  totalShipment: string;
  totalShipmentDiamonds: string;
  isPromoMode: boolean;
}

/**
 * Расчёт сделки — Опт (ДКП). Дословный перенос тела `dealCalculations` useMemo из WholesaleTab.
 * Уникально: двухпроходность, ДВОЙНАЯ корзина (all + diamonds), evalSum в рублях + история отгрузок,
 * промо-ветка (isPromoApplied), взвешивание скидки по `Доля ДКП`. НЕ унифицировать с другими вкладками.
 */
export function computeWholesaleDeal(input: WholesaleDealInput): Record<string, CalcResult> {
  const {
    calculatorRows,
    currentInputs,
    weightedAverages,
    terms,
    scoring,
    constData,
    globalPaymentTerm,
    totalShipment,
    totalShipmentDiamonds,
    isPromoMode,
  } = input;

  const calcResults: Record<string, CalcResult> = {};
  let totalScoringBasketAll = 0;
  let totalScoringBasketDiamonds = 0;

  const fallbackTerm =
    globalPaymentTerm ||
    (terms.length > 0 ? terms[0]['Условия'] ?? '' : '');

  const defaultInput: RowInputState = {
    paymentTerm: fallbackTerm,
    manualDiscount: '',
    massPlan: '',
    sumPlan: '',
  };

  const termsMap = new Map<string, TermsRow>();
  terms.forEach(t => { if (t['Условия']) termsMap.set(t['Условия'], t); });

  const scoringMap = buildScoringMap(scoring, 'ДКП');

  // Pass 1: Calculate base values and basket sums
  calculatorRows.forEach((row) => {
    const rowInput = currentInputs[row.id] ?? defaultInput;

    const massPlan = parseNum(rowInput.massPlan);
    const sumPlan = parseNum(rowInput.sumPlan);
    const isActive = massPlan > 0 || sumPlan > 0;

    const avgs = weightedAverages[row.id] ?? { avgCC: 0, avgPrice: 0 };
    const term = termsMap.get(rowInput.paymentTerm);
    const markupPrice = term ? parsePercent(term['НаценкаЦена']) : 0;
    const markupCC = term ? parsePercent(term['НаценкаСС']) : 0;

    const massDeal =
      massPlan > 0 ? massPlan : avgs.avgPrice > 0 ? sumPlan / avgs.avgPrice : 0;

    const groupScoring = scoringMap.get(row.analyticalGroupName) ||[];
    let minDiscount = 0;
    if (groupScoring.length > 0) {
      minDiscount = Math.min(
        ...groupScoring.map((s: ScoringRow) =>
          parsePercent(s['Скидка %'] ?? s['Скидка']),
        ),
      );
    }

    const scoringBase = massDeal * avgs.avgPrice * (1 - minDiscount) * (1 + markupPrice);

    if (isActive) {
      totalScoringBasketAll += scoringBase;
      if (row.groupName === 'Бриллианты') {
        totalScoringBasketDiamonds += scoringBase;
      }
    }

    calcResults[row.id] = {
      input: rowInput,
      isActive,
      massDeal,
      avgs,
      markupPrice,
      markupCC,
      sumDeal: 0,
      ccDeal: 0,
      revenue: 0,
      margin: 0,
      profitability: 0,
      finalDiscount: 0,
      scoringDiscount: 0,
      localLimitMargin: 0,
      virtualSumDeal: 0,
      virtualRevenue: 0,
      virtualRowMargin: 0,
      virtualProfitability: 0,
      scoringBase: isActive ? scoringBase : 0,
      isPromoApplied: false,
      netProfitabilityRow: 0,
      baseSum: 0,
      basePriceDisplay: avgs.avgPrice, // сырой avgPrice, БЕЗ наценки (решение №2)
      pricePerGram: 0,
    };
  });

  const shipmentTotal = parseNum(totalShipment);
  const shipmentDiamonds = parseNum(totalShipmentDiamonds);
  const nds = getNds(constData);
  const onlyBasket = String(constData['Акция: Только корзина']).toUpperCase() === 'TRUE';

  // Pass 2: Micro-level scoring and final calculations
  calculatorRows.forEach((row) => {
    const res = calcResults[row.id];
    const isDiamond = row.groupName === 'Бриллианты';

    const basketSum = isDiamond ? totalScoringBasketDiamonds : totalScoringBasketAll;
    const historySum = isDiamond ? shipmentDiamonds : shipmentTotal;

    const evalSum = (isPromoMode && onlyBasket) ? basketSum : basketSum + historySum;

    let scoringDiscount = 0;
    let localLimitMargin = 0;
    const groupScoring = scoringMap.get(row.analyticalGroupName) || [];

    let matchedTier: ScoringRow | undefined;
    if (groupScoring.length > 0) {
      matchedTier = pickTier(groupScoring, evalSum) ?? groupScoring[groupScoring.length - 1];
      localLimitMargin = parsePercent(matchedTier['Маржа Граничная Группа']);
    }

    let sumWeightedDiscount = 0;
    let sumShare = 0;
    let isPromoApplied = false;

    row.rawRows.forEach(rawRow => {
      const share = parseNum(rawRow['Доля ДКП']);

      // Source 1: Scoring Matrix
      let s1Discount = 0;
      if (matchedTier) {
        if (isPromoMode && matchedTier['Акция']) {
          s1Discount = parsePercent(matchedTier['Акция']);
          isPromoApplied = true;
        } else {
          s1Discount = parsePercent(matchedTier['Скидка %'] ?? matchedTier['Скидка']);
        }
      }

      // Source 2: Promo Prices (Rarus)
      let s2Discount = 0;
      if (isPromoMode) {
        const promoPriceStr = evalSum < 1000000 ? rawRow['Акция до 1млн'] : rawRow['Акция от 1 млн'];
        const promoPrice = parseNum(promoPriceStr);
        const basePriceRaw = parseNum(rawRow['Прайс ДКП']);
        if (promoPrice > 0 && basePriceRaw > 0) {
          s2Discount = 1 - (promoPrice / basePriceRaw);
          isPromoApplied = true;
        }
      }

      const microDiscount = isPromoMode ? Math.max(s1Discount, s2Discount) : s1Discount;
      sumWeightedDiscount += microDiscount * share;
      sumShare += share;
    });

    scoringDiscount = sumShare > 0 ? sumWeightedDiscount / sumShare : 0;

    const activeDiscount =
      res.input.manualDiscount !== ''
        ? Math.min(parseUserInputPercent(res.input.manualDiscount), 1) // REQ-3.2: верхний клэмп 100%; наценка (<0) сохраняется
        : scoringDiscount;

    if (!res.isActive) {
      Object.assign(res, {
        finalDiscount: activeDiscount,
        scoringDiscount,
        localLimitMargin,
      });
      return;
    }

    const massPlan = parseNum(res.input.massPlan);
    const sumPlan = parseNum(res.input.sumPlan);

    const sumDeal =
      massPlan > 0
        ? massPlan *
          res.avgs.avgPrice *
          (1 - activeDiscount) *
          (1 + res.markupPrice)
        : sumPlan * (1 - activeDiscount) * (1 + res.markupPrice);
    const ccDeal = res.avgs.avgCC * res.massDeal * (1 + res.markupCC);
    const revenue = nds > 0 ? sumDeal / nds : 0;
    const margin = revenue - ccDeal;
    const profitability = revenue > 0 ? margin / revenue : 0;

    const virtualSumDeal =
      massPlan > 0
        ? massPlan *
          res.avgs.avgPrice *
          (1 - scoringDiscount) *
          (1 + res.markupPrice)
        : sumPlan * (1 - scoringDiscount) * (1 + res.markupPrice);
    const virtualRevenue = nds > 0 ? virtualSumDeal / nds : 0;
    const virtualRowMargin = virtualRevenue - ccDeal;
    const virtualProfitability =
      virtualRevenue > 0 ? virtualRowMargin / virtualRevenue : 0;

    // Базовая сумма ДО скидки (= sumDeal/(1-activeDiscount) при disc≠1; устойчива при disc>1).
    const baseSum =
      massPlan > 0
        ? massPlan * res.avgs.avgPrice * (1 + res.markupPrice)
        : sumPlan * (1 + res.markupPrice);
    const pricePerGram = res.massDeal > 0 ? sumDeal / res.massDeal : 0;

    Object.assign(res, {
      sumDeal,
      ccDeal,
      revenue,
      margin,
      profitability,
      finalDiscount: activeDiscount,
      scoringDiscount,
      localLimitMargin,
      virtualSumDeal,
      virtualRevenue,
      virtualRowMargin,
      virtualProfitability,
      isPromoApplied,
      netProfitabilityRow: 0,
      baseSum,
      pricePerGram,
    });
  });

  return calcResults;
}

export interface ContractDealInput {
  calculatorRows: CalculatorRowData[];
  currentInputs: Record<string, ContractRowInputState>;
  weightedAverages: Record<string, ContractWeightedAverage>;
  scoring: ScoringRow[];
  constData: ConstDict;
  historyMass: string;
  priceType: string;
  marginWithMetal: boolean;
}

/**
 * Расчёт сделки — Подряд. Дословный перенос тела `dealCalculations` useMemo из ContractTab.
 * Уникально: revenue = работа + металл (`metalRevenue`), база оценки тира в ГРАММАХ (`totalEvalMass`),
 * НЕТ промо/двойной корзины; `pickTier` без `??`, но `limitTier` для маржи. НДС с fallback (getNds).
 */
export function computeContractDeal(input: ContractDealInput): Record<string, ContractCalcResult> {
  const {
    calculatorRows,
    currentInputs,
    weightedAverages,
    scoring,
    constData,
    historyMass,
    priceType,
    marginWithMetal,
  } = input;

  const calcResults: Record<string, ContractCalcResult> = {};
  let totalEvalMass = parseNum(historyMass);

  const defaultInput: ContractRowInputState = {
    massPlan: '',
    manualDiscount: '',
    customLoss: '',
  };

  const scoringMap = buildScoringMap(scoring, 'Подряд');

  const baseMetal585 = parseNum(constData['Золото (585)']);
  const nds = getNds(constData);
  const basePurity = getBasePurity(priceType);

  // Pass 1: Calculate base values and total mass
  calculatorRows.forEach((row) => {
    const rowInput = currentInputs[row.id] ?? defaultInput;

    const massDeal = parseNum(rowInput.massPlan);
    const isActive = massDeal > 0;

    if (isActive) {
      totalEvalMass += massDeal;
    }

    const avgs = weightedAverages[row.id] ?? { avgWorkPrice: 0, avgCC: 0, avgLossLom: 0, avgLossChistota: 0 };

    const customLoss = rowInput.customLoss !== '' ? parseUserInputPercent(rowInput.customLoss) : null;

    const lossClient = customLoss !== null
      ? customLoss
      : (priceType === 'Лом' ? avgs.avgLossLom : avgs.avgLossChistota);

    const rowPurity = parseNum(row.rawRows[0]?.['Проба']) || 585;
    const safeLoss = clampLoss(lossClient);
    const equivalentMetalMass = isActive ? (massDeal / (1 - safeLoss)) * (rowPurity / basePurity) : 0;

    calcResults[row.id] = {
      input: rowInput,
      isActive,
      massDeal,
      avgs,
      baseMetal: baseMetal585 * (rowPurity / 585),
      lossClient,
      sumDeal: 0,
      ccDeal: 0,
      revenue: 0,
      cost: 0,
      margin: 0,
      profitability: 0,
      profitabilityWithMetal: 0,
      finalDiscount: 0,
      scoringDiscount: 0,
      localLimitMargin: 0,
      virtualProfitability: 0,
      equivalentMetalMass,
      baseSum: 0,
      basePriceDisplay: avgs.avgWorkPrice, // сырая цена работы (у Подряда наценки нет)
      pricePerGram: 0,
      virtualRevenue: 0,
      virtualRowMargin: 0,
    };
  });

  // Pass 2: Micro-level scoring and final calculations
  calculatorRows.forEach((row) => {
    const res = calcResults[row.id];
    const groupScoring = scoringMap.get(row.analyticalGroupName) || [];

    let matchedTier: ScoringRow | undefined;
    let localLimitMargin = 0;

    if (groupScoring.length > 0) {
      matchedTier = pickTier(groupScoring, totalEvalMass);
      const limitTier = matchedTier || groupScoring[groupScoring.length - 1];
      localLimitMargin = parsePercent(limitTier['Маржа Граничная Группа']);
    }

    let sumWeightedDiscount = 0;
    let sumShare = 0;

    row.rawRows.forEach(rawRow => {
      const share = parseNum(rawRow['Доля ДКП']);
      let s1Discount = 0;

      if (matchedTier) {
        s1Discount = parsePercent(matchedTier['Скидка %'] ?? matchedTier['Скидка']);
      }

      sumWeightedDiscount += s1Discount * share;
      sumShare += share;
    });

    const scoringDiscount = sumShare > 0 ? sumWeightedDiscount / sumShare : 0;
    const activeDiscount = res.input.manualDiscount !== '' ? Math.min(parseUserInputPercent(res.input.manualDiscount), 1) : scoringDiscount; // REQ-3.2: верхний клэмп 100%; наценка (<0) сохраняется

    if (!res.isActive) {
      Object.assign(res, {
        finalDiscount: activeDiscount,
        scoringDiscount,
        localLimitMargin,
      });
      return;
    }

    const workRevenue = nds > 0 ? (res.avgs.avgWorkPrice * res.massDeal * (1 - activeDiscount)) / nds : 0;
    const metalRevenue = res.massDeal * res.lossClient * res.baseMetal;
    const revenue = workRevenue + metalRevenue;

    const cost = res.avgs.avgCC * res.massDeal;

    const margin = revenue - cost;

    const revenueWithMetal = revenue + (res.massDeal * res.baseMetal);
    const profitabilityWithMetal = revenueWithMetal > 0 ? margin / revenueWithMetal : 0;
    const profitability = marginWithMetal ? profitabilityWithMetal : (revenue > 0 ? margin / revenue : 0);

    // Virtual (Scoring)
    const virtualWorkRevenue = nds > 0 ? (res.avgs.avgWorkPrice * res.massDeal * (1 - scoringDiscount)) / nds : 0;
    const virtualRevenue = virtualWorkRevenue + metalRevenue;
    const virtualMargin = virtualRevenue - cost;
    const virtualRevenueWithMetal = virtualRevenue + (res.massDeal * res.baseMetal);
    const virtualProfitability = virtualRevenueWithMetal > 0 ? virtualMargin / virtualRevenueWithMetal : 0;

    const sumDeal = res.avgs.avgWorkPrice * res.massDeal * (1 - activeDiscount);
    const baseSum = res.avgs.avgWorkPrice * res.massDeal; // базовая работа ДО скидки
    const pricePerGram = res.massDeal > 0 ? sumDeal / res.massDeal : 0;

    Object.assign(res, {
      sumDeal,
      ccDeal: cost,
      revenue,
      cost,
      margin,
      profitability,
      profitabilityWithMetal,
      finalDiscount: activeDiscount,
      scoringDiscount,
      localLimitMargin,
      virtualProfitability,
      baseSum,
      pricePerGram,
      virtualRevenue, // Фаза 4: в сводку (закрыт долг contract-virtual-nds-divergence)
      virtualRowMargin: virtualMargin,
    });
  });

  return calcResults;
}

export interface AgencyDealInput {
  calculatorRows: CalculatorRowData[];
  currentInputs: Record<string, AgencyRowInputState>;
  weightedAverages: Record<string, AgencyWeightedAverage>;
  scoring: ScoringRow[];
  constData: ConstDict;
  priceType: string;
  goldPrice: string;
  activeGlobalTerm: string;
  terms: TermsRow[];
}

/**
 * Расчёт сделки — Агент. Дословный перенос тела `dealCalculations` useMemo из AgencyTab.
 * Уникально: ОБА прохода итерируют `row.rawRows` с per-share взвешиванием (двойная итерация),
 * цена золота из стора (`goldPrice`, не constData), компенсация СС за металл (`deltaMe`),
 * `pickTier` без `??` (скидка 0, если тир не найден). НДС с fallback (getNds) во всех путях, включая
 * обратную маржу `applyMassAction` (agency-nds-no-fallback закрыт в Фазе 3, REQ-3.1).
 */
export function computeAgencyDeal(input: AgencyDealInput): Record<string, AgencyCalcResult> {
  const {
    calculatorRows,
    currentInputs,
    weightedAverages,
    scoring,
    constData,
    priceType,
    goldPrice,
    activeGlobalTerm,
    terms,
  } = input;

  const calcResults: Record<string, AgencyCalcResult> = {};
  let totalScoringBasket = 0;

  const fallbackTerm = activeGlobalTerm;

  const defaultInput: AgencyRowInputState = {
    paymentTerm: fallbackTerm,
    massPlan: '',
    manualDiscount: '',
    customLoss: '',
  };

  const termsMap = new Map<string, TermsRow>();
  terms.forEach(t => { if (t['Условия']) termsMap.set(t['Условия'], t); });

  const scoringMap = buildScoringMap(scoring, 'Агентский');

  const basePurity = getBasePurity(priceType);
  const parsedGoldPrice = parseNum(goldPrice);
  const constGold585 = parseNum(constData['Золото (585)']);
  const nds = getNds(constData);
  const isNewCalc = String(constData['Новый расчет']).toUpperCase() === 'TRUE';

  // Pass 1: Calculate base values and basket sums
  calculatorRows.forEach((row) => {
    const rowInput = currentInputs[row.id] ?? defaultInput;
    const massDeal = parseNum(rowInput.massPlan);
    const isActive = massDeal > 0;

    const avgs = weightedAverages[row.id] ?? { avgWorkPrice: 0, avgCC: 0, avgLossCC: 0, avgLossClient: 0 };
    const term = termsMap.get(rowInput.paymentTerm);
    const markupPrice = term ? parsePercent(term['НаценкаЦена']) : 0;
    const customLoss = rowInput.customLoss !== '' ? parseUserInputPercent(rowInput.customLoss) : null;
    const lossClient = customLoss !== null ? customLoss : avgs.avgLossClient;

    let rowBaseSum = 0;
    let rowEqMass = 0;
    let rowMetalPrice = 0;
    let pass1Share = 0;

    if (isActive) {
      row.rawRows.forEach(r => {
        const share = parseNum(r['Доля ДКП']);
        pass1Share += share;

        const rowPurity = parseNum(r['Проба']) || 585;
        const metalPrice = metalPricePerGram(parsedGoldPrice, basePurity, rowPurity);
        const workPrice = parseNum(r['Прайс Агентский']);
        const rLossClient = customLoss !== null ? customLoss : parsePercent(priceType === 'Лом' ? r['Потери Агентский Лом'] : r['Потери Агентский Чистота']);
        const termMarkup = term ? parsePercent(term['НаценкаЦена']) : 0;

        const safeLoss = clampLoss(rLossClient);
        const baseSum = (metalPrice / (1 - safeLoss) + workPrice) * massDeal * (1 + termMarkup);
        rowBaseSum += baseSum * share;

        const eqMass = (massDeal * share) / (1 - safeLoss) * (rowPurity / basePurity);
        rowEqMass += eqMass;
        rowMetalPrice += metalPrice * share;
      });

      if (pass1Share > 0) {
        rowBaseSum /= pass1Share;
        rowEqMass /= pass1Share;
        rowMetalPrice /= pass1Share;
      }

      totalScoringBasket += rowBaseSum;
    } else {
      const rowPurity = parseNum(row.rawRows[0]?.['Проба']) || 585;
      rowMetalPrice = metalPricePerGram(parsedGoldPrice, basePurity, rowPurity);
    }

    calcResults[row.id] = {
      input: rowInput,
      isActive,
      massDeal,
      avgs,
      metalPrice: rowMetalPrice,
      lossClient,
      markupPrice,
      workSum: 0,
      workSumWithMarkup: 0,
      sumDeal: 0,
      cost: 0,
      revenue: 0,
      margin: 0,
      profitability: 0,
      finalDiscount: 0,
      scoringDiscount: 0,
      localLimitMargin: 0,
      virtualRevenue: 0,
      virtualRowMargin: 0,
      virtualProfitability: 0,
      equivalentMetalMass: rowEqMass,
      baseSum: 0,
      basePriceDisplay: avgs.avgWorkPrice, // сырая цена работы, БЕЗ наценки
      pricePerGram: 0,
    };
  });

  // Pass 2: Micro-level scoring and final calculations
  calculatorRows.forEach((row) => {
    const res = calcResults[row.id];
    const groupScoring = scoringMap.get(row.analyticalGroupName) || [];

    let matchedTier: ScoringRow | undefined;
    let localLimitMargin = 0;

    if (groupScoring.length > 0) {
      matchedTier = pickTier(groupScoring, totalScoringBasket);
      const limitTier = matchedTier || groupScoring[groupScoring.length - 1];
      localLimitMargin = parsePercent(limitTier['Маржа Граничная Группа']);
    }

    let sumWeightedDiscount = 0;
    let sumShare = 0;

    row.rawRows.forEach(rawRow => {
      const share = parseNum(rawRow['Доля ДКП']);
      let s1Discount = 0;

      if (matchedTier) {
        s1Discount = parsePercent(matchedTier['Скидка %'] ?? matchedTier['Скидка']);
      }

      sumWeightedDiscount += s1Discount * share;
      sumShare += share;
    });

    const scoringDiscount = sumShare > 0 ? sumWeightedDiscount / sumShare : 0;
    const activeDiscount = res.input.manualDiscount !== '' ? Math.min(parseUserInputPercent(res.input.manualDiscount), 1) : scoringDiscount; // REQ-3.2: верхний клэмп 100%; наценка (<0) сохраняется

    if (!res.isActive) {
      Object.assign(res, {
        finalDiscount: activeDiscount,
        scoringDiscount,
        localLimitMargin,
      });
      return;
    }

    let rowSum = 0;
    let rowCost = 0;
    let rowRevenue = 0;
    let rowWorkSum = 0;
    let rowWorkSumWithMarkup = 0;
    let rowVirtualRevenue = 0;
    let rowVirtualCost = 0;
    let pass2Share = 0;

    row.rawRows.forEach(r => {
      const share = parseNum(r['Доля ДКП']);
      pass2Share += share;

      const rowPurity = parseNum(r['Проба']) || 585;
      const metalPrice = metalPricePerGram(parsedGoldPrice, basePurity, rowPurity);
      const workPrice = parseNum(r['Прайс Агентский']);
      const rLossClient = res.input.customLoss !== '' ? parseUserInputPercent(res.input.customLoss) : parsePercent(priceType === 'Лом' ? r['Потери Агентский Лом'] : r['Потери Агентский Чистота']);
      const termMarkup = res.markupPrice;

      const safeLoss = clampLoss(rLossClient);
      const finalWorkPrice = workPrice * (1 - activeDiscount);
      const sum = (metalPrice / (1 - safeLoss) + finalWorkPrice) * res.massDeal * (1 + termMarkup);
      rowSum += sum * share;
      rowWorkSum += finalWorkPrice * res.massDeal * share;
      rowWorkSumWithMarkup += finalWorkPrice * res.massDeal * (1 + termMarkup) * share;

      const revenue = nds > 0 ? sum / nds : 0;
      rowRevenue += revenue * share;

      const deltaMe = nds > 0 ? (metalPrice / nds) - constGold585 : 0;
      const lossCC = parsePercent(isNewCalc ? r['Потери СС нов'] : r['Потери СС old']);
      const cc = parseNum(isNewCalc ? r['CC ДКП нов'] : r['CC ДКП old']);
      const cost = (cc + deltaMe * (1 + lossCC)) * res.massDeal;
      rowCost += cost * share;

      // Virtual (Scoring)
      const virtualWorkPrice = workPrice * (1 - scoringDiscount);
      const virtualSum = (metalPrice / (1 - safeLoss) + virtualWorkPrice) * res.massDeal * (1 + termMarkup);
      const virtualRev = nds > 0 ? virtualSum / nds : 0;
      rowVirtualRevenue += virtualRev * share;
      rowVirtualCost += cost * share;
    });

    if (pass2Share > 0) {
      rowSum /= pass2Share;
      rowWorkSum /= pass2Share;
      rowWorkSumWithMarkup /= pass2Share;
      rowRevenue /= pass2Share;
      rowCost /= pass2Share;
      rowVirtualRevenue /= pass2Share;
      rowVirtualCost /= pass2Share;
    }

    const margin = rowRevenue - rowCost;
    const profitability = rowRevenue > 0 ? margin / rowRevenue : 0;

    const virtualMargin = rowVirtualRevenue - rowVirtualCost;
    const virtualProfitability = rowVirtualRevenue > 0 ? virtualMargin / rowVirtualRevenue : 0;

    const baseSum = res.avgs.avgWorkPrice * res.massDeal; // базовая работа ДО скидки
    const pricePerGram = res.massDeal > 0 ? rowWorkSum / res.massDeal : 0; // работа за грамм

    Object.assign(res, {
      workSum: rowWorkSum,
      workSumWithMarkup: rowWorkSumWithMarkup,
      sumDeal: rowSum,
      cost: rowCost,
      revenue: rowRevenue,
      margin,
      profitability,
      finalDiscount: activeDiscount,
      scoringDiscount,
      localLimitMargin,
      virtualRevenue: rowVirtualRevenue,
      virtualRowMargin: virtualMargin,
      virtualProfitability,
      baseSum,
      pricePerGram,
    });
  });

  return calcResults;
}

// ==========================================
// 6. ОБРАТНЫЕ ФОРМУЛЫ (скидка под целевую цену/маржу) + цена золота
// ==========================================
// Извлечены из zustand-редьюсеров `applyMassAction` (shared.tsx). Чистая арифметика; клэмп скидки
// (`Math.min(x,1)` — только верхняя граница, наценка допустима везде) и запись в стор ОСТАЮТСЯ на
// call-site; после REQ-3.2 (Фаза 3) клэмп единый на всех трёх вкладках. Формула маржи различается по
// вкладкам, поэтому три раздельные функции (не унифицировать).

/** Скидка под целевую цену: `1 - target/base` (если база > 0, иначе 0). base — с наценкой (Опт) или avgWorkPrice. */
export function discountForTargetPrice(targetPrice: number, basePrice: number): number {
  if (basePrice > 0) return 1 - (targetPrice / basePrice);
  return 0;
}

/** Скидка под целевую маржу — Опт (ДКП). `baseRevenue = massDeal*avgPrice*(1+markupPrice)`. */
export function wholesaleDiscountForMargin(
  cost: number,
  baseRevenue: number,
  nds: number,
  targetMargin: number,
): number {
  if (baseRevenue > 0) {
    return 1 - (((cost / (1 - targetMargin)) * nds) / baseRevenue);
  }
  return 0;
}

/**
 * Скидка под целевую маржу — Подряд. Две формулы: с учётом металла (`withMetal`) и без.
 * `Rw = avgWorkPrice*massDeal/nds`, `Rm = massDeal*lossClient*baseMetal`, `Mb = massDeal*baseMetal`.
 */
export function contractDiscountForMargin(
  C: number,
  Rw: number,
  Rm: number,
  Mb: number,
  targetMargin: number,
  withMetal: boolean,
): number {
  if (Rw > 0) {
    const T = targetMargin;
    return withMetal
      ? 1 - (C - Rm + T * (Rm + Mb)) / (Rw * (1 - T))
      : 1 - (C - Rm * (1 - T)) / (Rw * (1 - T));
  }
  return 0;
}

/**
 * Скидка под целевую маржу — Агент. `1 - (C - Rm*(1-T)) / (Rw*(1-T))` при Rw>0.
 * Rw/Rm вычисляются на call-site (редьюсер `applyMassAction`) с делителем НДС через `getNds`
 * (фолбэк ||1.2, REQ-3.1 Фаза 3) — функция принимает уже готовые Rw/Rm. Клэмп результата — на call-site.
 */
export function agencyDiscountForMargin(
  C: number,
  Rw: number,
  Rm: number,
  targetMargin: number,
): number {
  if (Rw > 0) {
    const T = targetMargin;
    return 1 - (C - Rm * (1 - T)) / (Rw * (1 - T));
  }
  return 0;
}

/**
 * Цена золота по типу (Лом/Чистота) из справочника. Чистая: `constData` — аргумент (чтение
 * `useApiStore.getState()` остаётся в редьюсере-обёртке). Перенос из shared.tsx:1793.
 */
export function calculateGoldPrice(constData: ConstDict, type: 'Лом' | 'Чистота'): string {
  const gold585 = parseNum(constData['Золото (585)']);
  const nds = getNds(constData);
  if (gold585 === 0) return '';
  if (type === 'Лом') return String(gold585 * nds);
  return String((gold585 * nds / 585) * 999.9);
}
