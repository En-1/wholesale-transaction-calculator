/**
 * @file AgencyTab.tsx
 * @version 2.0.4
 * * --- CHANGELOG ---
 * v2.0.4: Production Release.
 * Полностью выверена структура компонента, устранены любые риски ReferenceError и TypeError.
 * Добавлен отказоустойчивый расчет сводного порядка расчетов (транши по массе и суммам).
 * v2.0.0: Feature Update. Обновлена шапка (новые иконки, затраты перенесены в верхнюю панель).
 * -----------------
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, startTransition } from 'react';
import { Disclosure, DisclosureButton, DisclosurePanel } from '@headlessui/react';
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
  type AgencyRowInputState,
  type ScoringRow,
  type TermsRow,
  UiPopover,
  UiTooltip,
  UiListbox,
  TableSkeleton,
  useApiStore,
  useAppStore,
  useAgencyStore,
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
  EditableSelectCell,
  EditableNumberCell,
  CalculatorLayout,
  VirtualizedTable,
  ClientEditBlock,
  useDealActions,
  PaymentScheduleWidget,
  createMemoizedRow,
  makeRowPatcher,
  METAL_BADGE_CLASS,
  GROUP_NAME_CLASS,
  type PaymentScheduleItem
} from './shared';
import {
  downloadAgencySpecificationPDF,
  downloadAgencySpecificationXLSX,
  downloadAgencyPriceListPDF,
  downloadAgencyPriceListXLSX,
  downloadAgencyInternalApprovalXLSX,
  downloadAgencyImportTemplateXLSX
} from './documents';
// Типы результата расчёта перенесены в ядро calc.ts (ADR-001, Фаза 2).
import type {
  CalculatorRowData as AgencyCalculatorRowData,
  AgencyWeightedAverage,
  AgencyCalcResult,
} from './calc';
import { clampLoss, metalPricePerGram, getBasePurity, getNds, extractNumberFromCell, buildScoringMap, pickTier, buildTrancheSchedule, buildCalculatorRows, buildRowKey, computeAgencyDeal } from './calc';

// ==========================================
// 1. TYPES
// ==========================================

export type { AgencyCalcResult };

interface DominantTermData {
  limitMargin: number;
  targetMargin: number;
}

export type AgencyTableRowData = AgencyCalculatorRowData & { calc: AgencyCalcResult };

/** Строка прайс-листа Агент (Фаза 4, фича 010): finalPrice без наценки, finalSum — с наценкой (шапка раскрывает). */
export interface AgencyPriceListRow {
  analyticalGroup: string;
  rarusGroup: string;
  sumPriceWeighted: number;
  sumLossWeighted: number;
  sumShare: number;
  loss585: number | null;
  price585: number | null;
  avgPrice: number;
  scoringDiscount: number;
  finalPrice: number;
  defaultLoss: number;
  finalSum: number;
}

// ==========================================
// 2. MICRO-COMPONENTS
// ==========================================

// Фаза 6 (фича 012): строка через общую фабрику createMemoizedRow (shared.tsx). factZoneStart=5;
// поля Агента (customLoss, paymentTerm, workSumWithMarkup; без sumPlan/promo).
const MemoizedTableRow = createMemoizedRow<AgencyTableRowData>(5, [
  (c) => c.input.massPlan,
  (c) => c.input.manualDiscount,
  (c) => c.input.customLoss,
  (c) => c.input.paymentTerm,
  (c) => c.isActive,
  (c) => c.massDeal,
  (c) => c.sumDeal,
  (c) => c.margin,
  (c) => c.profitability,
  (c) => c.finalDiscount,
  (c) => c.scoringDiscount,
  (c) => c.localLimitMargin,
  (c) => c.virtualProfitability,
  (c) => c.workSumWithMarkup,
]);

// ==========================================
// 3. MAIN TAB
// ==========================================

const METAL_OPTIONS = ['Золото 585', 'Золото 375'] as const;

// Фаза 6: columnHelper на уровне модуля — стабильная ссылка, `columns` useMemo не инвалидируется на ввод.
const columnHelper = createColumnHelper<AgencyTableRowData>();

// Фаза 6: bind-патчер строки ввода Агента (get/set пара useAgencyStore).
const patchRow = makeRowPatcher<AgencyRowInputState>(
  () => useAgencyStore.getState().agencyRowInputs,
  (id, v) => useAgencyStore.getState().setAgencyRowInput(id, v),
);

// ==========================================
// Фаза 6 (фича 012): презентационные memo-компоненты (декомпозиция монолита, monolith-inline-jsx-consts).
// ==========================================

interface ClientProfilePanelProps {
  clientName: string;
  clientInn: string;
  setClientName: (v: string) => void;
  setClientInn: (v: string) => void;
}

const ClientProfilePanel = memo(function ClientProfilePanel({
  clientName, clientInn, setClientName, setClientInn,
}: ClientProfilePanelProps) {
  return (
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
    </div>
  );
});

interface DealHeaderBarProps extends ClientProfilePanelProps {
  onImportClick: () => void;
  onDownloadTemplate: () => void;
  openModal: (modal: 'price' | 'export') => void;
  deliveryCost: string;
  setDeliveryCost: (v: string) => void;
}

const DealHeaderBar = memo(function DealHeaderBar({
  onImportClick, onDownloadTemplate, openModal, deliveryCost, setDeliveryCost,
  clientName, clientInn, setClientName, setClientInn,
}: DealHeaderBarProps) {
  return (
    <header className="flex flex-shrink-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between lg:px-6">
      <h1 className="text-xl font-bold tracking-tight text-slate-900 lg:text-2xl">
        Калькулятор сделки Агентский
      </h1>
      <div className="flex flex-wrap items-center gap-3">

        <div className="inline-flex items-stretch rounded-lg border border-slate-400 bg-slate-50 shadow-sm overflow-hidden transition-all">
          <button
            onClick={onImportClick}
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
                  onClick={() => { onDownloadTemplate(); close(); }}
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
            </div>
          )}
        />

        <UiPopover
          label={
            <span className="relative flex items-center justify-center gap-2 w-32" title="Профиль клиента">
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
          }
          panel={
            <ClientProfilePanel
              clientName={clientName}
              clientInn={clientInn}
              setClientName={setClientName}
              setClientInn={setClientInn}
            />
          }
          className="flex-shrink-0"
        />

        <UiPopover
          label={
            <span className="flex items-center justify-center gap-2 w-28" title="Дополнительные затраты без НДС">
              <Icons.Calculator className="h-4 w-4 text-slate-500 shrink-0" />
              <span className="truncate font-semibold text-slate-700">
                {parseNum(deliveryCost) > 0 ? formatMoney(deliveryCost) : 'Затраты'}
              </span>
            </span>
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
});

interface DealSidebarProps {
  totalMetrics: TotalMetrics;
  dominantTermData: { limitMargin: number; targetMargin: number };
  agencyPaymentItems: PaymentScheduleItem[];
  agencyMetalItems: PaymentScheduleItem[];
}

const DealSidebar = memo(function DealSidebar({ totalMetrics, dominantTermData, agencyPaymentItems, agencyMetalItems }: DealSidebarProps) {
  return (
    <>
      <DealHealthWidget
        factMargin={totalMetrics.netProfitability}
        scoringMargin={totalMetrics.virtualProfitability}
        limitMargin={dominantTermData.limitMargin}
        targetMargin={dominantTermData.targetMargin}
        isDealEmpty={totalMetrics.dealSum === 0}
      />
      <SummaryBoard totalMetrics={totalMetrics} />
      {(agencyPaymentItems.length > 0 || agencyMetalItems.length > 0) && (
        <PaymentScheduleWidget
          paymentItems={agencyPaymentItems}
          metalItems={agencyMetalItems}
          avgLoss={totalMetrics.avgLoss}
          showMetal={true}
        />
      )}
    </>
  );
});

export const AgencyTab = memo(function AgencyTab() {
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

  const priceType = useAgencyStore((s) => s.priceType);
  const goldPrice = useAgencyStore((s) => s.goldPrice);
  
  const hideEmpty = useAgencyStore((s) => s.hideEmpty);
  const setHideEmpty = useAgencyStore((s) => s.setHideEmpty);
  const grouping = useAgencyStore((s) => s.grouping);
  const selectedMetals = useAgencyStore((s) => s.selectedMetals);
  const deliveryCost = useAgencyStore((s) => s.deliveryCost);
  const globalPaymentTerm = useAgencyStore((s) => s.globalPaymentTerm);
  const massActionType = useAgencyStore((s) => s.massActionType);
  const massActionValue = useAgencyStore((s) => s.massActionValue);
  const massActionLoss = useAgencyStore((s) => s.massActionLoss);

  const setPriceType = useAgencyStore((s) => s.setPriceType);
  const setGoldPrice = useAgencyStore((s) => s.setGoldPrice);
  const setGrouping = useAgencyStore((s) => s.setGrouping);
  const setSelectedMetals = useAgencyStore((s) => s.setSelectedMetals);
  const setDeliveryCost = useAgencyStore((s) => s.setDeliveryCost);
  const setGlobalPaymentTerm = useAgencyStore((s) => s.setGlobalPaymentTerm);
  const setMassActionType = useAgencyStore((s) => s.setMassActionType);
  const setMassActionValue = useAgencyStore((s) => s.setMassActionValue);
  const setMassActionLoss = useAgencyStore((s) => s.setMassActionLoss);
  const resetFilters = useAgencyStore((s) => s.resetFilters);
  const applyMassAction = useAgencyStore((s) => s.applyMassAction);
  const applyGlobalMass = useAgencyStore((s) => s.applyGlobalMass);
  const applyGlobalLoss = useAgencyStore((s) => s.applyGlobalLoss);
  const pushHistory = useAgencyStore((s) => s.pushHistory);
  const undo = useAgencyStore((s) => s.undo);
  const redo = useAgencyStore((s) => s.redo);
  const past = useAgencyStore((s) => s.past);
  const future = useAgencyStore((s) => s.future);

  const [metalMenuOpen, setMetalMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'price' | 'export' | null>(null);
  const [isModalReady, setIsModalReady] = useState(false);

  const openModal = useCallback((modal: 'price' | 'export') => {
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
    if (!goldPrice || goldPrice === '0') {
      const gold585 = parseNum(constData['Золото (585)']);
      const nds = getNds(constData);
      if (gold585 > 0) {
        if (priceType === 'Лом') setGoldPrice(String(gold585 * nds));
        else setGoldPrice(String((gold585 * nds / 585) * 999.9));
      }
    }
  }, [goldPrice, constData, priceType, setGoldPrice]);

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

  const paymentTermOptions = useMemo(
    () =>
      terms
        .filter((t: TermsRow) => t['Договор'] === 'Агентский') 
        .map((t: TermsRow) => ({
          value: t['Условия'] ?? '',
          label: t['Условия'] ?? '',
        })),
    [terms],
  );

  const activeGlobalTerm = globalPaymentTerm || (paymentTermOptions.length > 0 ? paymentTermOptions[0].value : '');

  const handleGlobalPaymentChange = useCallback(
    (newTerm: string) => {
      pushHistory();
      setGlobalPaymentTerm(newTerm);
      const prev = useAgencyStore.getState().agencyRowInputs;
      const next: Record<string, AgencyRowInputState> = { ...prev };
      Object.keys(next).forEach((id) => {
        next[id] = { ...next[id], paymentTerm: newTerm };
      });
      useAgencyStore.getState().setAgencyRowInputs(next);
    },
    [setGlobalPaymentTerm, pushHistory],
  );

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
            useAgencyStore.getState().setAgencyRowInputs({});
          });
        }
      }
    },[grouping, setGrouping],
  );

  const toggleMetal = useCallback(
    (metal: string) => {
      startTransition(() => {
        const current = useAgencyStore.getState().selectedMetals;
        const newMetals = current.includes(metal)
          ? current.filter((m) => m !== metal)
          : [...current, metal];
        setSelectedMetals(newMetals);
      });
    },
    [setSelectedMetals],
  );

  const calculatorRows = useMemo<AgencyCalculatorRowData[]>(() => {
    return buildCalculatorRows(exportData, {
      selectedMetals,
      grouping,
      includeSilver: false,
      includeDiamonds: false,
      metalOrder: { 'Золото 585': 1, 'Золото 375': 2 },
      diamondsFirst: false,
    });
  },[exportData, selectedMetals, grouping]);

  // Фаза 5 (REQ-5.2): один раз после готовности данных отбросить осиротевшие agencyRowInputs (ключи от
  // покинутых группировок копятся в persist и «оживают») — stale-rowinputs-on-grouping-change.
  const orphansPrunedRef = useRef(false);
  useEffect(() => {
    if (!orphansPrunedRef.current && calculatorRows.length > 0) {
      orphansPrunedRef.current = true;
      useAgencyStore.getState().pruneOrphans(calculatorRows.map((r) => r.id));
    }
  }, [calculatorRows]);

  const weightedAverages = useMemo<Record<string, AgencyWeightedAverage>>(() => {
    const isNewCalc = String(constData['Новый расчет']).toUpperCase() === 'TRUE';
    const averages: Record<string, AgencyWeightedAverage> = {};
    
    calculatorRows.forEach((row) => {
      let sumWorkPriceWeighted = 0;
      let sumCCWeighted = 0;
      let sumLossCCWeighted = 0;
      let sumLossClientWeighted = 0;
      let sumShare = 0;

      row.rawRows.forEach((r) => {
        const share = parseNum(r['Доля ДКП']);
        const workPrice = parseNum(r['Прайс Агентский']);
        const cc = parseNum(isNewCalc ? r['CC ДКП нов'] : r['CC ДКП old']);
        const lossCC = parsePercent(isNewCalc ? r['Потери СС нов'] : r['Потери СС old']);
        const lossClient = parsePercent(priceType === 'Лом' ? r['Потери Агентский Лом'] : r['Потери Агентский Чистота']);
        
        sumWorkPriceWeighted += workPrice * share;
        sumCCWeighted += cc * share;
        sumLossCCWeighted += lossCC * share;
        sumLossClientWeighted += lossClient * share;
        sumShare += share;
      });

      averages[row.id] = { 
        avgWorkPrice: sumShare > 0 ? sumWorkPriceWeighted / sumShare : 0,
        avgCC: sumShare > 0 ? sumCCWeighted / sumShare : 0,
        avgLossCC: sumShare > 0 ? sumLossCCWeighted / sumShare : 0,
        avgLossClient: sumShare > 0 ? sumLossClientWeighted / sumShare : 0,
      };
    });
    return averages;
  }, [calculatorRows, constData, priceType]);

  const currentInputs = useAgencyStore(s => s.agencyRowInputs);

  const dealCalculations = useMemo<Record<string, AgencyCalcResult>>(() => {
    return computeAgencyDeal({
      calculatorRows,
      currentInputs,
      weightedAverages,
      scoring,
      constData,
      priceType,
      goldPrice,
      activeGlobalTerm,
      terms,
    });
  },[
    calculatorRows,
    currentInputs,
    weightedAverages,
    scoring,
    constData,
    priceType,
    goldPrice,
    activeGlobalTerm,
    terms
  ]);

  const totalMetrics = useMemo<TotalMetrics>(() => {
    let totalSum = 0;
    let totalRevenue = 0;
    let totalGrossMargin = 0;
    let totalMass = 0;
    let totalVirtualRevenue = 0;
    let totalVirtualMarginRaw = 0;
    let totalLossMass = 0;
    let totalEqMass = 0;

    Object.values(dealCalculations).forEach((res) => {
      if (res.isActive) {
        // REQ-3.4 (Фаза 3): без защитных `|| 0` — симметрия с Опт/Подряд. Источники NaN устранены
        // (REQ-3.1/3.3); маскировка `|| 0` скрыла бы будущие ошибки. Закрыт totalmetrics-nan-posture-divergence.
        totalSum += res.sumDeal;
        totalRevenue += res.revenue;
        totalGrossMargin += res.margin;
        totalMass += res.massDeal;
        totalEqMass += res.equivalentMetalMass;

        totalVirtualMarginRaw += res.virtualRowMargin;
        totalVirtualRevenue += res.virtualRevenue;

        totalLossMass += res.massDeal * res.lossClient;
      }
    });

    const delivery = parseNum(deliveryCost);
    
    const grossProfitability = totalRevenue > 0 ? totalGrossMargin / totalRevenue : 0;
    const netMargin = totalGrossMargin - delivery;
    const netProfitability = totalRevenue > 0 ? netMargin / totalRevenue : 0;
      
    const netVirtualMargin = totalVirtualMarginRaw - delivery;
    const virtualProfitability = totalVirtualRevenue > 0 ? netVirtualMargin / totalVirtualRevenue : 0;

    const avgLoss = totalMass > 0 ? totalLossMass / totalMass : 0;

    return {
      dealSum: totalSum,
      dealMass: totalMass,
      grossMargin: totalGrossMargin,
      grossProfitability,
      netMargin,
      netProfitability,
      virtualProfitability,
      avgLoss,
      equivalentMetalMass: totalEqMass,
    };
  }, [dealCalculations, deliveryCost]);

  const dominantTermData = useMemo<DominantTermData>(() => {
    const termObj = terms.find((t: TermsRow) => 
      t['Договор']?.trim() === 'Агентский' && 
      t['Условия']?.trim() === activeGlobalTerm
    );

    return {
      limitMargin: termObj ? parsePercent(termObj['Маржа Граничная Усл']) : 0,
      targetMargin: termObj ? parsePercent(termObj['Маржа Целевая Усл']) : 0,
    };
  }, [terms, activeGlobalTerm]);

  const agencyPaymentItems = useMemo<PaymentScheduleItem[]>(() => {
    let totalWorkSum = 0;
    Object.values(dealCalculations).forEach(calc => {
      if (!calc.isActive) return;
      const safeLoss = clampLoss(calc.lossClient);
      const metalCostPart = (calc.metalPrice / (1 - safeLoss)) * calc.massDeal;
      totalWorkSum += calc.sumDeal - metalCostPart;
    });

    if (totalWorkSum <= 0) return [];
    return [
      {
        label: 'На дату отгрузки',
        value: formatMoney(totalWorkSum)
      }
    ];
  }, [dealCalculations]);

  const agencyMetalItems = useMemo<PaymentScheduleItem[]>(() => {
    const massSchedule = new Map<number, number>();

    Object.values(dealCalculations).forEach(calc => {
      if (!calc.isActive) return;
      
      const term = terms.find((t: TermsRow) => t['Условия'] === calc.input.paymentTerm);

      buildTrancheSchedule(term, calc.equivalentMetalMass).forEach((amount, days) => {
        massSchedule.set(days, (massSchedule.get(days) || 0) + amount);
      });
    });

    const sortedDays = Array.from(massSchedule.keys()).sort((a, b) => a - b);
    return sortedDays.map(days => ({
      label: days === 0 ? 'На дату отгрузки' : `Через ${days} дней`,
      value: `${formatNumStr(massSchedule.get(days))} г`,
    }));
  }, [dealCalculations, terms]);

  const paymentScheduleTopContent = useMemo(() => {
    if (totalMetrics.dealSum === 0) return null;
    return (
      <>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Средние потери
        </span>
        <span className="text-[15px] font-bold tracking-tight text-slate-900 leading-none">
          {formatPercent(totalMetrics.avgLoss)}
        </span>
      </>
    );
  }, [totalMetrics.avgLoss, totalMetrics.dealSum]);

  // --- MODALS DATA & EXPORT ---

  // Фаза 4 (фича 010): наценка активного условия — для шапки прайса и finalSum priceListTable (единый источник).
  const priceListMarkup = useMemo(() => {
    const termObj = terms.find((t: TermsRow) =>
      t['Договор']?.trim() === 'Агентский' &&
      t['Условия']?.trim() === activeGlobalTerm
    );
    return termObj ? parsePercent(termObj['НаценкаЦена']) : 0;
  }, [terms, activeGlobalTerm]);

  const priceListTable = useMemo<AgencyPriceListRow[]>(() => {
    const map = new Map<string, {
      analyticalGroup: string,
      rarusGroup: string,
      sumPriceWeighted: number, 
      sumLossWeighted: number, 
      sumShare: number,
      loss585: number | null,
      price585: number | null
    }>();
    
    exportData.forEach(r => {
      const metal = r['Металл']?.toLowerCase() || '';
      const purity = r['Проба'] || '';
      const isGold585 = metal.includes('золото') && purity === '585';
      const isGold375 = metal.includes('золото') && purity === '375';

      if (!isGold585 && !isGold375) return;
      if (!isNotZeroGroup(r['АналитическаяГруппа']) || !isNotZeroGroup(r['ГруппаРарус'])) return;
      if (r['АналитическаяГруппа'] === 'Бриллианты') return;
      
      const key = `${r['АналитическаяГруппа']}_${r['ГруппаРарус']}`;
      if (!map.has(key)) {
        map.set(key, { 
          analyticalGroup: r['АналитическаяГруппа'] || '', 
          rarusGroup: r['ГруппаРарус'] || '', 
          sumPriceWeighted: 0, 
          sumLossWeighted: 0, 
          sumShare: 0,
          loss585: null,
          price585: null
        });
      }
      
      const entry = map.get(key)!;
      const price = parseNum(r['Прайс Агентский']);
      const loss = parsePercent(priceType === 'Лом' ? r['Потери Агентский Лом'] : r['Потери Агентский Чистота']);
      const share = parseNum(r['Доля ДКП']);
      
      entry.sumPriceWeighted += price * share;
      entry.sumLossWeighted += loss * share; 
      entry.sumShare += share;
      if (isGold585) {
        entry.loss585 = loss;
        entry.price585 = price;
      }
    });

    let evalSumAll = 0;
    calculatorRows.forEach(row => {
       const calc = dealCalculations[row.id];
       if (calc && calc.isActive) {
          evalSumAll += (calc.sumDeal || 0);
       }
    });

    const scoringMap = buildScoringMap(scoring, 'Агентский');

    const termMarkup = priceListMarkup;
    const basePurity = getBasePurity(priceType);
    const parsedGoldPrice = parseNum(goldPrice);
    const metalPrice = metalPricePerGram(parsedGoldPrice, basePurity, 585);

    return Array.from(map.values())
      .map(e => {
        const avgPrice = e.price585 !== null ? e.price585 : (e.sumShare > 0 ? e.sumPriceWeighted / e.sumShare : 0);
        const avgLoss = e.loss585 !== null ? e.loss585 : (e.sumShare > 0 ? e.sumLossWeighted / e.sumShare : 0);
        
        let scoringDiscount = 0;
        const groupScoring = scoringMap.get(e.analyticalGroup) || [];
        
        if (groupScoring.length > 0) {
          const matchedTier = pickTier(groupScoring, evalSumAll);
          if (matchedTier) {
            scoringDiscount = parsePercent(matchedTier['Скидка %'] ?? matchedTier['Скидка']);
          }
        }

        const finalPrice = avgPrice * (1 - scoringDiscount);
        const safeLoss = clampLoss(avgLoss);
        const finalSum = (metalPrice / (1 - safeLoss) + finalPrice) * (1 + termMarkup);

        return { ...e, avgPrice, scoringDiscount, finalPrice, defaultLoss: avgLoss, finalSum };
      })
      .filter(e => e.avgPrice > 0)
      .sort((a, b) => {
        const aCmp = a.analyticalGroup.localeCompare(b.analyticalGroup, 'ru');
        if (aCmp !== 0) return aCmp;
        return a.rarusGroup.localeCompare(b.rarusGroup, 'ru');
      });
  }, [exportData, calculatorRows, dealCalculations, scoring, priceType, priceListMarkup, goldPrice]);

  const handleExportPDF = async (type: 'Calculator' | 'PriceList') => {
    setIsExportingPdf(true);
    try {
      if (type === 'Calculator') {
        const activeRows = calculatorRows.filter(r => dealCalculations[r.id]?.isActive);
        if (activeRows.length === 0) {
          toast.error("Нет активных строк для экспорта");
          return;
        }
        const groupedByMetal = new Map<string, AgencyTableRowData[]>();
        activeRows.forEach(r => {
          if (!groupedByMetal.has(r.metal)) groupedByMetal.set(r.metal, []);
          groupedByMetal.get(r.metal)!.push({ ...r, calc: dealCalculations[r.id] });
        });
        await downloadAgencySpecificationPDF(groupedByMetal, clientName, clientInn, totalMetrics);
      } else if (type === 'PriceList') {
        const evalSum = Object.values(dealCalculations).reduce((acc, c) => acc + (c.isActive ? c.sumDeal : 0), 0);
        await downloadAgencyPriceListPDF(priceListTable, activeGlobalTerm, evalSum, clientName, clientInn, priceListMarkup);
      }
      toast.success('PDF успешно сгенерирован');
    } catch (e) {
      console.error(e);
      toast.error('Ошибка генерации PDF');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportXLSX = async (type: 'Calculator' | 'PriceList') => {
    setIsExportingXlsx(true);
    try {
      if (type === 'Calculator') {
        const activeRows = calculatorRows.filter(r => dealCalculations[r.id]?.isActive);
        if (activeRows.length === 0) {
          toast.error("Нет активных строк для экспорта");
          return;
        }
        const groupedByMetal = new Map<string, AgencyTableRowData[]>();
        activeRows.forEach(r => {
          if (!groupedByMetal.has(r.metal)) groupedByMetal.set(r.metal, []);
          groupedByMetal.get(r.metal)!.push({ ...r, calc: dealCalculations[r.id] });
        });
        await downloadAgencySpecificationXLSX(groupedByMetal, clientName, clientInn, totalMetrics);
      } else if (type === 'PriceList') {
        const evalSum = Object.values(dealCalculations).reduce((acc, c) => acc + (c.isActive ? c.sumDeal : 0), 0);
        await downloadAgencyPriceListXLSX(priceListTable, activeGlobalTerm, evalSum, clientName, clientInn, priceListMarkup);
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

      await downloadAgencyInternalApprovalXLSX({
        rows: activeRows,
        client: { 
          name: clientName, 
          inn: clientInn, 
          shipment: 0,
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
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer);
      const ws = wb.worksheets[0];
      if (!ws) throw new Error("Файл пуст");

      const nextInputs = { ...useAgencyStore.getState().agencyRowInputs };
      let updated = 0;
      let notFound = 0;

      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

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

        if (mass <= 0 && customLoss === '') return;

        const searchKey = buildRowKey(`${metal} ${purity}`, group); // Фаза 4: единый ключ строки (как в buildCalculatorRows)
        const matchedRow = calculatorRows.find(r => r.id === searchKey);

        if (matchedRow) {
          const currentInput = nextInputs[matchedRow.id] || { paymentTerm: activeGlobalTerm, manualDiscount: '', massPlan: '', customLoss: '' };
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
          console.warn(`[Импорт] Строка не сопоставлена: ключ "${searchKey}"`); // Фаза 4: диагностика конкретного ключа
        }
      });

      if (updated > 0) {
        pushHistory();
        useAgencyStore.getState().setAgencyRowInputs(nextInputs);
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
  const tableData = useMemo<AgencyTableRowData[]>(() => {
    let data = calculatorRows.map(r => ({ ...r, calc: dealCalculations[r.id] }));
    if (hideEmpty) {
      data = data.filter(r => r.calc.isActive);
    }
    return data;
  }, [calculatorRows, dealCalculations, hideEmpty]);

  const columns = useMemo(() =>[
    columnHelper.accessor('metal', {
      header: 'Металл',
      cell: info => (
        <span className={METAL_BADGE_CLASS}>
          {info.getValue()}
        </span>
      ),
    }),
    columnHelper.accessor('groupName', {
      header: 'Группа',
      cell: info => {
        const value = info.getValue();
        return (
          <span className={GROUP_NAME_CLASS} title={value}>
            {value}
          </span>
        );
      },
    }),
    columnHelper.display({
      id: 'paymentTerm',
      header: 'Условия',
      cell: info => {
        const calcInput = info.row.original.calc.input;
        return (
          <EditableSelectCell 
            value={calcInput.paymentTerm}
            onChange={(newVal) => patchRow(info.row.original.id, calcInput, { paymentTerm: newVal })}
            onPushHistory={pushHistory}
            options={paymentTermOptions}
          />
        );
      },
    }),
    columnHelper.display({
      id: 'discount',
      header: 'Скидка',
      cell: info => {
        const calc = info.row.original.calc;
        const calcInput = calc.input;
        const displayValue = calcInput.manualDiscount !== '' ? calcInput.manualDiscount : (calc.scoringDiscount * 100).toFixed(1);

        return (
          <div className="flex flex-col">
            <EditableNumberCell 
              value={displayValue}
              onChange={(newVal) => patchRow(info.row.original.id, calcInput, { manualDiscount: newVal })}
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
            onChange={(newVal) => patchRow(info.row.original.id, calc.input, { massPlan: newVal })}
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
      id: 'factWork',
      header: 'Работа',
      cell: info => {
        const calc = info.row.original.calc;
        const pricePerGram = (calc.massDeal > 0 && calc.workSum) ? (calc.workSum / calc.massDeal) || 0 : 0;

        return (
          <div className="text-right">
            {calc.isActive ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold text-slate-800">{formatMoney(calc.workSum || 0)}</span>
                <span className="text-[10px] font-medium text-slate-500">{formatMoney(pricePerGram)} /гр</span>
              </div>
            ) : '-'}
          </div>
        );
      },
    }),
    columnHelper.display({
      id: 'factSum',
      header: 'Сумма',
      cell: info => {
        const calc = info.row.original.calc;
        return (
          <div className="text-right">
            {calc.isActive ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold text-slate-800">{formatMoney(calc.sumDeal)}</span>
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
  ], [paymentTermOptions, pushHistory]);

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

  // Фаза 5 (REQ-5.4, решение №3): общий обработчик сброса — рефетчит справочники ВЕЗДЕ (как и раньше у Агента).
  const resetDeal = useCallback(() => useAgencyStore.getState().resetDeal(), []);
  const onExtraReset = useCallback(() => { setGlobalMass(''); setMassActionLoss(''); }, [setMassActionLoss]);
  const { handleResetAll } = useDealActions({ resetDeal, table, onExtraReset });

  // Фаза 6: стабильные колбэки для memo-шапки (DealHeaderBar).
  const onImportClick = useCallback(() => fileInputRef.current?.click(), []);
  const tableRef = useRef(table);
  tableRef.current = table;
  const onDownloadTemplate = useCallback(() => {
    const visibleRows = tableRef.current.getRowModel().rows.map(r => r.original);
    downloadAgencyImportTemplateXLSX(visibleRows);
  }, []);

  const headerNode = (
    <DealHeaderBar
      onImportClick={onImportClick}
      onDownloadTemplate={onDownloadTemplate}
      openModal={openModal}
      deliveryCost={deliveryCost}
      setDeliveryCost={setDeliveryCost}
      clientName={clientName}
      clientInn={clientInn}
      setClientName={setClientName}
      setClientInn={setClientInn}
    />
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
            {massActionValue && (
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
            
            <UiTooltip content="Условия оплаты">
              <div className="w-40">
                <UiListbox value={activeGlobalTerm} onChange={handleGlobalPaymentChange} options={paymentTermOptions} />
              </div>
            </UiTooltip>

            <UiTooltip content="Установить массу для всех видимых строк">
              <div className="w-24 shrink-0">
                <NumberInput value={globalMass} onChange={setGlobalMass} onBlur={handleGlobalMassApply} variant="mass" placeholder="Масса" className="h-8 py-1 px-2 text-[13px] font-semibold text-slate-800 border border-slate-300 rounded-md focus:ring-1 focus:ring-slate-400 focus:border-slate-400 outline-none bg-white shadow-sm" />
              </div>
            </UiTooltip>

            <UiTooltip content="Установить потери для всех видимых строк">
              <div className="w-24 shrink-0">
                <NumberInput value={massActionLoss} onChange={setMassActionLoss} onBlur={handleGlobalLossApply} variant="percent" placeholder="Потери %" className="h-8 py-1 px-2 text-[13px] font-semibold text-slate-800 border border-slate-300 rounded-md focus:ring-1 focus:ring-slate-400 focus:border-slate-400 outline-none bg-white shadow-sm" />
              </div>
            </UiTooltip>
            
            <UiTooltip content="Цена золота (ручной ввод)">
              <div className="w-32 relative shrink-0">
                <NumberInput value={goldPrice} onChange={setGoldPrice} variant="currency" placeholder="Цена золота" className="h-8 py-1 pl-2 pr-10 text-[13px] font-semibold text-slate-800 border border-slate-300 rounded-md focus:ring-1 focus:ring-slate-400 focus:border-slate-400 outline-none bg-white shadow-sm" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₽</span>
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
                    <NumberInput value={massActionValue} onChange={setMassActionValue} variant={massActionType === 'price' ? 'currency' : 'percent'} placeholder="0.0" className="w-full bg-transparent py-1 px-1 text-right text-[13px] font-bold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-300 border-none focus:ring-0 shadow-none" />
                  </div>
                  <span className="px-1 text-[11px] font-bold text-slate-400 w-10 text-center shrink-0">
                    {massActionType === 'price' ? '₽/гр' : '%'}
                  </span>
                </div>
              </UiTooltip>

              <button onClick={handleApplyMassAction} className="px-4 py-1.5 bg-transparent border-2 border-slate-700 text-slate-800 text-[11px] font-bold uppercase tracking-widest rounded-md hover:bg-slate-800 hover:text-white transition-colors shadow-sm active:scale-95 shrink-0">
                Применить
              </button>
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
      <col className="w-32" />
      <col className="w-28" />
      <col className="w-32" />
      <col className="w-24" />
      <col className="w-32" />
      <col className="w-36" />
      <col className="w-32" />
    </colgroup>
  );

  const tableHeaderContent = (
    <>
      <tr>
        <th colSpan={5} className="py-1.5 px-3 border-b border-r border-slate-200 bg-white"></th>
        <th colSpan={4} className="py-1.5 px-3 text-center text-[11px] font-bold text-slate-800 uppercase tracking-wider bg-slate-200 border-b border-slate-300">Итоги по сделке</th>
      </tr>
      {table.getHeaderGroups().map(headerGroup => (
        <tr key={headerGroup.id}>
          {headerGroup.headers.map((header, index) => {
            const isFactZone = index >= 5;
            const isLast = index === headerGroup.headers.length - 1;
            const bgClass = isFactZone ? 'bg-[#eaeff5]' : 'bg-white';
            const borderClass = isLast ? 'border-b border-slate-200' : 'border-b border-r border-slate-200';
            return (
              <th key={header.id} className={`py-2 px-2 text-[11px] font-semibold uppercase tracking-wider ${isFactZone ? 'text-slate-800' : 'text-slate-500'} ${bgClass} ${borderClass}`}>
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </th>
            );
          })}
        </tr>
      ))}
    </>
  );

  const sidebarNode = (
    <DealSidebar
      totalMetrics={totalMetrics}
      dominantTermData={dominantTermData}
      agencyPaymentItems={agencyPaymentItems}
      agencyMetalItems={agencyMetalItems}
    />
  );

  const modalsNode = (
    <>
      <input type="file" ref={fileInputRef} accept=".xlsx" className="hidden" onChange={handleFileUpload} />

      <Modal open={activeModal === 'export'} onClose={() => setActiveModal(null)} title="Экспорт Спецификации" maxWidth="max-w-lg">
        <ClientEditBlock clientName={clientName} setClientName={setClientName} clientInn={clientInn} setClientInn={setClientInn} />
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
                <span className="text-sm text-slate-600">Общая сумма:</span>
                <span className="text-sm font-bold text-slate-900 tabular-nums">{formatMoney(totalMetrics.dealSum)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <button onClick={handleExportInternalXLSX} disabled={isExportingXlsx || isExportingPdf} className="flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-slate-800 rounded-xl hover:bg-slate-700 transition-colors shadow-md disabled:opacity-50 disabled:cursor-wait">
                {isExportingXlsx ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Excel className="w-5 h-5" />}
                Внутреннее согласование (XLSX)
              </button>
              <div className="flex gap-3">
                <button onClick={() => handleExportPDF('Calculator')} disabled={isExportingPdf || isExportingXlsx} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-wait">
                  {isExportingPdf ? <Icons.Spinner className="w-4 h-4" /> : <Icons.Pdf className="w-4 h-4" />}
                  PDF Спецификация
                </button>
                <button onClick={() => handleExportXLSX('Calculator')} disabled={isExportingXlsx || isExportingPdf} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-50 disabled:cursor-wait">
                  {isExportingXlsx ? <Icons.Spinner className="w-4 h-4" /> : <Icons.Excel className="w-4 h-4" />}
                  XLSX Спецификация
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={activeModal === 'price'} onClose={() => setActiveModal(null)} title="Прайс-лист (Агентский)" footer={
        <div className="flex gap-3">
          <button onClick={() => handleExportPDF('PriceList')} disabled={isExportingPdf || isExportingXlsx} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait">
            {isExportingPdf ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Pdf className="w-5 h-5" />} PDF
          </button>
          <button onClick={() => handleExportXLSX('PriceList')} disabled={isExportingXlsx || isExportingPdf} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait">
            {isExportingXlsx ? <Icons.Spinner className="w-5 h-5" /> : <Icons.Excel className="w-5 h-5" />} XLSX
          </button>
        </div>
      }>
        <ClientEditBlock clientName={clientName} setClientName={setClientName} clientInn={clientInn} setClientInn={setClientInn} />
        {/* Фаза 4 (фича 010): шапка условий — раскрывает наценку, спрятанную в итоговой сумме (в базовой её нет). */}
        <div className="max-w-5xl mx-auto mb-3 text-sm text-slate-600">
          Условия: <span className="font-semibold text-slate-800">{activeGlobalTerm || '—'}</span>, наценка{' '}
          <span className="font-semibold text-slate-800">{formatPercent(priceListMarkup)}</span>
        </div>
        {!isModalReady ? (
          <TableSkeleton rows={10} />
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl max-w-5xl mx-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">Аналитическая Группа</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">Группа Рарус</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Потери</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Базовая работа</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Скидка</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Итоговая работа</th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-right">Итого сумма</th>
                </tr>
              </thead>
              <tbody>
                {(priceListTable || []).map((row, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800 border-b border-slate-100">{String(row.analyticalGroup || '')}</td>
                    <td className="px-4 py-3 text-slate-600 border-b border-slate-100">{String(row.rarusGroup || '')}</td>
                    <td className="px-4 py-3 text-slate-700 text-right tabular-nums border-b border-slate-100">{formatPercent(row.defaultLoss || 0)}</td>
                    <td className="px-4 py-3 text-slate-700 text-right tabular-nums border-b border-slate-100">{formatMoney(row.avgPrice || 0)}</td>
                    <td className="px-4 py-3 text-slate-800 font-bold text-right tabular-nums border-b border-slate-100">{formatScoringValue(-(row.scoringDiscount || 0))}</td>
                    <td className="px-4 py-3 text-slate-900 font-bold bg-slate-50/50 text-right tabular-nums border-b border-slate-100">{formatMoney(row.finalPrice || 0)}</td>
                    <td className="px-4 py-3 text-slate-900 font-bold bg-slate-50/50 text-right tabular-nums border-b border-slate-100">{formatMoney(row.finalSum || 0)}</td>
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