/**
 * @file ContractTab.tsx
 * @version 20.0.0
 * 
 * --- CHANGELOG ---
 * v20.0.0: Feature Update. Обновлена шапка (новые иконки FileUp, FileDown, Calculator, сокращены названия кнопок, затраты перенесены в шапку). Добавлен виджет PaymentScheduleWidget (Порядок расчетов) с выводом массы металла, потерь и суммы на дату отгрузки. Добавлен расчет equivalentMetalMass. Удален старый блок затрат из сайдбара.
 * v19.1.0: Feature Update. Реализован импорт Массы и Потерь из Excel (exceljs). Добавлен Split Button для загрузки и скачивания шаблона.
 * v19.0.1: QA Fix. Исправлена логика DealHealthWidget (теперь всегда использует netProfitabilityWithMetal). Поле массовых потерь переведено на Zustand (massActionLoss). Добавлена колонка "Потери" в модалку Скоринга.
 * v19.0.0: Initial Release. Реализована вкладка "Подряд" с независимым стейтом useContractStore, специфичной математикой (расчет от массы, учет потерь и стоимости металла) и измененным UI.
 * -----------------
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, startTransition } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { toast } from 'sonner';
import { useVirtualizer } from '@tanstack/react-virtual';
import ExcelJS from 'exceljs';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  flexRender,
  createColumnHelper,
  type Row,
  type Cell,
} from '@tanstack/react-table';

import {
  Icons,
  NumberInput,
  Modal,
  type DealGrouping,
  type ExportRow,
  type ContractRowInputState,
  type ScoringRow,
  type TermsRow,
  UiPopover,
  UiTooltip,
  UiListbox,
  TableSkeleton,
  useApiStore,
  useAppStore,
  useContractStore,
  confirmDialog,
  parseNum,
  parsePercent,
  parseUserInputPercent,
  isNotZeroGroup,
  formatMoney,
  formatNumStr,
  formatPercent,
  formatScoringValue,
  type TotalMetrics,
  DealHealthWidget,
  SummaryBoard,
  EditableNumberCell,
  CalculatorLayout,
  VirtualizedTable,
  fetchAllSheets,
  PaymentScheduleWidget,
  type PaymentScheduleItem
} from './shared';

import {
  downloadContractSpecificationPDF,
  downloadContractSpecificationXLSX,
  downloadContractScoringPDF,
  downloadContractScoringXLSX,
  downloadContractPriceListPDF,
  downloadContractPriceListXLSX,
  downloadContractInternalApprovalXLSX,
  downloadContractImportTemplateXLSX
} from './documents';

// ==========================================
// 1. TYPES
// ==========================================

interface ContractCalculatorRowData {
  id: string;
  metal: string;
  groupName: string;
  analyticalGroupName: string;
  rawRows: ExportRow[];
}

interface ContractWeightedAverage {
  avgWorkPrice: number;
  avgCC: number;
  avgLossLom: number;
  avgLossChistota: number;
}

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

interface DominantTermData {
  limitMargin: number;
  targetMargin: number;
}

export type ContractTableRowData = ContractCalculatorRowData & { calc: ContractCalcResult };

// ==========================================
// 2. MICRO-COMPONENTS
// ==========================================

const MemoizedTableRow = memo(({ row }: { row: Row<ContractTableRowData> }) => {
  const isActive = row.original.calc.isActive;
  return (
    <tr className={`group transition-colors duration-150 border-b border-slate-200 h-[56px] ${isActive ? 'bg-white' : 'bg-slate-50/40 opacity-70'}`}>
      {row.getVisibleCells().map((cell: Cell<ContractTableRowData, unknown>, index: number) => {
        const isFactZone = index >= 4;
        const isLast = index === row.getVisibleCells().length - 1;
        
        const bgClass = isFactZone ? 'bg-slate-100/50 group-hover:bg-slate-300/40' : 'group-hover:bg-slate-50';
        const borderClass = isLast ? '' : isFactZone ? 'border-r border-slate-200' : '';
        
        return (
          <td key={cell.id} className={`py-0.5 px-2 box-border align-top ${bgClass} ${borderClass}`}>
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        );
      })}
    </tr>
  );
}, (prev, next) => {
  if (prev.row.original.id !== next.row.original.id) return false;
  const p = prev.row.original.calc;
  const n = next.row.original.calc;
  if (p.input.massPlan !== n.input.massPlan) return false;
  if (p.input.manualDiscount !== n.input.manualDiscount) return false;
  if (p.input.customLoss !== n.input.customLoss) return false;
  if (p.isActive !== n.isActive) return false;
  if (p.massDeal !== n.massDeal) return false;
  if (p.sumDeal !== n.sumDeal) return false;
  if (p.margin !== n.margin) return false;
  if (p.profitability !== n.profitability) return false;
  if (p.profitabilityWithMetal !== n.profitabilityWithMetal) return false;
  if (p.finalDiscount !== n.finalDiscount) return false;
  if (p.scoringDiscount !== n.scoringDiscount) return false;
  if (p.localLimitMargin !== n.localLimitMargin) return false;
  if (p.virtualProfitability !== n.virtualProfitability) return false;
  return true;
});

// ==========================================
// 3. MAIN TAB
// ==========================================

const METAL_OPTIONS = ['Золото 585', 'Золото 375'] as const;

export const ContractTab = memo(function ContractTab() {
  const { exportData, terms, scoring, constData } = useApiStore(
    useShallow((s) => ({
      exportData: s.export.parsed,
      terms: s.terms.parsed,
      scoring: s.scoring.parsed,
      constData: s.const.parsed,
    })),
  );

  const clientName = useAppStore((s) => s.clientName);
  const clientInn = useAppStore((s) => s.clientInn);
  const setClientName = useAppStore((s) => s.setClientName);
  const setClientInn = useAppStore((s) => s.setClientInn);

  const priceType = useContractStore((s) => s.priceType);
  const marginWithMetal = useContractStore((s) => s.marginWithMetal);
  const hideEmpty = useContractStore((s) => s.hideEmpty);
  const setHideEmpty = useContractStore((s) => s.setHideEmpty);
  const grouping = useContractStore((s) => s.grouping);
  const selectedMetals = useContractStore((s) => s.selectedMetals);
  const historyMass = useContractStore((s) => s.historyMass);
  const deliveryCost = useContractStore((s) => s.deliveryCost);
  const massActionType = useContractStore((s) => s.massActionType);
  const massActionValue = useContractStore((s) => s.massActionValue);
  const massActionLoss = useContractStore((s) => s.massActionLoss);
  
  const setPriceType = useContractStore((s) => s.setPriceType);
  const setMarginWithMetal = useContractStore((s) => s.setMarginWithMetal);
  const setGrouping = useContractStore((s) => s.setGrouping);
  const setSelectedMetals = useContractStore((s) => s.setSelectedMetals);
  const setHistoryMass = useContractStore((s) => s.setHistoryMass);
  const setDeliveryCost = useContractStore((s) => s.setDeliveryCost);
  const setMassActionType = useContractStore((s) => s.setMassActionType);
  const setMassActionValue = useContractStore((s) => s.setMassActionValue);
  const setMassActionLoss = useContractStore((s) => s.setMassActionLoss);
  
  const resetFilters = useContractStore((s) => s.resetFilters);
  const applyMassAction = useContractStore((s) => s.applyMassAction);
  const applyGlobalMass = useContractStore((s) => s.applyGlobalMass);
  const applyGlobalLoss = useContractStore((s) => s.applyGlobalLoss);
  const pushHistory = useContractStore((s) => s.pushHistory);
  const undo = useContractStore((s) => s.undo);
  const redo = useContractStore((s) => s.redo);
  const past = useContractStore((s) => s.past);
  const future = useContractStore((s) => s.future);
  
  const [metalMenuOpen, setMetalMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'scoring' | 'price' | 'export' | null>(null);
  const [isModalReady, setIsModalReady] = useState(false);
  const openModal = useCallback((modal: 'scoring' | 'price' | 'export') => {
    setIsModalReady(true);
    setActiveModal(modal);
  }, []);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [globalMass, setGlobalMass] = useState('');
  const metalWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);

  useEffect(() => {
    if (!metalMenuOpen) return;
    const close = (e: MouseEvent) => {
      const el = metalWrapRef.current;
      if (el && !el.contains(e.target as Node)) setMetalMenuOpen(false);
    };
    // eslint-disable-next-line no-restricted-syntax, no-restricted-properties -- Фаза 6: native-mousedown-listener-metal-menu (заменить на UiPopover)
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [metalMenuOpen]);

  const handleGroupingSelect = useCallback(
    async (v: string) => {
      if (v !== grouping && v !== '') {
        const confirmed = await confirmDialog({
          title: 'Изменение группировки',
          description: 'При изменении типа группировки все введённые данные по сделке будут сброшены. Продолжить?',
          confirmText: 'Продолжить',
          type: 'warning'
        });
        if (confirmed) {
          startTransition(() => {
            setGrouping(v as DealGrouping);
            useContractStore.getState().setContractRowInputs({});
          });
        }
      }
    },[grouping, setGrouping],
  );

  const toggleMetal = useCallback(
    (metal: string) => {
      startTransition(() => {
        const current = useContractStore.getState().selectedMetals;
        const newMetals = current.includes(metal)
          ? current.filter((m) => m !== metal)
          : [...current, metal];
        setSelectedMetals(newMetals);
      });
    },
    [setSelectedMetals],
  );

  const calculatorRows = useMemo<ContractCalculatorRowData[]>(() => {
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
      const isNotSilver = !(r['Металл']?.toLowerCase().includes('серебро'));
      const isNotDiamond = r['АналитическаяГруппа'] !== 'Бриллианты';
      
      return isMetalMatch && isNotZero && isNotSilver && isNotDiamond;
    });

    const uniqueMap = new Map<string, ContractCalculatorRowData>();

    filtered.forEach((row: ExportRow) => {
      const metal = `${row['Металл'] ?? ''} ${row['Проба'] ?? ''}`.trim();
      const group = row[groupKey];
      const analyticalGroupName = row['АналитическаяГруппа'] ?? '';
      if (!group) return;
      const key = `${metal}_${group}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: key,
          metal,
          groupName: group,
          analyticalGroupName,
          rawRows:[],
        });
      }
      uniqueMap.get(key)!.rawRows.push(row);
    });

    const rowsArray = Array.from(uniqueMap.values());
    const metalOrder: Record<string, number> = {
      'Золото 585': 1,
      'Золото 375': 2,
    };

    return rowsArray.sort((a, b) => {
      if (metalOrder[a.metal] !== metalOrder[b.metal]) {
        return (metalOrder[a.metal] ?? 99) - (metalOrder[b.metal] ?? 99);
      }
      return a.groupName.localeCompare(b.groupName, 'ru');
    });
  },[exportData, selectedMetals, grouping]);

  const weightedAverages = useMemo<Record<string, ContractWeightedAverage>>(() => {
  const isNewCalc = String(constData['Новый расчет']).toUpperCase() === 'TRUE';
  const averages: Record<string, ContractWeightedAverage> = {};
  
  calculatorRows.forEach((row) => {
    let sumWorkPriceWeighted = 0;
    let sumCCWeighted = 0;
    let sumLossLomWeighted = 0;
    let sumLossChistotaWeighted = 0;
    let sumShare = 0;

    row.rawRows.forEach((r) => {
      const share = parseNum(r['Доля ДКП']);
      const workPrice = parseNum(r['Прайс Подряд']);
      const cc = parseNum(isNewCalc ? r['CC Подряд нов'] : r['CC Подряд old']);
      
      const lossLom = parsePercent(r['Потери клиенты Лом']);
      const lossChistota = parsePercent(r['Потери клиенты Чистота']);
      
      sumWorkPriceWeighted += workPrice * share;
      sumCCWeighted += cc * share;
      sumLossLomWeighted += lossLom * share;
      sumLossChistotaWeighted += lossChistota * share;
      sumShare += share;
    });

    averages[row.id] = { 
      avgWorkPrice: sumShare > 0 ? sumWorkPriceWeighted / sumShare : 0,
      avgCC: sumShare > 0 ? sumCCWeighted / sumShare : 0,
      avgLossLom: sumShare > 0 ? sumLossLomWeighted / sumShare : 0,
      avgLossChistota: sumShare > 0 ? sumLossChistotaWeighted / sumShare : 0,
    };
  });
  return averages;
}, [calculatorRows, constData]);

  const currentInputs = useContractStore(s => s.contractRowInputs);

  const dealCalculations = useMemo<Record<string, ContractCalcResult>>(() => {
    const calcResults: Record<string, ContractCalcResult> = {};
    let totalEvalMass = parseNum(historyMass);

    const defaultInput: ContractRowInputState = {
      massPlan: '',
      manualDiscount: '',
      customLoss: '',
    };

    const scoringMap = new Map<string, ScoringRow[]>();
    scoring.forEach(s => {
      if (s['Договор'] === 'Подряд') {
        const group = s['АналитическаяГруппа'] || s['Группа'];
        if (group) {
          if (!scoringMap.has(group)) scoringMap.set(group,[]);
          scoringMap.get(group)!.push(s);
        }
      }
    });
    scoringMap.forEach(arr => arr.sort((a, b) => parseNum(b['Сумма']) - parseNum(a['Сумма'])));

    const baseMetal585 = parseNum(constData['Золото (585)']);
    const nds = parseNum(constData['НДС Россия']) || 1.2;
    const basePurity = priceType === 'Лом' ? 585 : 999.9;

    // Pass 1: Calculate base values and total mass
    calculatorRows.forEach((row) => {
      const input = currentInputs[row.id] ?? defaultInput;
      
      const massDeal = parseNum(input.massPlan);
      const isActive = massDeal > 0;
      
      if (isActive) {
        totalEvalMass += massDeal;
      }

      const avgs = weightedAverages[row.id] ?? { avgWorkPrice: 0, avgCC: 0, avgLossLom: 0, avgLossChistota: 0 };
      
      const customLoss = input.customLoss !== '' ? parseUserInputPercent(input.customLoss) : null;
      
      const lossClient = customLoss !== null 
        ? customLoss 
        : (priceType === 'Лом' ? avgs.avgLossLom : avgs.avgLossChistota);

      const rowPurity = parseNum(row.rawRows[0]?.['Проба']) || 585;
      const safeLoss = lossClient >= 1 ? 0.9999 : lossClient;
      const equivalentMetalMass = isActive ? (massDeal / (1 - safeLoss)) * (rowPurity / basePurity) : 0;

      calcResults[row.id] = {
        input,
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
      };
    });

    // Pass 2: Micro-level scoring and final calculations
    calculatorRows.forEach((row) => {
      const res = calcResults[row.id];
      const groupScoring = scoringMap.get(row.analyticalGroupName) || [];

      let matchedTier: ScoringRow | undefined;
      let localLimitMargin = 0;
      
      if (groupScoring.length > 0) {
        matchedTier = groupScoring.find((s: ScoringRow) => totalEvalMass >= parseNum(s['Сумма']));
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
      const activeDiscount = res.input.manualDiscount !== '' ? parseUserInputPercent(res.input.manualDiscount) : scoringDiscount;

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

      Object.assign(res, {
        sumDeal: res.avgs.avgWorkPrice * res.massDeal * (1 - activeDiscount),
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
      });
    });

    return calcResults;
  },[
    calculatorRows,
    currentInputs,
    weightedAverages,
    scoring,
    constData,
    historyMass,
    priceType,
    marginWithMetal
  ]);

  const totalMetrics = useMemo<TotalMetrics>(() => {
    let totalSum = 0;
    let totalRevenue = 0;
    let totalGrossMargin = 0;
    let totalMass = 0;
    let totalRevenueWithMetal = 0;
    let totalVirtualRevenueWithMetal = 0;
    let totalVirtualMarginRaw = 0;
    let totalLossMass = 0;
    let totalEqMass = 0;

    Object.values(dealCalculations).forEach((res) => {
      if (res.isActive) {
        totalSum += res.sumDeal;
        totalRevenue += res.revenue;
        totalGrossMargin += res.margin;
        totalMass += res.massDeal;
        totalEqMass += res.equivalentMetalMass;
        totalRevenueWithMetal += res.revenue + (res.massDeal * res.baseMetal);
        
        const virtualWorkRevenue = parseNum(constData['НДС Россия']) > 0 ? (res.avgs.avgWorkPrice * res.massDeal * (1 - res.scoringDiscount)) / parseNum(constData['НДС Россия']) : 0;
        const virtualRevenue = virtualWorkRevenue + (res.massDeal * res.lossClient * res.baseMetal);
        totalVirtualMarginRaw += virtualRevenue - res.cost;
        totalVirtualRevenueWithMetal += virtualRevenue + (res.massDeal * res.baseMetal);
        
        totalLossMass += res.massDeal * res.lossClient;
      }
    });

    const delivery = parseNum(deliveryCost);
    
    const grossProfitability = totalRevenueWithMetal > 0 ? totalGrossMargin / totalRevenueWithMetal : 0;
    const netMargin = totalGrossMargin - delivery;
    const netProfitability = totalRevenueWithMetal > 0 ? netMargin / totalRevenueWithMetal : 0;
    const netProfitabilityWithMetal = netProfitability;
      
    const netVirtualMargin = totalVirtualMarginRaw - delivery;
    const virtualProfitability = totalVirtualRevenueWithMetal > 0 ? netVirtualMargin / totalVirtualRevenueWithMetal : 0;

    const avgLoss = totalMass > 0 ? totalLossMass / totalMass : 0;

    return {
      dealSum: totalSum,
      dealMass: totalMass,
      grossMargin: totalGrossMargin,
      grossProfitability,
      netMargin,
      netProfitability,
      netProfitabilityWithMetal,
      virtualProfitability,
      avgLoss,
      equivalentMetalMass: totalEqMass,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Фаза 6: спорная зависимость useMemo (не трогать до golden-master)
  }, [dealCalculations, deliveryCost, marginWithMetal, constData]);

  const dominantTermData = useMemo<DominantTermData>(() => {
    const termObj = terms.find((t: TermsRow) => 
      t['Договор']?.trim() === 'Подряд' && 
      t['Условия']?.trim() === '1.Предоплата'
    );

    return {
      limitMargin: termObj ? parsePercent(termObj['Маржа Граничная Усл']) : 0,
      targetMargin: termObj ? parsePercent(termObj['Маржа Целевая Усл']) : 0,
    };
  }, [terms]);

  const paymentScheduleItems = useMemo<PaymentScheduleItem[]>(() => {
    if (totalMetrics.dealSum === 0) return [];
    
    return [
      {
        label: 'На дату отгрузки',
        value: formatMoney(totalMetrics.dealSum),
      }
    ];
  }, [totalMetrics.dealSum]);

  const contractMetalItems = useMemo<PaymentScheduleItem[]>(() => {
    if (totalMetrics.dealSum === 0) return [];
    return [
      {
        label: 'На дату заказа',
        value: `${formatNumStr(totalMetrics.equivalentMetalMass)} г`,
      }
    ];
  }, [totalMetrics.equivalentMetalMass, totalMetrics.dealSum]);

  const paymentScheduleTopContent = useMemo(() => {
    if (totalMetrics.dealSum === 0) return null;
    return (
      <div className="flex flex-col gap-3">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Масса металла ({priceType})
          </p>
          <p className="text-lg font-bold tracking-tight text-slate-900">
            {formatNumStr(totalMetrics.equivalentMetalMass)} г
          </p>
        </div>
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Средние потери
          </p>
          <p className="text-lg font-bold tracking-tight text-slate-900">
            {formatPercent(totalMetrics.avgLoss)}
          </p>
        </div>
      </div>
    );
  }, [totalMetrics.equivalentMetalMass, totalMetrics.avgLoss, priceType, totalMetrics.dealSum]);

  // --- MODALS DATA & EXPORT ---

  const priceListTable = useMemo(() => {
    const map = new Map<string, { analyticalGroup: string, priceGroup: string, sumPriceWeighted: number, sumShare: number }>();
    exportData.forEach(r => {
      const metal = r['Металл']?.toLowerCase() || '';
      const purity = r['Проба'] || '';
      const isGold585 = metal.includes('золото') && purity === '585';
      const isGold375 = metal.includes('золото') && purity === '375';

      if (!isGold585 && !isGold375) return;
      if (!isNotZeroGroup(r['АналитическаяГруппа']) || !isNotZeroGroup(r['Группа прайс'])) return;
      if (r['АналитическаяГруппа'] === 'Бриллианты') return;
      
      const key = `${r['АналитическаяГруппа']}_${r['Группа прайс']}`;
      if (!map.has(key)) {
        map.set(key, { analyticalGroup: r['АналитическаяГруппа'] || '', priceGroup: r['Группа прайс'] || '', sumPriceWeighted: 0, sumShare: 0 });
      }
      const entry = map.get(key)!;
      const price = parseNum(r['Прайс Подряд']);
      const share = parseNum(r['Доля ДКП']);
      
      entry.sumPriceWeighted += price * share;
      entry.sumShare += share;
    });

    let evalSumAll = parseNum(historyMass);
    calculatorRows.forEach(row => {
       const calc = dealCalculations[row.id];
       if (calc && calc.isActive) {
          evalSumAll += calc.massDeal;
       }
    });

    const scoringMap = new Map<string, ScoringRow[]>();
    scoring.forEach(s => {
      if (s['Договор'] === 'Подряд') {
        const group = s['АналитическаяГруппа'] || s['Группа'];
        if (group) {
          if (!scoringMap.has(group)) scoringMap.set(group,[]);
          scoringMap.get(group)!.push(s);
        }
      }
    });
    scoringMap.forEach(arr => arr.sort((a, b) => parseNum(b['Сумма']) - parseNum(a['Сумма'])));

    const lossClientLom = parsePercent(constData['Потери клиенты Лом']);
    const lossClientChistota = parsePercent(constData['Потери клиенты Чистота']);
    const defaultLoss = priceType === 'Лом' ? lossClientLom : lossClientChistota;

    return Array.from(map.values())
      .map(e => {
        const avgPrice = e.sumShare > 0 ? e.sumPriceWeighted / e.sumShare : 0;
        
        let scoringDiscount = 0;
        const groupScoring = scoringMap.get(e.analyticalGroup) || [];
        if (groupScoring.length > 0) {
          const matchedTier = groupScoring.find((s: ScoringRow) => evalSumAll >= parseNum(s['Сумма'])) ?? groupScoring[groupScoring.length - 1];
          scoringDiscount = parsePercent(matchedTier['Скидка %'] ?? matchedTier['Скидка']);
        }

        const finalPrice = avgPrice * (1 - scoringDiscount);

        return { ...e, avgPrice, scoringDiscount, finalPrice, defaultLoss };
      })
      .filter(e => e.avgPrice > 0)
      .sort((a, b) => {
        const aCmp = a.analyticalGroup.localeCompare(b.analyticalGroup, 'ru');
        if (aCmp !== 0) return aCmp;
        return a.priceGroup.localeCompare(b.priceGroup, 'ru');
      });
  }, [exportData, calculatorRows, dealCalculations, historyMass, scoring, priceType, constData]);

  const scoringPivotTable = useMemo(() => {
    const contractScoring = scoring.filter(s => s['Договор'] === 'Подряд');
    const rawTiers = Array.from(new Set(contractScoring.map(s => parseNum(s['Сумма'])))).sort((a, b) => a - b);
    
    const formatShort = (num: number) => {
      if (num >= 100 && num < 1000) {
        return (num / 1000).toString().replace('.', ',') + 'кг';
      }
      return num >= 1000 ? `${num / 1000}кг` : `${num}г`;
    };

    const columns = rawTiers.map((tier, i) => {
      const next = rawTiers[i + 1];
      let label = '';
      
      if (next) {
        label = `${formatShort(tier)} - ${formatShort(next)}`;
      } else {
        label = `От ${formatShort(tier)}`;
      }
      
      return { value: tier, label: `${i + 1}. ${label}` };
    });

    const groups = Array.from(new Set(contractScoring.map(s => s['АналитическаяГруппа'] || s['Группа']).filter(Boolean) as string[]));
    const pivot: Record<string, string | number | null>[] =[];
    groups.forEach(group => {
      const row: Record<string, string | number | null> = { group };
      columns.forEach(col => {
        const match = contractScoring.find(s => 
          (s['АналитическаяГруппа'] === group || s['Группа'] === group) && 
          parseNum(s['Сумма']) === col.value
        );
        
        if (match) {
          row[col.label] = parsePercent(match['Скидка %'] || match['Скидка']);
        } else {
          row[col.label] = null;
        }
      });
      pivot.push(row);
    });
    return { columns, pivot };
  }, [scoring]);

  const handleExportPDF = async (type: 'Calculator' | 'Scoring' | 'PriceList') => {
    setIsExportingPdf(true);
    try {
      if (type === 'Calculator') {
        const activeRows = calculatorRows.filter(r => dealCalculations[r.id]?.isActive);
        if (activeRows.length === 0) {
          toast.error("Нет активных строк для экспорта");
          return;
        }
        const groupedByMetal = new Map<string, ContractTableRowData[]>();
        activeRows.forEach(r => {
          if (!groupedByMetal.has(r.metal)) groupedByMetal.set(r.metal, []);
          groupedByMetal.get(r.metal)!.push({ ...r, calc: dealCalculations[r.id] });
        });
        await downloadContractSpecificationPDF(groupedByMetal, clientName, clientInn, totalMetrics);
      } else if (type === 'Scoring') {
        await downloadContractScoringPDF(scoringPivotTable);
      } else if (type === 'PriceList') {
        const evalSum = parseNum(historyMass) + Object.values(dealCalculations).reduce((acc, c) => acc + (c.isActive ? c.massDeal : 0), 0);
        await downloadContractPriceListPDF(priceListTable, evalSum, clientName, clientInn);
      }
      toast.success('PDF успешно сгенерирован');
    } catch (e) {
      console.error(e);
      toast.error('Ошибка генерации PDF');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportXLSX = async (type: 'Calculator' | 'Scoring' | 'PriceList') => {
    setIsExportingXlsx(true);
    try {
      if (type === 'Calculator') {
        const activeRows = calculatorRows.filter(r => dealCalculations[r.id]?.isActive);
        if (activeRows.length === 0) {
          toast.error("Нет активных строк для экспорта");
          return;
        }
        const groupedByMetal = new Map<string, ContractTableRowData[]>();
        activeRows.forEach(r => {
          if (!groupedByMetal.has(r.metal)) groupedByMetal.set(r.metal, []);
          groupedByMetal.get(r.metal)!.push({ ...r, calc: dealCalculations[r.id] });
        });
        await downloadContractSpecificationXLSX(groupedByMetal, clientName, clientInn, totalMetrics);
      } else if (type === 'Scoring') {
        await downloadContractScoringXLSX(scoringPivotTable);
      } else if (type === 'PriceList') {
        const evalSum = parseNum(historyMass) + Object.values(dealCalculations).reduce((acc, c) => acc + (c.isActive ? c.massDeal : 0), 0);
        await downloadContractPriceListXLSX(priceListTable, evalSum, clientName, clientInn);
      }
      toast.success('XLSX успешно сгенерирован');
    } catch (e) {
      console.error(e);
      toast.error('Ошибка генерации XLSX');
    } finally {
      setIsExportingXlsx(false);
    }
  };

  const handleExportInternalXLSX = async () => {
    setIsExportingXlsx(true);
    try {
      const activeRows = calculatorRows
        .filter(r => dealCalculations[r.id]?.isActive)
        .map(r => ({ ...r, calc: dealCalculations[r.id] }));

      if (activeRows.length === 0) {
        toast.error("Нет активных строк для экспорта");
        return;
      }

      await downloadContractInternalApprovalXLSX({
        rows: activeRows,
        client: { 
          name: clientName, 
          inn: clientInn, 
          shipment: historyMass, 
        },
        metrics: totalMetrics,
        dominantTerm: dominantTermData,
        delivery: deliveryCost
      });

      toast.success('Файл для согласования сформирован');
    } catch (e) {
      console.error('XLSX Error:', e);
      toast.error('Ошибка генерации файла');
    } finally {
      setIsExportingXlsx(false);
    }
  };

  // --- IMPORT EXCEL LOGIC ---
  const extractNumberFromCell = (cell: ExcelJS.Cell | undefined): number => {
    if (!cell || cell.value === null || cell.value === undefined) return 0;
    
    let rawValue = cell.value;
    
    if (typeof rawValue === 'object' && 'result' in rawValue) {
      rawValue = rawValue.result ?? 0;
    }
    
    if (typeof rawValue === 'object' && rawValue !== null && 'error' in rawValue) {
      return 0;
    }
  
    return parseNum(rawValue);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer);
      const ws = wb.worksheets[0];
      if (!ws) throw new Error("Файл пуст");

      const nextInputs = { ...useContractStore.getState().contractRowInputs };
      let updated = 0;
      let notFound = 0;

      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Пропускаем шапку

        const group = row.getCell(1).text?.trim();
        if (!group) return;

        const metal = row.getCell(2).text?.trim() || 'Золото';
        const purity = row.getCell(3).text?.trim() || '585';
        const mass = extractNumberFromCell(row.getCell(4));
        
        const lossCell = row.getCell(6);
        let customLoss = '';
        if (lossCell && lossCell.value !== null && lossCell.value !== undefined && lossCell.value !== '') {
          const lossVal = extractNumberFromCell(lossCell);
          customLoss = String(lossVal);
        }

        if (mass <= 0 && customLoss === '') return; // Игнорируем пустые строки

        const searchKey = `${metal} ${purity}_${group}`;
        const matchedRow = calculatorRows.find(r => r.id === searchKey);

        if (matchedRow) {
          const currentInput = nextInputs[matchedRow.id] || { manualDiscount: '', massPlan: '', customLoss: '' };
          
          let updatedInput = { ...currentInput };
          let hasChanges = false;

          if (mass > 0) {
            updatedInput.massPlan = String(mass);
            hasChanges = true;
          }
          if (customLoss !== '') {
            updatedInput.customLoss = customLoss;
            hasChanges = true;
          }

          if (hasChanges) {
            nextInputs[matchedRow.id] = updatedInput;
            updated++;
          }
        } else {
          notFound++;
        }
      });

      if (updated > 0) {
        pushHistory();
        useContractStore.getState().setContractRowInputs(nextInputs);
        toast.success(`Обновлены данные для ${updated} позиций${notFound > 0 ? `. Не найдено: ${notFound}` : ''}`);
      } else {
        toast.info(`Нет данных для обновления${notFound > 0 ? `. Не найдено: ${notFound}` : ''}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Ошибка при чтении файла");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // --- TANSTACK TABLE CONFIGURATION ---
  
  const tableData = useMemo<ContractTableRowData[]>(() => {
    let data = calculatorRows.map(r => ({ ...r, calc: dealCalculations[r.id] }));
    if (hideEmpty) {
      data = data.filter(r => r.calc.isActive);
    }
    return data;
  }, [calculatorRows, dealCalculations, hideEmpty]);

  const columnHelper = createColumnHelper<ContractTableRowData>();

  const columns = useMemo(() =>[
    columnHelper.accessor('metal', {
      header: 'Металл',
      cell: info => (
        <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-600 text-[11px] font-semibold rounded border border-slate-200 whitespace-nowrap">
          {info.getValue()}
        </span>
      ),
    }),
    columnHelper.accessor('groupName', {
      header: 'Группа',
      cell: info => {
        const value = info.getValue();
        return (
          <span 
            className="block w-full truncate font-medium text-slate-800 text-[13px]" 
            title={value}
          >
            {value}
          </span>
        );
      },
    }),
    columnHelper.display({
      id: 'discount',
      header: 'Скидка',
      cell: info => {
        const calc = info.row.original.calc;
        const calcInput = calc.input;
        
        const displayValue = calcInput.manualDiscount !== '' 
          ? calcInput.manualDiscount 
          : (calc.scoringDiscount * 100).toFixed(1);

        return (
          <div className="flex flex-col">
            <EditableNumberCell 
              value={displayValue}
              onChange={(newVal) => {
                const current = useContractStore.getState().contractRowInputs[info.row.original.id] || calcInput;
                useContractStore.getState().setContractRowInput(info.row.original.id, { ...current, manualDiscount: newVal });
              }}
              onPushHistory={pushHistory}
              disabled={false} 
              stepBase={calc.scoringDiscount * 100} 
              suffix="%"
              variant="percent"
            />
            
            <div className="h-[18px] flex justify-end items-start mt-0.5">
              <span className="text-[11px] font-medium text-slate-500 text-right pr-1 leading-none">
                Скор: {formatPercent(calc.scoringDiscount)}
              </span>
            </div>
          </div>
        );
      },
    }),
    columnHelper.display({
      id: 'massPlan',
      header: 'Масса План',
      cell: info => {
        const calc = info.row.original.calc;
        return (
          <EditableNumberCell 
            value={calc.input.massPlan}
            onChange={(newVal) => {
              const current = useContractStore.getState().contractRowInputs[info.row.original.id] || calc.input;
              useContractStore.getState().setContractRowInput(info.row.original.id, { ...current, massPlan: newVal });
            }}
            onPushHistory={pushHistory}
            disabled={false} 
            stepBase={0} 
            quickAdds={[50, 100, 200]} 
            suffix="г"
            variant="mass"
          />
        );
      },
    }),
    columnHelper.display({
      id: 'factMass',
      header: 'Масса',
      cell: info => {
        const calc = info.row.original.calc;
        return (
          <div className="text-right">
            {calc.isActive ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold text-slate-800">{formatNumStr(calc.massDeal)}</span>
                <span className="text-[10px] font-medium text-slate-500">Потери: {formatPercent(calc.lossClient)}</span>
              </div>
            ) : '-'}
          </div>
        );
      },
    }),
    columnHelper.display({
      id: 'factSum',
      header: 'Сумма за работу',
      cell: info => {
        const calc = info.row.original.calc;
        const pricePerGram = calc.massDeal > 0 ? calc.sumDeal / calc.massDeal : 0;

        return (
          <div className="text-right">
            {calc.isActive ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold text-slate-800">{formatMoney(calc.sumDeal)}</span>
                <span className="text-[10px] font-medium text-slate-500">{formatMoney(pricePerGram)} /гр</span>
              </div>
            ) : '-'}
          </div>
        );
      },
    }),
    columnHelper.display({
      id: 'margin',
      header: 'Маржа',
      cell: info => {
        const calc = info.row.original.calc;
        if (!calc.isActive) return <div className="text-right">-</div>;

        let marginClass = "text-slate-800";
        let pctClass = "text-slate-500";
        let wrapperClass = "flex flex-col gap-0.5 items-end";
        
        const isManualViolation = calc.finalDiscount > calc.scoringDiscount;
        const isNegative = calc.margin < 0; 
        
        if (isNegative) {
          marginClass = "text-white";
          pctClass = "text-white/90";
          wrapperClass = "flex flex-col gap-0.5 items-end bg-red-600 border border-red-700 px-2 py-1 -mr-2 rounded-md shadow-sm";
        } else if (calc.profitability < calc.localLimitMargin && isManualViolation) {
          marginClass = "text-rose-700";
          pctClass = "text-rose-700";
          wrapperClass = "flex flex-col gap-0.5 items-end bg-rose-100 border border-rose-200 px-2 py-1 -mr-2 rounded-md";
        }

        return (
          <div className={wrapperClass}>
            <span className={`text-[13px] font-bold ${marginClass}`}>{formatMoney(calc.margin)}</span>
            <span className={`text-[10px] font-bold ${pctClass}`}>
              {formatPercent(calc.profitability)}
            </span>
          </div>
        );
      },
    }),
  ], [columnHelper, pushHistory]);

  const table = useReactTable({
    data: tableData,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  // --- VIRTUALIZER SETUP ---
  const tableContainerRef = useRef<HTMLDivElement>(null);
  
  const { rows } = table.getRowModel();
  
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 56,
    overscan: 5,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0;
  const paddingBottom = virtualRows.length > 0 ? totalSize - virtualRows[virtualRows.length - 1].end : 0;

  const searchValue = table.getColumn('groupName')?.getFilterValue() as string;
  useEffect(() => {
    rowVirtualizer.scrollToOffset(0);
  }, [rows.length, grouping, hideEmpty, selectedMetals, searchValue, rowVirtualizer]);

  const handleApplyMassAction = useCallback(() => {
    const visibleIds = table.getRowModel().rows.map(r => r.original.id);
    if (visibleIds.length === 0) {
      toast.error('Нет видимых строк для применения');
      return;
    }
    applyMassAction(visibleIds, dealCalculations, constData);
    toast.success('Массовое действие применено');
  }, [table, applyMassAction, dealCalculations, constData]);

  const handleGlobalMassApply = useCallback((val: string) => {
    if (!val) return;
    const visibleIds = table.getRowModel().rows.map(r => r.original.id);
    if (visibleIds.length === 0) return;
    applyGlobalMass(visibleIds, val);
    setGlobalMass('');
    toast.success('Общая масса применена');
  }, [table, applyGlobalMass]);

  const handleGlobalLossApply = useCallback((val: string) => {
    if (!val) return;
    const visibleIds = table.getRowModel().rows.map(r => r.original.id);
    if (visibleIds.length === 0) return;
    applyGlobalLoss(visibleIds, val);
    setMassActionLoss('');
    toast.success('Общие потери применены');
  }, [table, applyGlobalLoss, setMassActionLoss]);

  const handleRefresh = useCallback(() => {
    startTransition(() => {
      resetFilters();
      table.getColumn('groupName')?.setFilterValue('');
      setGlobalMass('');
      setMassActionLoss('');
    });
    toast.success('Фильтры сброшены');
  }, [resetFilters, table, setMassActionLoss]);

  const handleResetAll = useCallback(async () => {
    const confirmed = await confirmDialog({
      title: 'Очистка сделки',
      description: 'Вы уверены, что хотите полностью очистить сделку, включая профиль клиента?',
      confirmText: 'Очистить',
      type: 'danger'
    });
    if (confirmed) {
      startTransition(() => {
        useAppStore.getState().resetProfile();
        useContractStore.getState().resetDeal();
        table.getColumn('groupName')?.setFilterValue('');
        setGlobalMass('');
        setMassActionLoss('');
      });
      
      toast.promise(fetchAllSheets(), {
        loading: 'Очистка сделки и обновление справочников...',
        success: 'Сделка очищена, справочники обновлены',
        error: 'Сделка очищена, но справочники не удалось обновить (ошибка сети)'
      });
    }
  }, [table, setMassActionLoss]);

  const clientProfilePanel = (
    <div className="flex flex-col gap-5 w-64">
      <div className="flex flex-col gap-3">
        <h4 className="border-b border-slate-100 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Реквизиты
        </h4>
        <input
          type="text"
          placeholder="Название клиента"
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400 focus:bg-white transition-colors"
        />
        <input
          type="text"
          placeholder="ИНН"
          value={clientInn}
          onChange={(e) => setClientInn(e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400 focus:bg-white transition-colors"
        />
      </div>
      <div className="flex flex-col gap-3">
        <h4 className="border-b border-slate-100 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          История отгрузок (45 дней)
        </h4>
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-slate-500">Общая масса подряд</label>
          <div className="relative">
            <NumberInput value={historyMass} onChange={setHistoryMass} variant="mass" placeholder="0" className="bg-slate-50 pr-8 py-1.5" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">г</span>
          </div>
        </div>
      </div>
    </div>
  );

  const headerNode = (
    <header className="flex flex-shrink-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between lg:px-6">
      <h1 className="text-xl font-bold tracking-tight text-slate-900 lg:text-2xl">
        Калькулятор сделки Подряд
      </h1>
      <div className="flex flex-wrap items-center gap-3">
        
        <div className="inline-flex items-stretch rounded-lg border border-slate-400 bg-slate-50 shadow-sm overflow-hidden transition-all">
          <button 
            onClick={() => fileInputRef.current?.click()} 
            type="button" 
            className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-slate-900 border-r border-slate-300 bg-transparent hover:bg-slate-200/50 transition-colors"
          >
            <Icons.FileUp className="h-4 w-4 text-slate-600" /> 
            Импорт
          </button>
          
          <UiPopover
            className="flex items-stretch [&>button]:h-full [&>button]:px-1.5 [&>button]:py-0 [&>button]:border-none [&>button]:shadow-none [&>button]:rounded-none [&>button]:bg-transparent hover:[&>button]:bg-slate-200/50 [&>button]:transition-colors"
            label={<Icons.ChevronDown className="h-4 w-4 text-slate-600" />}
            panel={(close) => (
              <div className="flex flex-col min-w-[150px] p-0.5">
                <button 
                  onClick={() => {
                    const visibleRows = table.getRowModel().rows.map(r => r.original);
                    downloadContractImportTemplateXLSX(visibleRows);
                    close();
                  }} 
                  className="text-left px-3 py-1.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                >
                  Скачать шаблон
                </button>
              </div>
            )}
          />
        </div>

        <button 
          onClick={() => openModal('export')} 
          type="button" 
          className="flex items-center gap-2 rounded-lg border border-slate-400 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-900 shadow-sm transition-all hover:bg-slate-100"
        >
          <Icons.FileDown className="h-4 w-4 text-slate-600" /> 
          Экспорт
        </button>

        <UiPopover
          label={
            <div className="flex items-center gap-2">
              <Icons.Table className="h-4 w-4 text-slate-400" /> 
              <span className="font-semibold text-slate-700">Прайс</span>
            </div>
          }
          panel={(close) => (
            <div className="flex flex-col min-w-[160px] gap-1 p-1">
              <button 
                onClick={() => { openModal('price'); close(); }}
                className="text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
              >
                Прайс-лист
              </button>
              <button 
                onClick={() => { openModal('scoring'); close(); }}
                className="text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
              >
                Скоринг
              </button>
            </div>
          )}
        />
        
        <UiPopover
          label={
            <UiTooltip content="Профиль клиента">
              <span className="relative flex items-center justify-center gap-2 w-32">
                {clientName ? (
                  <>
                    <Icons.User className="h-4 w-4 text-slate-500 shrink-0" />
                    <span className="truncate font-semibold text-slate-700">{clientName}</span>
                    <span className="absolute -right-2 -top-1 h-2 w-2 rounded-full bg-slate-800 ring-2 ring-white"></span>
                  </>
                ) : (
                  <span className="truncate font-semibold text-slate-700">Профиль клиента</span>
                )}
              </span>
            </UiTooltip>
          }
          panel={clientProfilePanel}
          className="flex-shrink-0"
        />

        <UiPopover
          label={
            <UiTooltip content="Дополнительные затраты без НДС">
              <span className="flex items-center justify-center gap-2 w-28">
                <Icons.Calculator className="h-4 w-4 text-slate-500 shrink-0" />
                <span className="truncate font-semibold text-slate-700">
                  {parseNum(deliveryCost) > 0 ? formatMoney(deliveryCost) : 'Затраты'}
                </span>
              </span>
            </UiTooltip>
          }
          panel={
            <div className="p-3 w-64 flex flex-col gap-2">
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Доставка за счёт компании
              </label>
              <div className="relative">
                <NumberInput
                  value={deliveryCost}
                  onChange={setDeliveryCost}
                  variant="currency"
                  placeholder="0"
                  className="bg-slate-50 pr-8"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₽</span>
              </div>
            </div>
          }
          className="flex-shrink-0"
        />
      </div>
    </header>
  );

  const filtersNode = (
    <div className="flex flex-col bg-white p-2 rounded-lg border border-slate-200 shadow-sm flex-shrink-0">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <div className="relative min-w-[180px] w-40">
            <Icons.Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Поиск по группе..."
              value={(table.getColumn('groupName')?.getFilterValue() as string) ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                startTransition(() => {
                  table.getColumn('groupName')?.setFilterValue(val);
                });
              }}
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400"
            />
          </div>
          
          <UiTooltip content={selectedMetals.join(', ') || 'Не выбрано'}>
            <div ref={metalWrapRef} className="relative">
              <button onClick={() => setMetalMenuOpen(!metalMenuOpen)} className="flex items-center gap-2 px-3 py-1.5 border border-slate-200 rounded-md hover:bg-slate-50 w-[160px] justify-between transition-colors">
                <div className="flex items-center gap-2 overflow-hidden">
                  <div className="w-2 h-2 rounded-full bg-slate-400 shrink-0"></div>
                  
                  {selectedMetals.length === 1 ? (
                    <span className="text-slate-900 font-semibold text-[13px] truncate">
                      {selectedMetals[0]}
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-600 font-medium text-[13px]">Металлы</span>
                      {selectedMetals.length > 0 && (
                        <span className="flex items-center justify-center bg-slate-200 text-slate-800 text-[10px] font-bold h-4 w-4 rounded-full">
                          {selectedMetals.length}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <Icons.ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
              {metalMenuOpen && (
                <div className="absolute left-0 top-full z-50 mt-1 flex w-56 flex-col gap-1 rounded-xl border border-slate-200 bg-white py-2 shadow-lg">
                  {METAL_OPTIONS.map((metal) => (
                    <label key={metal} onClick={(e) => e.stopPropagation()} className="flex cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-slate-50">
                      <input type="checkbox" checked={selectedMetals.includes(metal)} onChange={() => toggleMetal(metal)} className="h-4 w-4 cursor-pointer accent-slate-600" />
                      <span className="text-sm font-medium text-slate-600">{metal}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </UiTooltip>

          <UiTooltip content={`Группировка: ${grouping}`}>
            <div className="w-[180px]">
              <UiListbox
                value={grouping}
                onChange={handleGroupingSelect}
                options={[
                  { value: 'Аналитическая группа', label: 'Аналитическая' },
                  { value: 'Прайсовая группа', label: 'Прайсовая' },
                  { value: 'Группа Рарус', label: 'Рарус' }
                ]}
                icon={<Icons.Database className="w-4 h-4" />}
              />
            </div>
          </UiTooltip>
        </div>

        <div className="border-l border-slate-200 pl-4 flex items-center gap-4 shrink-0">
        
          <UiTooltip content="Вид прайса">
            <div className="w-32">
              <UiListbox
                value={priceType}
                onChange={(val) => setPriceType(val as 'Лом' | 'Чистота')}
                options={[
                  { value: 'Лом', label: 'Лом' },
                  { value: 'Чистота', label: 'Чистота' }
                ]}
              />
            </div>
          </UiTooltip>
          <UiTooltip content="Скрыть строки с пустой суммой">
            <label className="flex items-center gap-2 cursor-pointer group">
              <input 
                type="checkbox" 
                className="sr-only" 
                checked={hideEmpty} 
                onChange={(e) => {
                  const isChecked = e.target.checked;
                  startTransition(() => {
                    setHideEmpty(isChecked);
                  });
                }} 
              />
              <div className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${hideEmpty ? 'bg-slate-800' : 'bg-slate-200 group-hover:bg-slate-300'}`}>
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${hideEmpty ? 'translate-x-4.5' : 'translate-x-1'}`} />
              </div>
              <span className="text-sm font-medium text-slate-600 whitespace-nowrap">Скрыть пустые</span>
            </label>
          </UiTooltip>

          <button 
            onClick={() => setIsPanelOpen(!isPanelOpen)} 
            type="button" 
            className={`relative flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all shadow-sm ${isPanelOpen ? 'bg-slate-800 border-slate-800 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`}
          >
            <Icons.Settings className={`h-4 w-4 ${isPanelOpen ? 'text-slate-300' : 'text-slate-400'}`} /> Параметры
            
            {(massActionValue) && (
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-slate-800 ring-2 ring-white"></span>
            )}
          </button>
        </div>

        <div className="ml-auto flex items-center shrink-0 gap-3">
          <div className="flex items-center bg-slate-100 rounded-md p-0.5 border border-slate-200">
            <UiTooltip content="Отменить ввод">
              <button onClick={undo} disabled={past.length === 0} className={`p-1.5 rounded-sm transition-colors ${past.length === 0 ? 'opacity-50 cursor-not-allowed text-slate-400' : 'text-slate-700 hover:bg-white hover:shadow-sm'}`}>
                <Icons.Undo className="w-4 h-4" />
              </button>
            </UiTooltip>
            <div className="w-px h-4 bg-slate-300 mx-0.5" />
            <UiTooltip content="Повторить ввод">
              <button onClick={redo} disabled={future.length === 0} className={`p-1.5 rounded-sm transition-colors ${future.length === 0 ? 'opacity-50 cursor-not-allowed text-slate-400' : 'text-slate-700 hover:bg-white hover:shadow-sm'}`}>
                <Icons.Redo className="w-4 h-4" />
              </button>
            </UiTooltip>
            <div className="w-px h-4 bg-slate-300 mx-0.5" />
            <UiTooltip content="Сбросить фильтры">
              <button onClick={handleRefresh} className="p-1.5 rounded-sm transition-colors text-slate-700 hover:bg-white hover:shadow-sm">
                <Icons.Refresh className="w-4 h-4" />
              </button>
            </UiTooltip>
            <div className="w-px h-4 bg-slate-300 mx-0.5" />
            <UiTooltip content="Очистить все данные сделки">
              <button onClick={handleResetAll} className="p-1.5 rounded-sm transition-colors text-rose-600 hover:bg-white hover:shadow-sm">
                <Icons.Trash className="w-4 h-4" />
              </button>
            </UiTooltip>
          </div>
        </div>
      </div>

      <div className={`grid transition-all duration-300 ease-in-out ${isPanelOpen ? 'grid-rows-[1fr] opacity-100 mt-3' : 'grid-rows-[0fr] opacity-0 mt-0'}`}>
        <div className="overflow-hidden">
          <div className="flex items-center gap-4 p-2 bg-slate-50 border border-slate-200 rounded-lg w-full shadow-sm">
            
            <UiTooltip content="Установить массу для всех видимых строк">
              <div className="w-24 shrink-0">
                <NumberInput
                  value={globalMass}
                  onChange={setGlobalMass}
                  onBlur={handleGlobalMassApply}
                  variant="mass"
                  placeholder="Масса"
                  className="h-8 py-1 px-2 text-[13px] font-semibold text-slate-800 border border-slate-300 rounded-md focus:ring-1 focus:ring-slate-400 focus:border-slate-400 outline-none bg-white shadow-sm"
                />
              </div>
            </UiTooltip>

            <UiTooltip content="Установить потери для всех видимых строк">
              <div className="w-24 shrink-0">
                <NumberInput
                  value={massActionLoss}
                  onChange={setMassActionLoss}
                  onBlur={handleGlobalLossApply}
                  variant="percent"
                  placeholder="Потери %"
                  className="h-8 py-1 px-2 text-[13px] font-semibold text-slate-800 border border-slate-300 rounded-md focus:ring-1 focus:ring-slate-400 focus:border-slate-400 outline-none bg-white shadow-sm"
                />
              </div>
            </UiTooltip>
            
            <div className="w-px h-6 bg-slate-300 mx-1" />

            <div className="flex items-center gap-2">
              <UiTooltip content="Параметр расчета скидки">
                <div className="flex items-center bg-white border border-slate-300 rounded-md p-0.5 shadow-sm focus-within:border-slate-400 transition-colors">
                  
                  <div className="w-[155px] shrink-0">
                    <UiListbox
                      value={massActionType}
                      onChange={(val) => setMassActionType(val as 'discount' | 'margin' | 'price')}
                      options={[
                        { value: 'margin', label: 'Целевая маржа' },
                        { value: 'discount', label: 'Общая скидка' },
                        { value: 'price', label: 'Плановая цена' },
                      ]}
                      className="border-none shadow-none" 
                    />
                  </div>
                  
                  <div className="h-4 w-px bg-slate-200 mx-1 shrink-0" />
                  
                  <div className="w-16 shrink-0">
                    <NumberInput 
                      value={massActionValue}
                      onChange={setMassActionValue}
                      variant={massActionType === 'price' ? 'currency' : 'percent'}
                      placeholder="0.0" 
                      className="w-full bg-transparent py-1 px-1 text-right text-[13px] font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-300 border-none focus:ring-0 shadow-none" 
                    />
                  </div>
                  
                  <span className="px-1 text-[11px] font-bold text-slate-400 w-10 text-center shrink-0">
                    {massActionType === 'price' ? '₽/гр' : '%'}
                  </span>
                </div>
              </UiTooltip>

              <button 
                onClick={handleApplyMassAction}
                className="px-4 py-1.5 bg-transparent border-2 border-slate-700 text-slate-800 text-[11px] font-bold uppercase tracking-widest rounded-md hover:bg-slate-800 hover:text-white transition-colors shadow-sm active:scale-95 shrink-0"
              >
                Применить
              </button>
              
              <div className="w-px h-6 bg-slate-300 mx-1 shrink-0" />
              
              <UiTooltip content="Учитывать стоимость металла в расчете маржинальности">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    className="sr-only" 
                    checked={marginWithMetal} 
                    onChange={(e) => setMarginWithMetal(e.target.checked)} 
                  />
                  <div className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${marginWithMetal ? 'bg-slate-800' : 'bg-slate-200 group-hover:bg-slate-300'}`}>
                    <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${marginWithMetal ? 'translate-x-4.5' : 'translate-x-1'}`} />
                  </div>
                  <span className="text-sm font-medium text-slate-600 whitespace-nowrap">Маржа с Ме</span>
                </label>
              </UiTooltip>

              <UiTooltip content="В разработке">
                <label className="flex items-center gap-2 cursor-not-allowed group opacity-50 ml-2">
                  <input 
                    type="checkbox" 
                    className="sr-only" 
                    disabled
                    checked={false} 
                  />
                  <div className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors bg-slate-200">
                    <span className="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform translate-x-1" />
                  </div>
                  <span className="text-sm font-medium text-slate-600 whitespace-nowrap">Акция</span>
                </label>
              </UiTooltip>
            </div>

          </div>
        </div>
      </div>
    </div>
  );

  const tableColGroup = (
    <colgroup>
      <col className="w-28" />
      <col className="w-auto" />
      <col className="w-28" />
      <col className="w-32" />
      <col className="w-24" />
      <col className="w-36" />
      <col className="w-32" />
    </colgroup>
  );

  const tableHeaderContent = (
    <>
      <tr>
        <th colSpan={4} className="py-1.5 px-3 border-b border-r border-slate-200 bg-white"></th>
        <th colSpan={3} className="py-1.5 px-3 text-center text-[11px] font-bold text-slate-800 uppercase tracking-wider bg-slate-200 border-b border-slate-300">Итоги по сделке</th>
      </tr>
      {table.getHeaderGroups().map(headerGroup => (
        <tr key={headerGroup.id}>
          {headerGroup.headers.map((header, index) => {
            const isFactZone = index >= 4;
            const isLast = index === headerGroup.headers.length - 1;
            
            const bgClass = isFactZone ? 'bg-[#eaeff5]' : 'bg-white';
            const borderClass = isLast ? 'border-b border-slate-200' : 'border-b border-r border-slate-200';
            
            return (
              <th 
                key={header.id} 
                className={`py-2 px-2 text-[11px] font-semibold uppercase tracking-wider ${isFactZone ? 'text-slate-800' : 'text-slate-500'} ${bgClass} ${borderClass}`}
              >
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </th>
            );
          })}
        </tr>
      ))}
    </>
  );

  const sidebarNode = (
    <>
      <DealHealthWidget
        factMargin={totalMetrics.netProfitabilityWithMetal || 0}
        scoringMargin={totalMetrics.virtualProfitability}
        limitMargin={dominantTermData.limitMargin}
        targetMargin={dominantTermData.targetMargin}
        isDealEmpty={totalMetrics.dealSum === 0}
      />
      <SummaryBoard totalMetrics={totalMetrics} />
      {(paymentScheduleItems.length > 0 || contractMetalItems.length > 0) && (
        <PaymentScheduleWidget 
          paymentItems={paymentScheduleItems}
          metalItems={contractMetalItems}
          avgLoss={totalMetrics.avgLoss}
          showMetal={true}
        />
      )}
    </>
  );

  const modalsNode = (
    <>
      <input 
        type="file" 
        ref={fileInputRef} 
        accept=".xlsx" 
        className="hidden" 
        onChange={handleFileUpload} 
      />

      <Modal open={activeModal === 'export'} onClose={() => setActiveModal(null)} title="Экспорт Спецификации" maxWidth="max-w-lg">
        <ClientEditBlock 
          clientName={clientName} 
          setClientName={setClientName} 
          clientInn={clientInn} 
          setClientInn={setClientInn} 
        />
        
        {!isModalReady ? (
          <TableSkeleton rows={4} />
        ) : (
          <div className="flex flex-col gap-6 mx-auto">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col gap-3 shadow-sm">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-2">Итоги для выгрузки</h3>
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-600">Общая масса:</span>
                <span className="text-sm font-bold text-slate-900 tabular-nums">{formatNumStr(totalMetrics.dealMass)} г</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-slate-600">Общая сумма за работу:</span>
                <span className="text-sm font-bold text-slate-900 tabular-nums">{formatMoney(totalMetrics.dealSum)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <button 
                onClick={handleExportInternalXLSX} 
                disabled={isExportingXlsx || isExportingPdf}
                className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-slate-800 rounded-xl hover:bg-slate-700 transition-colors shadow-md disabled:opacity-50 disabled:cursor-wait"
              >
                {isExportingXlsx ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Excel className="w-5 h-5" />}
                Внутреннее согласование (XLSX)
              </button>

              <div className="flex gap-3">
                <button 
                  onClick={() => handleExportPDF('Calculator')} 
                  disabled={isExportingPdf || isExportingXlsx}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-wait"
                >
                  {isExportingPdf ? <Icons.Spinner className="w-4 h-4" /> : <Icons.Pdf className="w-4 h-4" />}
                  PDF Спецификация
                </button>
                <button 
                  onClick={() => handleExportXLSX('Calculator')} 
                  disabled={isExportingXlsx || isExportingPdf}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-wait"
                >
                  {isExportingXlsx ? <Icons.Spinner className="w-4 h-4" /> : <Icons.Excel className="w-4 h-4" />}
                  XLSX Спецификация
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={activeModal === 'scoring'} onClose={() => setActiveModal(null)} title="Матрица Скоринга (Подряд)" footer={
        <div className="flex items-center justify-end w-full">
          <div className="flex gap-3">
            <button 
              onClick={() => handleExportPDF('Scoring')} 
              disabled={isExportingPdf || isExportingXlsx}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait"
            >
              {isExportingPdf ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Pdf className="w-5 h-5" />} PDF
            </button>
            <button 
              onClick={() => handleExportXLSX('Scoring')} 
              disabled={isExportingXlsx || isExportingPdf}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait"
            >
              {isExportingXlsx ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Excel className="w-5 h-5" />} XLSX
            </button>
          </div>
        </div>
      }>
        
        {!isModalReady ? (
          <TableSkeleton rows={8} />
        ) : (
          <div className="flex flex-col gap-8">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50">
                  <tr>
                    <th rowSpan={2} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-r border-slate-200 align-bottom">Аналитическая Группа</th>
                    <th rowSpan={2} className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-r border-slate-200 align-bottom text-right">Потери</th>
                    <th colSpan={scoringPivotTable.columns.length} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 text-center bg-slate-100/50">
                      Уровни скидок (по массе)
                    </th>
                  </tr>
                  <tr>
                    {scoringPivotTable.columns.map(col => (
                      <th key={col.label} className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right bg-slate-50">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scoringPivotTable.pivot.map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-800 border-b border-slate-100 border-r border-slate-100">{row.group}</td>
                      <td className="px-4 py-3 text-slate-500 border-b border-slate-100 border-r border-slate-100 text-right font-medium tabular-nums">
                        {formatPercent(priceType === 'Лом' ? parsePercent(constData['Потери клиенты Лом']) : parsePercent(constData['Потери клиенты Чистота']))}
                      </td>
                      {scoringPivotTable.columns.map(col => {
                        const baseVal = parseNum(row[col.label]);
                        return (
                          <td key={col.label} className="px-4 py-3 text-right border-b border-slate-100">
                            {baseVal !== 0 ? (
                              <span className="text-slate-900 font-bold tabular-nums">
                                {formatScoringValue(-baseVal)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={activeModal === 'price'} onClose={() => setActiveModal(null)} title="Прайс-лист (Подряд)" footer={
        <div className="flex gap-3">
          <button 
            onClick={() => handleExportPDF('PriceList')} 
            disabled={isExportingPdf || isExportingXlsx}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait"
          >
            {isExportingPdf ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Pdf className="w-5 h-5" />} PDF
          </button>
          <button 
            onClick={() => handleExportXLSX('PriceList')} 
            disabled={isExportingXlsx || isExportingPdf}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait"
          >
            {isExportingXlsx ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Excel className="w-5 h-5" />} XLSX
          </button>
        </div>
      }>
        <ClientEditBlock 
          clientName={clientName} 
          setClientName={setClientName} 
          clientInn={clientInn} 
          setClientInn={setClientInn} 
        />
        
        {!isModalReady ? (
          <TableSkeleton rows={10} />
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl max-w-5xl mx-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">Аналитическая Группа</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">Группа Прайс</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Потери</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Базовая работа</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Скидка</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Итоговая работа</th>
                </tr>
              </thead>
              <tbody>
                {priceListTable.map((row, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800 border-b border-slate-100">{row.analyticalGroup}</td>
                    <td className="px-4 py-3 text-slate-600 border-b border-slate-100">{row.priceGroup}</td>
                    <td className="px-4 py-3 text-slate-700 text-right tabular-nums border-b border-slate-100">{formatPercent(row.defaultLoss)}</td>
                    <td className="px-4 py-3 text-slate-700 text-right tabular-nums border-b border-slate-100">{formatMoney(row.avgPrice)}</td>
                    <td className="px-4 py-3 text-slate-800 font-bold text-right tabular-nums border-b border-slate-100">{formatScoringValue(-row.scoringDiscount)}</td>
                    <td className="px-4 py-3 text-slate-900 font-bold bg-slate-50/50 text-right tabular-nums border-b border-slate-100">{formatMoney(row.finalPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </>
  );

  return (
    <CalculatorLayout 
      header={headerNode}
      filters={filtersNode}
      table={
        <VirtualizedTable 
          tableContainerRef={tableContainerRef}
          table={table}
          colGroup={tableColGroup}
          headerContent={tableHeaderContent}
          renderRow={(row) => <MemoizedTableRow key={row.id} row={row} />}
          paddingTop={paddingTop}
          paddingBottom={paddingBottom}
          virtualRows={virtualRows}
          colCount={columns.length}
        />
      }
      sidebar={sidebarNode}
      modals={modalsNode}
    />
  );
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Фаза 2: client-edit-block-triplicated-identical (типизировать при выносе в shared)
const ClientEditBlock = ({ clientName, setClientName, clientInn, setClientInn }: any) => (
  <div className="flex gap-8 mb-6 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
    <div className="flex-1 flex items-center gap-3 border-b border-slate-200 pb-1 focus-within:border-slate-800 transition-colors">
      <Icons.User className="h-4 w-4 text-slate-400" />
      <div className="flex flex-col flex-1">
        <label className="text-[10px] font-bold uppercase text-slate-400">Наименование Клиента</label>
        <input 
          value={clientName} 
          onChange={e => setClientName(e.target.value)} 
          className="w-full bg-transparent py-1 text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-300" 
          placeholder="Введите название..." 
        />
      </div>
    </div>
    <div className="w-48 flex items-center gap-3 border-b border-slate-200 pb-1 focus-within:border-slate-800 transition-colors">
      <Icons.Building className="h-4 w-4 text-slate-400" />
      <div className="flex flex-col flex-1">
        <label className="text-[10px] font-bold uppercase text-slate-400">ИНН</label>
        <input 
          value={clientInn} 
          onChange={e => setClientInn(e.target.value)} 
          className="w-full bg-transparent py-1 text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-300" 
          placeholder="0000000000" 
        />
      </div>
    </div>
  </div>
);