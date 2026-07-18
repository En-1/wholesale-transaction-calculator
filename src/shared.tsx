/**
 * @file shared.tsx
 * @version 21.0.0
 * 
 * --- CHANGELOG ---
 * v21.0.0: Feature Update. Добавлены иконки FileUp, FileDown, Calculator. Обновлен интерфейс TermsRow (добавлены транши). Из SummaryBoard удалены потери и масса. Создан виджет PaymentScheduleWidget.
 * v20.0.1: QA Fix. Исправлено деление на ноль (Infinity/NaN) в useAgencyStore при 100% потерях (lossClient >= 1).
 * v20.0.0: Feature Update. Добавлен useAgencyStore для вкладки Агентский. Обновлен ExportRow (добавлены Прайс Агентский, Потери Агентский). Обновлен SummaryBoard для вывода Эквивалентной массы металла.
 * v19.0.1: QA Fix. Добавлено поле netProfitabilityWithMetal в TotalMetrics для корректной работы виджета здоровья. Добавлено massActionLoss в useContractStore для персистентности поля массовых потерь.
 * v19.0.0: Feature Update. Добавлен useContractStore для вкладки Подряд. Обновлены интерфейсы ExportRow, TermsRow, ScoringRow (добавлено поле Договор). Обновлен SummaryBoard для вывода средних потерь.
 * v18.0.1: QA Fix. Вынос {modals} из flex-сетки в CalculatorLayout для строгого соответствия архитектуре.
 * -----------------
 */

import {
  useCallback,
  useEffect,
  useId,
  useState,
  memo,
  startTransition,
  type FC,
  type ReactNode,
  type WheelEvent,
  useRef,
} from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
  Listbox,
  ListboxButton,
  ListboxOptions,
  ListboxOption,
} from '@headlessui/react';
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { NumericFormat } from 'react-number-format';
import { toast } from 'sonner';
import { flexRender } from '@tanstack/react-table';
import type { Table, Row, Cell } from '@tanstack/react-table';
import type { VirtualItem } from '@tanstack/react-virtual';
// Чистые парсеры перенесены в ядро calc.ts (ADR-001, Фаза 2). Импортируем для внутреннего
// использования (format*), ниже — ре-экспорт, чтобы внешние импортеры продолжали брать их из shared.
import {
  parseNum, parsePercent, parseUserInputPercent, isNotZeroGroup, clampLoss, getNds,
  discountForTargetPrice, wholesaleDiscountForMargin, contractDiscountForMargin,
  agencyDiscountForMargin, calculateGoldPrice as calcCalculateGoldPrice,
} from './calc';

// ==========================================
// 1. TYPES & INTERFACES
// ==========================================

export interface ExportRow {
  АналитическаяГруппа?: string;
  'Группа прайс'?: string;
  ГруппаРарус?: string;
  Металл?: string;
  Проба?: string;
  'Прайс ДКП'?: string;
  'CC ДКП нов'?: string;
  'CC ДКП old'?: string;
  'Доля ДКП'?: string;
  'Акция до 1млн'?: string;
  'Акция от 1 млн'?: string;
  'Прайс Подряд'?: string;
  'Потери СС нов'?: string;
  'Работа СС нов'?: string;
  'Потери СС old'?: string;
  'Работа СС old'?: string;
  'CC Подряд нов'?: string;
  'CC Подряд old'?: string;
  'Потери клиенты Лом'?: string;
  'Потери клиенты Чистота'?: string;
  'Прайс Агентский'?: string;
  'Потери Агентский Чистота'?: string;
  'Потери Агентский Лом'?: string;
  [key: string]: string | undefined;
}

export interface TermsRow {
  Договор?: string;
  Условия?: string;
  НаценкаЦена?: string;
  НаценкаСС?: string;
  'Маржа Граничная Усл'?: string;
  'Маржа Целевая Усл'?: string;
  'Транш 1 Доля'?: string;
  'Транш 1 Дни'?: string;
  'Транш 2 Доля'?: string;
  'Транш 2 Дни'?: string;
  'Транш 3 Доля'?: string;
  'Транш 3 Дни'?: string;
  'Транш 4 Доля'?: string;
  'Транш 4 Дни'?: string;
  USE?: string;
  [key: string]: string | undefined;
}

export interface ScoringRow {
  Договор?: string;
  АналитическаяГруппа?: string;
  Группа?: string;
  Сумма?: string;
  'Скидка %'?: string;
  Скидка?: string;
  'Маржа Граничная Группа'?: string;
  Акция?: string;
  [key: string]: string | undefined;
}

export interface MetalRow {
  Период?: string;
  Металл?: string;
  Проба?: string;
  'Цена за грамм'?: string;
  [key: string]: string | undefined;
}

export type ConstDict = Record<string, string>;

export interface SheetTable<TParsed> {
  raw: string[][];
  parsed: TParsed[];
}

export interface ConstSheet {
  raw: string[][];
  parsed: ConstDict;
}

export interface ApiDataSnapshot {
  export: SheetTable<ExportRow>;
  terms: SheetTable<TermsRow>;
  scoring: SheetTable<ScoringRow>;
  const: ConstSheet;
  metal: SheetTable<MetalRow>;
}

export interface RowInputState {
  paymentTerm: string;
  manualDiscount: string;
  massPlan: string;
  sumPlan: string;
}

export interface ContractRowInputState {
  massPlan: string;
  manualDiscount: string;
  customLoss: string;
}

export interface AgencyRowInputState {
  paymentTerm: string;
  massPlan: string;
  manualDiscount: string;
  customLoss: string;
}

export type DealGrouping =
  | 'Аналитическая группа'
  | 'Прайсовая группа'
  | 'Группа Рарус';

export type TechTableId = 'export' | 'terms' | 'scoring' | 'const' | 'metal';

export interface TotalMetrics {
  dealSum: number;
  dealMass: number;
  grossMargin: number;
  grossProfitability: number;
  netMargin: number;
  netProfitability: number;
  netProfitabilityWithMetal?: number;
  virtualProfitability: number;
  avgLoss?: number;
  equivalentMetalMass?: number;
}

// ==========================================
// 2. CONSTANTS & TIMINGS
// ==========================================
// Endpoint внешнего API берётся из окружения (VITE_SCRIPT_URL); fallback — текущий боевой URL
// для локальной разработки без .env. Значение раскрывается в бандл при сборке (публичный Apps Script).
const SCRIPT_URL =
  import.meta.env.VITE_SCRIPT_URL ??
  'https://script.google.com/macros/s/AKfycbxL4qLzhg1VERpBhCbLh3BCEtKy6P5A9IRKsdPvzwgHrsslH11MQ5CMd9N8naZMLalzQQ/exec';

export const API_URLS = {
  export: `${SCRIPT_URL}?sheet=Export`,
  terms: `${SCRIPT_URL}?sheet=Terms`,
  scoring: `${SCRIPT_URL}?sheet=Scoring`,
  const: `${SCRIPT_URL}?sheet=Const`,
  metal: `${SCRIPT_URL}?sheet=Metal`,
} as const;

export const TECH_PASSWORD = '7777';

export const TRANSITION_CLASSES = {
  modal: {
    enter: "transition ease-out duration-100",
    enterFrom: "opacity-0 scale-95",
    enterTo: "opacity-100 scale-100",
    leave: "transition ease-in duration-150",
    leaveFrom: "opacity-100 scale-100",
    leaveTo: "opacity-0 scale-95",
  },
  popover: {
    enter: "transition ease-out duration-150",
    enterFrom: "opacity-0 -translate-y-2 scale-98",
    enterTo: "opacity-100 translate-y-0 scale-100",
    leave: "transition ease-in duration-100",
    leaveFrom: "opacity-100 translate-y-0 scale-100",
    leaveTo: "opacity-0 -translate-y-1 scale-98",
  },
  backdrop: {
    enter: "transition-opacity ease-linear duration-200",
    enterFrom: "opacity-0",
    enterTo: "opacity-100",
    leave: "transition-opacity ease-linear duration-150",
    leaveFrom: "opacity-100",
    leaveTo: "opacity-0",
  }
};

// ==========================================
// 3. PARSING & TYPE GUARDS
// ==========================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function extractValuesMatrix(json: unknown): string[][] {
  if (!isRecord(json)) return [];
  const values = json['values'];
  if (!Array.isArray(values)) return [];
  return values.map((row) => {
    if (!Array.isArray(row)) return [];
    return row.map((cell) =>
      cell === undefined || cell === null ? '' : String(cell),
    );
  });
}

function cloneRaw(raw: string[][]): string[][] {
  return raw.map((r) => [...r]);
}

function ensureCell(raw: string[][], row: number, col: number, val: string): void {
  while (raw.length <= row) {
    raw.push([]);
  }
  const line = [...raw[row]];
  while (line.length <= col) {
    line.push('');
  }
  line[col] = val;
  raw[row] = line;
}

export function parseKeyedTable<T extends Record<string, string | undefined>>(
  table: string[][],
): T[] {
  if (!table || table.length < 2) return [];
  const headers = table[0];
  if (!headers) return [];
  return table.slice(1).map((row) => {
    const obj: Record<string, string | undefined> = {};
    headers.forEach((header, i) => {
      if (header !== undefined && header !== '') {
        obj[header] = row[i];
      }
    });
    return obj as T;
  });
}

export function parseConstSheet(raw: string[][]): ConstDict {
  const dict: ConstDict = {};
  if (!raw || raw.length < 2) return dict;
  raw.slice(1).forEach((row) => {
    const k = row[0];
    const v = row[1];
    if (k && v !== undefined) {
      dict[k] = v;
    }
  });
  return dict;
}

function parseTermsForStore(raw: string[][]): TermsRow[] {
  return parseKeyedTable<TermsRow>(raw).filter(
    (t) => String(t.USE).toUpperCase() === 'TRUE',
  );
}

export function buildApiSnapshotFromRawMatrices(
  exportRaw: string[][],
  termsRaw: string[][],
  scoringRaw: string[][],
  constRaw: string[][],
  metalRaw: string[][],
): ApiDataSnapshot {
  return {
    export: { raw: exportRaw, parsed: parseKeyedTable<ExportRow>(exportRaw) },
    terms: { raw: termsRaw, parsed: parseTermsForStore(termsRaw) },
    scoring: {
      raw: scoringRaw,
      parsed: parseKeyedTable<ScoringRow>(scoringRaw),
    },
    const: { raw: constRaw, parsed: parseConstSheet(constRaw) },
    metal: { raw: metalRaw, parsed: parseKeyedTable<MetalRow>(metalRaw) },
  };
}

// ==========================================
// 4. ICONS (INLINE SVG)
// ==========================================

export const Icons: Record<string, FC<{ className?: string }>> = {
  Table: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
  ),
  Excel: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
  ),
  FileUp: (props: React.SVGProps<SVGSVGElement>) => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m6.75 12l-3-3m0 0l-3 3m3-3v6m-1.5-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  ),
  FileDown: (props: React.SVGProps<SVGSVGElement>) => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m.75 12l3 3m0 0l3-3m-3 3v-6m-1.5-9H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
    </svg>
  ),
  Calculator: (props: React.SVGProps<SVGSVGElement>) => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
      <rect x="4" y="3" width="16" height="18" rx="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8" y="7" width="8" height="3" rx="1" strokeLinecap="round" strokeLinejoin="round" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01M16 17h.01" />
    </svg>
  ),
  Lock: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
  ),
  Close: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
  ),
  Database: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" /></svg>
  ),
  ChevronDown: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
  ),
  CaretUp: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
  ),
  CaretDown: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
  ),
  Alert: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
  ),
  Settings: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
  ),
  Search: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
  ),
  Undo: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" /></svg>
  ),
  Redo: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 10h-10a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" /></svg>
  ),
  Refresh: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
  ),
  User: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
  ),
  Building: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  ),
  Pdf: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" /><path strokeLinecap="round" strokeLinejoin="round" d="M9 9h1.5m1.5 0H15m-6 4h6m-6 4h6" /></svg>
  ),
  Spinner: ({ className }) => (
    <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
  ),
  Check: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
  ),
  Upload: (props: React.SVGProps<SVGSVGElement>) => (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
    </svg>
  ),
  Trash: ({ className }) => (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  ),
};

// ==========================================
// 5. UI COMPONENTS (HEADLESS UI + FLOATING UI)
// ==========================================

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
}

export function Modal({ open, onClose, title, children, footer, maxWidth = 'max-w-6xl' }: ModalProps) {
  return (
    <Transition show={open}>
      <Dialog onClose={onClose} className="relative z-[200]">
        <TransitionChild {...TRANSITION_CLASSES.backdrop}>
          <DialogBackdrop className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" />
        </TransitionChild>
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <TransitionChild {...TRANSITION_CLASSES.modal}>
            <DialogPanel className={`w-full ${maxWidth} rounded-2xl border border-slate-200 bg-white shadow-2xl flex flex-col max-h-[90vh]`}>
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <DialogTitle className="text-xl font-semibold text-slate-800">{title}</DialogTitle>
                <button type="button" onClick={onClose} className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600" aria-label="Закрыть">
                  <Icons.Close className="h-5 w-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto flex-1 text-sm text-slate-700">{children}</div>
              {footer ? <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 rounded-b-2xl flex justify-end gap-3">{footer}</div> : null}
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  );
}

export interface UiListboxProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
  icon?: ReactNode;
}

export function UiListbox({ value, onChange, options, disabled = false, className = '', icon }: UiListboxProps) {
  const selectedOption = options.find(o => o.value === value) || options[0];

  const { refs, floatingStyles } = useFloating({
    placement: 'bottom-start',
    middleware: [offset(4), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });

  return (
    <Listbox value={value} onChange={onChange} disabled={disabled}>
      {({ open }) => (
        <div className={`relative ${className}`}>
          <ListboxButton 
            ref={refs.setReference}
            className="relative w-full flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-1.5 text-left text-[13px] font-semibold text-slate-800 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-1 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
              <span className="truncate">{selectedOption?.label || 'Выберите...'}</span>
            </span>
            <Icons.ChevronDown className="ml-2 h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          </ListboxButton>

          <FloatingPortal>
            <Transition show={open} {...TRANSITION_CLASSES.popover}>
              <ListboxOptions 
                static
                ref={refs.setFloating}
                style={floatingStyles}
                className="z-[300] max-h-60 w-[var(--radix-select-trigger-width)] min-w-[160px] overflow-auto rounded-md bg-white py-1 text-sm shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none"
              >
                {options.map((option) => (
                  <ListboxOption
                    key={option.value}
                    className={({ focus }) =>
                      `relative cursor-pointer select-none py-2 pl-10 pr-4 ${
                        focus ? 'bg-slate-100 text-slate-900' : 'text-slate-700'
                      }`
                    }
                    value={option.value}
                  >
                    {({ selected }) => (
                      <>
                        <span className={`block truncate ${selected ? 'font-bold' : 'font-medium'}`}>
                          {option.label}
                        </span>
                        {selected ? (
                          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-600">
                            <Icons.Check className="h-4 w-4" aria-hidden="true" />
                          </span>
                        ) : null}
                      </>
                    )}
                  </ListboxOption>
                ))}
              </ListboxOptions>
            </Transition>
          </FloatingPortal>
        </div>
      )}
    </Listbox>
  );
}

export interface UiPopoverProps {
  label: ReactNode;
  children?: ReactNode;
  panel: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
}

export function UiPopover({ label, children, panel, className = '' }: UiPopoverProps) {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    middleware: [offset(8), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });
  const click = useClick(context);
  const dismiss = useDismiss(context);
  const role = useRole(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  return (
    <div className={className}>
      <button type="button" ref={(el) => { refs.setReference(el); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50" {...getReferenceProps()}>
        {label}
        {children}
      </button>
      <FloatingPortal>
        <Transition show={open} {...TRANSITION_CLASSES.popover}>
          <div ref={(node) => { refs.setFloating(node); }} style={floatingStyles} className="z-[240] max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 shadow-xl outline-none" {...getFloatingProps()}>
            {typeof panel === 'function' ? panel(() => setOpen(false)) : panel}
          </div>
        </Transition>
      </FloatingPortal>
    </div>
  );
}

export interface UiTooltipProps {
  content: ReactNode;
  children: ReactNode;
  className?: string;
}

export function UiTooltip({ content, children, className = '' }: UiTooltipProps) {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'top',
    middleware: [offset(6), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });
  const hover = useHover(context, { move: false, delay: { open: 250, close: 50 } });
  const focus = useFocus(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'tooltip' });
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss, role]);

  return (
    <span className={`relative inline-flex ${className}`}>
      <span ref={(el) => { refs.setReference(el); }} {...getReferenceProps()}>{children}</span>
      <FloatingPortal>
        <Transition show={open} {...TRANSITION_CLASSES.popover}>
          <div ref={(node) => { refs.setFloating(node); }} style={floatingStyles} className="z-[240] max-w-xs rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg" {...getFloatingProps()}>
            {content}
          </div>
        </Transition>
      </FloatingPortal>
    </span>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="w-full p-4 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 w-full bg-slate-200 animate-pulse rounded-md" />
      ))}
    </div>
  );
}

export type NumberInputVariant = 'currency' | 'mass' | 'percent' | 'plain';

export interface NumberInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onPushHistory?: () => void;
  onBlur?: (val: string) => void;
  variant?: NumberInputVariant;
  wheelStep?: number;
  fallbackWheelValue?: number;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  allowNegative?: boolean;
}

const numberInputBaseClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm text-slate-800 outline-none ring-slate-400 focus:border-slate-400 focus:ring-1 disabled:bg-slate-50';

function defaultWheelStep(variant: NumberInputVariant): number {
  switch (variant) {
    case 'currency': return 100000;
    case 'mass': return 10;
    case 'percent': return 1;
    default: return 1;
  }
}

function parseLooseNumber(raw: string): number {
  const s = raw.replace(/\s/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  if (s === '' || s === '-' || s === '.') return 0;
  const n = parseFloat(s);
  return Number.isNaN(n) ? 0 : n;
}

function formatWheelLocal(n: number, variant: NumberInputVariant, allowNegative: boolean): string {
  const v = allowNegative ? n : Math.max(0, n);
  switch (variant) {
    case 'currency': return v.toFixed(2);
    case 'mass': return String(Math.round(v * 10000) / 10000);
    case 'percent': return v.toFixed(1);
    default: return String(Math.round(v * 1e8) / 1e8);
  }
}

export function NumberInput({
  id,
  value,
  onChange,
  onPushHistory,
  onBlur,
  variant = 'plain',
  wheelStep: wheelStepProp,
  fallbackWheelValue,
  disabled = false,
  placeholder,
  className = '',
  allowNegative = false,
}: NumberInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [local, setLocal] = useState(value);
  // Фаза 6: фокус через React-состояние (onFocus/onBlur) вместо document.activeElement
  // (wheel-handler-reads-document-activeelement) — прокрутка колесом действует только на сфокусированном поле.
  const [isFocused, setIsFocused] = useState(false);
  const wheelStep = wheelStepProp ?? defaultWheelStep(variant);

  useEffect(() => {
    setLocal(value);
  }, [value]);

  const commit = () => {
    setIsFocused(false);
    if (local !== value) {
      if (onPushHistory) onPushHistory();
      onChange(local);
    }
    if (onBlur) onBlur(local);
  };

  const handleWheel = (e: WheelEvent<HTMLInputElement>) => {
    if (!isFocused) return;
    e.preventDefault();
    const direction = e.deltaY < 0 ? 1 : -1;
    
    const base = (local === '' && fallbackWheelValue !== undefined) 
      ? fallbackWheelValue 
      : parseLooseNumber(local);
      
    const next = base + direction * wheelStep;
    setLocal(formatWheelLocal(next, variant, allowNegative));
  };

  const formatProps =
    variant === 'currency'
      ? { thousandSeparator: ' ', decimalSeparator: '.', decimalScale: 2, fixedDecimalScale: false }
      : variant === 'mass'
        ? { thousandSeparator: ' ', decimalSeparator: '.', decimalScale: 4, fixedDecimalScale: false }
        : variant === 'percent'
          ? { thousandSeparator: ' ', decimalSeparator: '.', decimalScale: 1 }
          : { thousandSeparator: undefined as string | undefined, decimalSeparator: '.', decimalScale: 8, fixedDecimalScale: false };

  return (
    <NumericFormat
      id={inputId}
      disabled={disabled}
      placeholder={placeholder}
      allowNegative={allowNegative}
      value={local}
      autoComplete="off"
      onValueChange={(vals) => { setLocal(vals.value); }}
      onFocus={() => setIsFocused(true)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          (e.target as HTMLInputElement).blur();
        }
      }}
      onWheel={handleWheel}
      className={`${numberInputBaseClass} ${className}`.trim()}
      {...formatProps}
    />
  );
}

/**
 * Фаза 6 (фича 012): единая фабрика memoized-строки таблицы (заменяет 3 изоморфные копии
 * MemoizedTableRow в WholesaleTab/ContractTab/AgencyTab; memoized-tablerow-structural-clone-x3).
 * Разметка `<tr>/<td>` и ядро компаратора едины; вкладка передаёт `factZoneStart` (порог фактовой зоны)
 * и список `compareFields` — извлекатели сравниваемых полей `calc` (набор специфичен для формы *CalcResult
 * каждой вкладки: sumPlan только у Опта, customLoss у Подряда/Агента, isPromoApplied только у Опта и т.д.).
 * Поведение (разметка/классы/пропуск перерисовки) сохранено бит-в-бит.
 */
export function createMemoizedRow<T extends { id: string; calc: { isActive: boolean } }>(
  factZoneStart: number,
  compareFields: ReadonlyArray<(calc: T['calc']) => unknown>,
) {
  return memo(
    ({ row }: { row: Row<T> }) => {
      const isActive = row.original.calc.isActive;
      return (
        <tr className={`group transition-colors duration-150 border-b border-slate-200 h-[56px] ${isActive ? 'bg-white' : 'bg-slate-50/40 opacity-70'}`}>
          {row.getVisibleCells().map((cell: Cell<T, unknown>, index: number) => {
            const isFactZone = index >= factZoneStart;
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
    },
    (prev, next) => {
      if (prev.row.original.id !== next.row.original.id) return false;
      const p = prev.row.original.calc;
      const n = next.row.original.calc;
      for (const field of compareFields) {
        if (field(p) !== field(n)) return false;
      }
      return true;
    },
  );
}

// Фаза 6 (фича 012): общие className изоморфных колонок + патчер строки ввода
// (input-columns-isomorphic-jsx — по решению владельца вынесены ТОЛЬКО константы+хелпер, структура
// `columns` остаётся во вкладке). className первых колонок (Металл/Группа) байт-в-байт идентичны на 3 вкладках.
export const METAL_BADGE_CLASS =
  'inline-block px-2 py-0.5 bg-slate-100 text-slate-600 text-[11px] font-semibold rounded border border-slate-200 whitespace-nowrap';
export const GROUP_NAME_CLASS = 'block w-full truncate font-medium text-slate-800 text-[13px]';

/**
 * Фабрика «bind»-патчера строки ввода: связывает get/set пару конкретного стора (ключ rowInputs и имя
 * сеттера различаются — rowInputs/contractRowInputs/agencyRowInputs, setRowInput/setContractRowInput/
 * setAgencyRowInput — поэтому передаются замыканиями). Возвращает `patchRow(id, fallback, patch)`,
 * дублировавшийся построчно в каждой input-колонке всех вкладок (input-columns-isomorphic-jsx).
 * Поведение идентично прежнему: текущее значение (или fallback = calc.input) → merge patch → set.
 */
export function makeRowPatcher<TInput>(
  getRowInputs: () => Record<string, TInput>,
  setRow: (id: string, value: TInput) => void,
) {
  return (id: string, fallback: TInput, patch: Partial<TInput>): void => {
    setRow(id, { ...(getRowInputs()[id] ?? fallback), ...patch });
  };
}

export const DealHealthWidget = memo(function DealHealthWidget({
  factMargin,
  scoringMargin,
  limitMargin,
  targetMargin,
  isDealEmpty,
}: {
  factMargin: number;
  scoringMargin: number;
  limitMargin: number;
  targetMargin: number;
  isDealEmpty: boolean;
}) {
  const maxScale = Math.max(targetMargin, factMargin, 0.01) * 1.2;
  const hideScoring =
    scoringMargin < limitMargin ||
    scoringMargin > targetMargin ||
    Math.abs(scoringMargin - limitMargin) < 0.01 ||
    Math.abs(scoringMargin - targetMargin) < 0.01;
  const toPct = (val: number) =>
    Math.max(0, Math.min(100, (val / maxScale) * 100));

  const wLimit = toPct(limitMargin);
  
  const wRisk = hideScoring
    ? toPct(targetMargin - limitMargin)
    : toPct(scoringMargin - limitMargin);
  const wNormal = hideScoring ? 0 : toPct(targetMargin - scoringMargin);
  const wTarget = 100 - wLimit - wRisk - wNormal;

  const factPos = toPct(factMargin);

  let statusText = 'Вне допуска';
  let statusColor = 'text-rose-600';

  if (isDealEmpty) {
    statusText = 'Пусто';
    statusColor = 'text-slate-400';
  } else if (factMargin >= targetMargin) {
    statusText = 'Целевая';
    statusColor = 'text-emerald-600';
  } else if (!hideScoring && factMargin >= scoringMargin) {
    statusText = 'Нормативная';
    statusColor = 'text-slate-700';
  } else if (factMargin >= limitMargin) {
    statusText = 'В допуске';
    statusColor = 'text-amber-600';
  }

  const formatPct = (val: number) => `${(val * 100).toFixed(1)}%`;

  let lLimit = wLimit;
  let lScoring = wLimit + wRisk;
  let lTarget = wLimit + wRisk + wNormal;
  const MIN_DIST = 16;
  if (hideScoring) {
    if (lTarget - lLimit < MIN_DIST) {
      const diff = MIN_DIST - (lTarget - lLimit);
      lLimit -= diff / 2;
      lTarget += diff / 2;
    }
  } else {
    if (lScoring - lLimit < MIN_DIST) {
      const diff = MIN_DIST - (lScoring - lLimit);
      lLimit -= diff / 2;
      lScoring += diff / 2;
    }
    if (lTarget - lScoring < MIN_DIST) {
      const diff = MIN_DIST - (lTarget - lScoring);
      lScoring -= diff / 2;
      lTarget += diff / 2;
    }
  }
  lLimit = Math.max(0, Math.min(100, lLimit));
  if (!hideScoring) lScoring = Math.max(0, Math.min(100, lScoring));
  lTarget = Math.max(0, Math.min(100, lTarget));

  return (
    <div className="relative flex h-[140px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-sm">
      <div className="flex items-end justify-between">
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Маржинальность:
          </span>
          <span className={`text-[13px] font-bold uppercase tracking-wider ${statusColor}`}>
            {statusText}
          </span>
        </div>
        <div className="text-right">
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Факт
          </p>
          <p className={`text-2xl font-bold leading-none tracking-tight tabular-nums ${statusColor}`}>
            {isDealEmpty ? '-' : formatPct(factMargin)}
          </p>
        </div>
      </div>

      <div className="relative mt-5">
        <div className="flex h-3 w-full overflow-hidden rounded-full border border-slate-100 bg-slate-50 shadow-inner">
          <div style={{ width: `${wLimit}%` }} className="border-r-[2px] border-white bg-rose-200" />
          <div style={{ width: `${wRisk}%` }} className="border-r-[2px] border-white bg-amber-200" />
          {!hideScoring ? (
            <div style={{ width: `${wNormal}%` }} className="border-r-[2px] border-white bg-slate-200" />
          ) : null}
          <div style={{ width: `${wTarget}%` }} className="bg-emerald-200" />
        </div>

        {!isDealEmpty ? (
          <div
            style={{ left: `${factPos}%` }}
            className="absolute -top-[5px] z-10 flex -translate-x-1/2 transform flex-col items-center transition-all duration-300 ease-out"
          >
            <div className="h-0 w-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-slate-800" />
            <div className="h-[18px] w-[2px] rounded-full bg-slate-800 shadow-sm" />
          </div>
        ) : null}

        <div className="relative mt-2.5 h-2 text-[10px] font-bold text-slate-500 tabular-nums">
          <span style={{ left: `${lLimit}%` }} className="absolute -translate-x-1/2 whitespace-nowrap">
            {formatPct(limitMargin)}
          </span>
          {!hideScoring ? (
            <span style={{ left: `${lScoring}%` }} className="absolute -translate-x-1/2 whitespace-nowrap">
              {formatPct(scoringMargin)}
            </span>
          ) : null}
          <span style={{ left: `${lTarget}%` }} className="absolute -translate-x-1/2 whitespace-nowrap">
            {formatPct(targetMargin)}
          </span>
        </div>
      </div>
    </div>
  );
});

export function SummaryBoard({ totalMetrics }: { totalMetrics: TotalMetrics }) {
  return (
    <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
      {/* Заголовок равен 16px с полосой внизу */}
      <h3 className="mb-3 border-b border-slate-200 pb-2 text-[16px] font-bold uppercase tracking-wider text-slate-800">
        Финансовый результат
      </h3>
      <div className="flex flex-col gap-3">
        
        <div className="flex items-end justify-between">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500">
            Товарооборот
          </span>
          <div className="text-right">
            <span className="text-[17px] font-bold tracking-tight text-slate-900 leading-none">
              {formatMoney(totalMetrics.dealSum)}
            </span>
            <span className="ml-1 text-[11px] font-medium text-slate-500 tabular-nums">
              ({formatNumStr(totalMetrics.dealMass)} г)
            </span>
          </div>
        </div>

        <div className="h-px w-full bg-slate-200" />
        
        <div className="flex items-end justify-between">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-emerald-700">
            Валовая маржа
          </span>
          <div className="text-right leading-none">
            <span className="text-base font-bold text-emerald-600">
              {formatMoney(totalMetrics.grossMargin)}
            </span>
            {/* Процент в скобках */}
            <span className="ml-1 text-[11px] font-bold text-emerald-600/70">
              ({formatPercent(totalMetrics.grossProfitability)})
            </span>
          </div>
        </div>

        <div className="flex items-end justify-between">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-emerald-700">
            Чистая маржа
          </span>
          <div className="text-right leading-none">
            <span className="text-base font-bold text-emerald-600">
              {formatMoney(totalMetrics.netMargin)}
            </span>
            {/* Процент в скобках */}
            <span className="ml-1 text-[11px] font-bold text-emerald-600/70">
              ({formatPercent(totalMetrics.netProfitability)})
            </span>
          </div>
        </div>

      </div>
    </div>
  );
}

export interface PaymentScheduleItem {
  label: string;
  value: ReactNode;
  isHighlight?: boolean;
}

export function PaymentScheduleWidget({
  paymentItems,
  metalItems = [],
  avgLoss = 0,
  showMetal = false,
}: {
  paymentItems: PaymentScheduleItem[];
  metalItems?: PaymentScheduleItem[];
  avgLoss?: number;
  showMetal?: boolean;
}) {
  return (
    <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
      <h3 className="mb-3 text-[16px] font-bold uppercase tracking-wider text-slate-800">
        Порядок расчетов
      </h3>
      
      <div className="flex flex-col gap-3">
        
        {/* --- БЛОК 1: ОПЛАТА (Белая карточка "счет") --- */}
        {paymentItems.length > 0 && (
          <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pb-1.5 border-b border-slate-100">
              Оплата
            </div>
            {paymentItems.map((item, idx) => (
              <div key={idx} className="flex items-end justify-between gap-4">
                <span className={`text-[11px] font-semibold uppercase tracking-wider leading-tight w-1/2 ${item.isHighlight ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {item.label}
                </span>
                <span className={`text-[15px] font-bold tracking-tight text-right w-1/2 ${item.isHighlight ? 'text-emerald-600' : 'text-slate-900'}`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* --- БЛОК 2: МЕТАЛЛ (Затемненная карточка "масса") --- */}
        {showMetal && metalItems.length > 0 && (
          <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200/80 bg-slate-200/50 p-3">
            <div className="flex items-center justify-between border-b border-slate-300/60 pb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Металл
              </span>
              {avgLoss > 0 && (
                <span className="text-[11px] font-medium text-slate-500 normal-case">
                  (потери <span className="text-[13px] font-bold text-slate-700">{formatPercent(avgLoss)}</span>)
                </span>
              )}
            </div>
            {metalItems.map((item, idx) => (
              <div key={idx} className="flex items-end justify-between gap-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider leading-tight w-1/2 text-slate-500">
                  {item.label}
                </span>
                <span className="text-[15px] font-bold tracking-tight text-right w-1/2 text-slate-700">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        )}
        
      </div>
    </div>
  );
}

export function EditableSelectCell({ value, onChange, options, onPushHistory }: { value: string; onChange: (val: string) => void; options: {value: string, label: string}[]; onPushHistory?: () => void }) {
  return (
    <select 
      value={value} 
      onChange={(e) => {
        if (e.target.value !== value) {
          if (onPushHistory) onPushHistory();
          onChange(e.target.value);
        }
      }} 
      className="w-full h-8 bg-transparent border border-transparent hover:border-slate-300 focus:border-slate-400 focus:bg-white rounded text-[13px] text-slate-800 outline-none cursor-pointer transition-colors"
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function EditableNumberCell({ value, onChange, disabled, stepBase, quickAdds, suffix, variant = 'currency', onPushHistory }: { value: string; onChange: (val: string) => void; disabled: boolean; stepBase: number; quickAdds?: number[]; suffix: string; variant?: 'currency' | 'mass' | 'percent'; onPushHistory?: () => void }) {
  const handleStep = (amount: number) => {
    if (disabled) return;
    const current = parseFloat(value || '0');
    const next = Math.max(0, current + amount);
    if (onPushHistory) onPushHistory();
    onChange(String(next));
  };
  return (
    <div className="group/cell flex flex-col">
      <div className="relative">
        <NumberInput value={value} disabled={disabled} variant={variant} fallbackWheelValue={stepBase} onChange={onChange} onPushHistory={onPushHistory} className="h-8 pr-10 text-[13px]" />
        <div className={`absolute right-5 top-1/2 -translate-y-1/2 flex flex-col gap-0 opacity-0 transition-opacity group-hover/cell:opacity-100 ${disabled ? 'hidden' : ''}`}>
          <button type="button" onClick={() => handleStep(variant === 'percent' ? 1 : variant === 'mass' ? 10 : 100000)} className="p-0.5 leading-none text-slate-400 hover:text-slate-800"><Icons.CaretUp className="h-2.5 w-2.5" /></button>
          <button type="button" onClick={() => handleStep(variant === 'percent' ? -1 : variant === 'mass' ? -10 : -100000)} className="p-0.5 leading-none text-slate-400 hover:text-slate-800"><Icons.CaretDown className="h-2.5 w-2.5" /></button>
        </div>
        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">{suffix}</span>
      </div>
      {quickAdds && !disabled && (
        <div className="mt-1 flex justify-end gap-1 opacity-0 transition-opacity group-hover/cell:opacity-100">
          {quickAdds.map(add => (
            <button key={add} onClick={() => handleStep(add)} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800">
              +{add >= 1000000 ? `${add/1000000}м` : add >= 1000 ? `${add/1000}к` : add}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 6. UI ABSTRACTIONS (LAYOUT & TABLE)
// ==========================================

export interface CalculatorLayoutProps {
  header: ReactNode;
  filters: ReactNode;
  table: ReactNode;
  sidebar: ReactNode;
  modals?: ReactNode;
}

export function CalculatorLayout({ header, filters, table, sidebar, modals }: CalculatorLayoutProps) {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 font-sans text-slate-800 selection:bg-slate-200 selection:text-slate-900 lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          {header}
          {filters}
          {table}
        </div>
        <aside className="flex min-h-0 w-full shrink-0 flex-col gap-4 lg:w-80 overflow-y-auto">
          {sidebar}
        </aside>
      </div>
      {modals}
    </>
  );
}

export interface ClientEditBlockProps {
  clientName: string;
  setClientName: (value: string) => void;
  clientInn: string;
  setClientInn: (value: string) => void;
}

/**
 * Блок ввода клиента (наименование + ИНН). Вынесен из трёх вкладок (Опт/Подряд/Агент),
 * где был байт-в-байт продублирован (client-edit-block-triplicated-identical, Фаза 2).
 */
export function ClientEditBlock({ clientName, setClientName, clientInn, setClientInn }: ClientEditBlockProps) {
  return (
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
}

export interface VirtualizedTableProps<T> {
  tableContainerRef: React.RefObject<HTMLDivElement | null>;
  table: Table<T>;
  colGroup: ReactNode;
  headerContent: ReactNode;
  renderRow: (row: Row<T>) => ReactNode;
  paddingTop: number;
  paddingBottom: number;
  virtualRows: VirtualItem[];
  colCount: number;
}

export function VirtualizedTable<T>({
  tableContainerRef,
  table,
  colGroup,
  headerContent,
  renderRow,
  paddingTop,
  paddingBottom,
  virtualRows,
  colCount
}: VirtualizedTableProps<T>) {
  return (
    <div ref={tableContainerRef as React.RefObject<HTMLDivElement>} className="flex-1 overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm min-h-0 relative">
      <table className="w-full text-left border-collapse min-w-[950px] table-fixed">
        {colGroup}
        <thead className="sticky top-0 z-20 shadow-sm ring-1 ring-slate-200 bg-white">
          {headerContent}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td colSpan={colCount} className="py-8 text-center text-sm text-slate-400">
                Нет данных для отображения. Проверьте фильтры.
              </td>
            </tr>
          ) : (
            <>
              {paddingTop > 0 && (
                <tr><td style={{ height: `${paddingTop}px` }} colSpan={colCount} /></tr>
              )}
              
              {virtualRows.map(virtualRow => {
                const row = table.getRowModel().rows[virtualRow.index];
                return renderRow(row);
              })}
              
              {paddingBottom > 0 && (
                <tr><td style={{ height: `${paddingBottom}px` }} colSpan={colCount} /></tr>
              )}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ==========================================
// 7. ZUSTAND: useApiStore (SWR Persisted)
// ==========================================

interface ApiStoreState extends ApiDataSnapshot {
  isError: boolean;
  setApiData: (snapshot: ApiDataSnapshot) => void;
  reportApiError: () => void;
  updateTechCell: (table: TechTableId, row: number, col: number, val: string) => void;
}

const emptyTable = <T,>(): SheetTable<T> => ({ raw: [], parsed: [] });
const emptyConst: ConstSheet = { raw: [], parsed: {} };

const emptyApiState: ApiDataSnapshot = {
  export: emptyTable<ExportRow>(),
  terms: emptyTable<TermsRow>(),
  scoring: emptyTable<ScoringRow>(),
  const: emptyConst,
  metal: emptyTable<MetalRow>(),
};

export const useApiStore = create<ApiStoreState>()(
  persist(
    (set, get) => ({
      ...emptyApiState,
      isError: false,

      setApiData: (snapshot) =>
        set({
          export: snapshot.export,
          terms: snapshot.terms,
          scoring: snapshot.scoring,
          const: snapshot.const,
          metal: snapshot.metal,
          isError: false,
        }),

      reportApiError: () => set({ isError: true }),

      updateTechCell: (table, row, col, val) => {
        const state = get();
        const raw = cloneRaw(
          table === 'export' ? state.export.raw : table === 'terms' ? state.terms.raw : table === 'scoring' ? state.scoring.raw : table === 'metal' ? state.metal.raw : state.const.raw,
        );
        ensureCell(raw, row, col, val);

        if (table === 'export') { set({ export: { raw, parsed: parseKeyedTable<ExportRow>(raw) } }); return; }
        if (table === 'terms') { set({ terms: { raw, parsed: parseTermsForStore(raw) } }); return; }
        if (table === 'scoring') { set({ scoring: { raw, parsed: parseKeyedTable<ScoringRow>(raw) } }); return; }
        if (table === 'metal') { set({ metal: { raw, parsed: parseKeyedTable<MetalRow>(raw) } }); return; }
        set({ const: { raw, parsed: parseConstSheet(raw) } });
      },
    }),
    {
      name: 'wholesale-api-cache',
      version: 1,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Фаза 5: persist-no-migrate-deal-stores (типизировать persisted-state)
      migrate: (persistedState: any, version: number) => {
        if (version !== 1) {
          toast.info('Структура данных обновлена, кэш очищен');
          return { ...emptyApiState, isError: false };
        }
        return persistedState;
      },
    }
  )
);

// ==========================================
// 8. ZUSTAND: useAppStore (Global UI & Profile)
// ==========================================

interface AppStoreState {
  activeTab: 'wholesale' | 'contract' | 'agency' | 'tech';
  isTechAuth: boolean;
  clientName: string;
  clientInn: string;
  
  setActiveTab: (tab: 'wholesale' | 'contract' | 'agency' | 'tech') => void;
  setIsTechAuth: (value: boolean) => void;
  setClientName: (v: string) => void;
  setClientInn: (v: string) => void;
  resetProfile: () => void;
}

export const useAppStore = create<AppStoreState>()(
  persist(
    (set) => ({
      activeTab: 'wholesale',
      isTechAuth: false,
      clientName: '',
      clientInn: '',
      
      setActiveTab: (tab) => set({ activeTab: tab }),
      setIsTechAuth: (value) => set({ isTechAuth: value }),
      setClientName: (clientName) => set({ clientName }),
      setClientInn: (clientInn) => set({ clientInn }),
      resetProfile: () => set({ clientName: '', clientInn: '' }),
    }),
    {
      name: 'app-cache',
      version: 1,
      // Фаза 5 (REQ-5.6): isTechAuth — session-only (tech-auth-persisted-two-paths). Тех-доступ не
      // переживает перезагрузку: персистим только профиль/активную вкладку. activeTab='tech' не
      // сохраняем (иначе после reload без isTechAuth открылся бы редактор сырых данных) — сброс на Опт.
      partialize: (state) => ({
        activeTab: state.activeTab === 'tech' ? 'wholesale' : state.activeTab,
        clientName: state.clientName,
        clientInn: state.clientInn,
      }),
    }
  )
);

// ==========================================
// 9. ZUSTAND: useWholesaleStore (Deal Data)
// ==========================================

interface WholesaleStoreState {
  hideEmpty: boolean;
  isPromoMode: boolean;
  grouping: DealGrouping;
  selectedMetals: string[];
  globalPaymentTerm: string;
  advanceDate: string;
  massActionType: 'margin' | 'discount' | 'price';
  massActionValue: string;
  
  totalShipment: string;
  totalShipmentDiamonds: string;
  deliveryCost: string;
  
  rowInputs: Record<string, RowInputState>;
  past: Record<string, RowInputState>[];
  future: Record<string, RowInputState>[];

  setHideEmpty: (value: boolean) => void;
  setIsPromoMode: (value: boolean) => void;
  setGrouping: (g: DealGrouping) => void;
  setSelectedMetals: (metals: string[]) => void;
  setGlobalPaymentTerm: (term: string) => void;
  setAdvanceDate: (date: string) => void;
  setMassActionType: (type: 'margin' | 'discount' | 'price') => void;
  setMassActionValue: (val: string) => void;
  
  setTotalShipment: (v: string) => void;
  setTotalShipmentDiamonds: (v: string) => void;
  setDeliveryCost: (v: string) => void;
  
  setRowInputs: (inputs: Record<string, RowInputState>) => void;
  setRowInput: (id: string, input: RowInputState) => void;
  
  resetDeal: () => void;
  resetFilters: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Фаза 4: calc-object-implicit-any-contract (типизировать CalcResult)
  applyMassAction: (visibleRowIds: string[], dealCalculations: Record<string, any>, constData: ConstDict) => void;
  applyGlobalMass: (visibleRowIds: string[], mass: string) => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  // Фаза 5 (REQ-5.2): отбросить осиротевшие rowInputs (ключей нет в текущих calculatorRows).
  pruneOrphans: (validRowIds: string[]) => void;
}

// ==========================================
// 9.0 Фабрика deal-стора (Фаза 5, REQ-5.1: deal-store-boilerplate-x3)
// ==========================================
//
// Общий каркас трёх deal-сторов (past/future + история + applyGlobalMass + pruneOrphans) вынесен сюда.
// Три стора — тонкие обёртки: специфичны только формула applyMassAction, resetDeal/resetFilters и
// вкладко-локальные экшены (applyGlobalLoss/setPriceType/…). Поведение undo/redo/history/mass сохранено
// ДОСЛОВНО (golden reverse-margin неизменен). Split-zustand сохранён: фабрика вызывается 3 раза и
// возвращает 3 независимых persisted-синглтона (Конституция §II).

/** Каркасные поля/экшены, которые предоставляет фабрика (общие для всех трёх deal-сторов). */
interface DealCommonState<TRowInput> {
  past: Record<string, TRowInput>[];
  future: Record<string, TRowInput>[];
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  applyGlobalMass: (visibleRowIds: string[], mass: string) => void;
  pruneOrphans: (validRowIds: string[]) => void;
}

/** Ключи, которые предоставляет фабрика; остальное (Omit) обязана дать обёртка (tab-слайс). */
type DealCommonKeys = keyof DealCommonState<unknown>;

/** Тип zustand `set` для конкретного состояния (updater или частичный объект). */
type DealSet<TState> = (
  partial: TState | Partial<TState> | ((state: TState) => TState | Partial<TState>),
  replace?: false,
) => void;

/** Хелперы, передаваемые в tab-слайс: чтение/запись строк, дефолт, атомарный набор истории. */
interface DealHelpers<TState, TRowInput> {
  getRows: (s: TState) => Record<string, TRowInput>;
  setRows: (rows: Record<string, TRowInput>) => Partial<TState>;
  makeDefaultInput: (s: TState) => TRowInput;
  /** Атомарный Partial для mutating-действий (applyMassAction/applyGlobalLoss): push истории + новые строки. */
  withHistory: (s: TState, nextRows: Record<string, TRowInput>) => Partial<TState>;
}

interface DealStoreConfig<TState extends DealCommonState<TRowInput>, TRowInput extends { massPlan: string }> {
  /** Читатель именованной карты строк (rowInputs/contractRowInputs/agencyRowInputs). */
  getRows: (s: TState) => Record<string, TRowInput>;
  /** Писатель карты строк — Partial с нужным именованным ключом. */
  setRows: (rows: Record<string, TRowInput>) => Partial<TState>;
  /** Дефолт строки при mass/global-действиях (специфичен по вкладке). */
  makeDefaultInput: (s: TState) => TRowInput;
  /** Вкладко-специфичный слайс: поля/сеттеры/resetDeal/resetFilters/applyMassAction/applyGlobalLoss/… */
  createTabSlice: (
    set: DealSet<TState>,
    get: () => TState,
    helpers: DealHelpers<TState, TRowInput>,
  ) => Omit<TState, DealCommonKeys>;
  persistName: string;
  persistVersion: number;
}

/**
 * Создать deal-стор с общим каркасом истории. Возвращает независимый persisted-zustand-стор
 * (split сохранён). Каркас (past/future/pushHistory/undo/redo/applyGlobalMass/pruneOrphans) построен
 * дословно из прежних трёх копий; отличие сторов — только в `createTabSlice`.
 */
function createDealStore<
  TState extends DealCommonState<TRowInput>,
  TRowInput extends { massPlan: string },
>(config: DealStoreConfig<TState, TRowInput>) {
  const { getRows, setRows, makeDefaultInput } = config;

  return create<TState>()(
    persist(
      (set, get) => {
        const dealSet = set as DealSet<TState>;

        const withHistory = (s: TState, nextRows: Record<string, TRowInput>): Partial<TState> =>
          ({
            past: [...s.past, getRows(s)].slice(-50),
            future: [] as Record<string, TRowInput>[],
            ...setRows(nextRows),
          } as Partial<TState>);

        const common: Pick<TState, DealCommonKeys> = {
          past: [] as Record<string, TRowInput>[],
          future: [] as Record<string, TRowInput>[],

          pushHistory: () =>
            dealSet((s) => ({
              past: [...s.past, getRows(s)].slice(-50),
              future: [] as Record<string, TRowInput>[],
            } as Partial<TState>)),

          undo: () =>
            dealSet((s) => {
              if (s.past.length === 0) return {} as Partial<TState>;
              const prev = s.past[s.past.length - 1];
              return {
                past: s.past.slice(0, -1),
                future: [getRows(s), ...s.future],
                ...setRows(prev),
              } as Partial<TState>;
            }),

          redo: () =>
            dealSet((s) => {
              if (s.future.length === 0) return {} as Partial<TState>;
              const next = s.future[0];
              return {
                past: [...s.past, getRows(s)],
                future: s.future.slice(1),
                ...setRows(next),
              } as Partial<TState>;
            }),

          applyGlobalMass: (visibleRowIds: string[], mass: string) =>
            dealSet((s) => {
              const nextRows = { ...getRows(s) };
              visibleRowIds.forEach((id) => {
                const currentInput = nextRows[id] || makeDefaultInput(s);
                nextRows[id] = { ...currentInput, massPlan: mass };
              });
              return withHistory(s, nextRows);
            }),

          pruneOrphans: (validRowIds: string[]) =>
            dealSet((s) => {
              const rows = getRows(s);
              const valid = new Set(validRowIds);
              const next: Record<string, TRowInput> = {};
              let changed = false;
              for (const key of Object.keys(rows)) {
                if (valid.has(key)) next[key] = rows[key];
                else changed = true;
              }
              return changed ? setRows(next) : ({} as Partial<TState>);
            }),
        } as Pick<TState, DealCommonKeys>;

        const helpers: DealHelpers<TState, TRowInput> = { getRows, setRows, makeDefaultInput, withHistory };
        const tabSlice = config.createTabSlice(dealSet, get, helpers);

        // common (Pick<TState,DealCommonKeys>) + tabSlice (Omit<TState,DealCommonKeys>) = TState по построению;
        // дженерик-вывод TS этого не доказывает, поэтому один локальный каст через unknown.
        return { ...common, ...tabSlice } as unknown as TState;
      },
      {
        name: config.persistName,
        version: config.persistVersion,
        // Фаза 5 (REQ-5.2): НЕ персистить past/future — история не переживает перезагрузку
        // (persist-no-migrate-deal-stores). Фаза 6: явно исключаем и функции-экшены (их и так отсекал
        // JSON.stringify — чистим для явности, чтобы persist-снимок содержал только сериализуемые данные).
        partialize: (state) => {
          const out: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(state as Record<string, unknown>)) {
            if (key === 'past' || key === 'future' || typeof value === 'function') continue;
            out[key] = value;
          }
          return out as unknown as Partial<TState>;
        },
        // Частичный migrate (Фаза 5, REQ-5.2): zustand вызывает migrate ТОЛЬКО при несовпадении версии,
        // поэтому прежняя ветка «равная версия» была недостижима (Фаза 6 убрала мёртвую else) —
        // равноверсионную гидрацию покрывает merge ниже. Здесь: сохранить совместимую активную сделку
        // (карту строк), несовместимое (фильтры/флаги) сбросить к дефолтам через merge с initial-state;
        // past/future всегда пусты после гидрации.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- persisted-state приходит untyped из localStorage
        migrate: (persisted: any) => {
          const rawRows =
            persisted && typeof persisted === 'object' ? getRows(persisted as TState) : undefined;
          const rows: Record<string, TRowInput> =
            rawRows && typeof rawRows === 'object' && !Array.isArray(rawRows) ? rawRows : {};
          return { ...setRows(rows), past: [], future: [] } as unknown as TState;
        },
        // merge гарантирует пустую историю при ЛЮБОЙ гидрации, даже когда migrate НЕ вызывается
        // (совпадающая версия): у существующих пользователей Опта (version:2) в localStorage могли
        // остаться past/future от прежнего кода без partialize — здесь они детерминированно чистятся.
        merge: (persisted, current) =>
          ({ ...current, ...(persisted as object), past: [], future: [] } as TState),
      },
    ),
  );
}

export const useWholesaleStore = createDealStore<WholesaleStoreState, RowInputState>({
  getRows: (s) => s.rowInputs,
  setRows: (rowInputs) => ({ rowInputs }),
  makeDefaultInput: (s) => ({ paymentTerm: s.globalPaymentTerm, manualDiscount: '', massPlan: '', sumPlan: '' }),
  persistName: 'wholesale-deal-cache',
  persistVersion: 2,
  createTabSlice: (set, _get, h) => ({
    hideEmpty: false,
    isPromoMode: false,
    grouping: 'Аналитическая группа',
    selectedMetals: ['Золото 585'],
    globalPaymentTerm: '',
    advanceDate: '',
    massActionType: 'discount',
    massActionValue: '',

    totalShipment: '',
    totalShipmentDiamonds: '',
    deliveryCost: '',

    rowInputs: {},

    setHideEmpty: (value) => set({ hideEmpty: value }),
    setIsPromoMode: (value) => set({ isPromoMode: value }),
    setGrouping: (grouping) => set({ grouping }),
    setSelectedMetals: (selectedMetals) => set({ selectedMetals }),
    setGlobalPaymentTerm: (globalPaymentTerm) => set({ globalPaymentTerm }),
    setAdvanceDate: (advanceDate) => set({ advanceDate }),
    setMassActionType: (massActionType) => set({ massActionType }),
    setMassActionValue: (massActionValue) => set({ massActionValue }),

    setTotalShipment: (totalShipment) => set({ totalShipment }),
    setTotalShipmentDiamonds: (totalShipmentDiamonds) => set({ totalShipmentDiamonds }),
    setDeliveryCost: (deliveryCost) => set({ deliveryCost }),

    setRowInputs: (rowInputs) => set({ rowInputs }),
    setRowInput: (id, input) => set((s) => ({ rowInputs: { ...s.rowInputs, [id]: input } })),

    resetDeal: () => set({
      rowInputs: {},
      totalShipment: '',
      totalShipmentDiamonds: '',
      deliveryCost: '',
      past: [],
      future: [],
      advanceDate: '',
      globalPaymentTerm: '',
      hideEmpty: false,
      isPromoMode: false,
      selectedMetals: ['Золото 585'],
      massActionType: 'discount',
      massActionValue: '',
    }),

    resetFilters: () => set((state) => {
      const nextInputs = { ...state.rowInputs };
      Object.keys(nextInputs).forEach(id => {
        nextInputs[id] = {
          ...nextInputs[id],
          manualDiscount: '',
          paymentTerm: ''
        };
      });

      return {
        advanceDate: '',
        globalPaymentTerm: '',
        hideEmpty: false,
        isPromoMode: false,
        selectedMetals: ['Золото 585'],
        massActionType: 'discount',
        massActionValue: '',
        rowInputs: nextInputs,
      };
    }),

    applyMassAction: (visibleRowIds, dealCalculations, constData) => set((state) => {
      const val = parseNum(state.massActionValue);
      if (val === 0 && state.massActionType !== 'discount') return state;

      const nextInputs = { ...state.rowInputs };
      const nds = getNds(constData);

      visibleRowIds.forEach(id => {
        const calc = dealCalculations[id];
        if (!calc || !calc.isActive) return;

        let newDiscount = 0;
        if (state.massActionType === 'discount') {
          newDiscount = parseUserInputPercent(state.massActionValue);
        } else if (state.massActionType === 'price') {
          const basePrice = calc.avgs.avgPrice * (1 + calc.markupPrice);
          newDiscount = discountForTargetPrice(val, basePrice);
        } else if (state.massActionType === 'margin') {
          const targetMargin = Math.min(parseUserInputPercent(state.massActionValue), 0.99);
          const baseRevenue = calc.massDeal * calc.avgs.avgPrice * (1 + calc.markupPrice);
          newDiscount = wholesaleDiscountForMargin(calc.ccDeal, baseRevenue, nds, targetMargin);
        }

        newDiscount = Math.min(newDiscount, 1);

        const currentInput = nextInputs[id] || { paymentTerm: state.globalPaymentTerm, manualDiscount: '', massPlan: '', sumPlan: '' };
        nextInputs[id] = { ...currentInput, manualDiscount: (newDiscount * 100).toFixed(2) };
      });

      return h.withHistory(state, nextInputs);
    }),
  }),
});

// ==========================================
// 9.5 ZUSTAND: useContractStore (Contract Deal Data)
// ==========================================

interface ContractStoreState {
  priceType: 'Лом' | 'Чистота';
  marginWithMetal: boolean;
  grouping: DealGrouping;
  selectedMetals: string[];
  historyMass: string;
  deliveryCost: string;
  massActionType: 'margin' | 'discount' | 'price';
  massActionValue: string;
  massActionLoss: string;
  hideEmpty: boolean;
  
  contractRowInputs: Record<string, ContractRowInputState>;
  past: Record<string, ContractRowInputState>[];
  future: Record<string, ContractRowInputState>[];

  setPriceType: (v: 'Лом' | 'Чистота') => void;
  setMarginWithMetal: (v: boolean) => void;
  setGrouping: (g: DealGrouping) => void;
  setSelectedMetals: (metals: string[]) => void;
  setHistoryMass: (v: string) => void;
  setDeliveryCost: (v: string) => void;
  setMassActionType: (type: 'margin' | 'discount' | 'price') => void;
  setMassActionValue: (val: string) => void;
  setMassActionLoss: (val: string) => void;
  setHideEmpty: (v: boolean) => void;
  
  setContractRowInputs: (inputs: Record<string, ContractRowInputState>) => void;
  setContractRowInput: (id: string, input: ContractRowInputState) => void;
  
  resetDeal: () => void;
  resetFilters: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Фаза 4: calc-object-implicit-any-contract (типизировать CalcResult)
  applyMassAction: (visibleRowIds: string[], dealCalculations: Record<string, any>, constData: ConstDict) => void;
  applyGlobalMass: (visibleRowIds: string[], mass: string) => void;
  applyGlobalLoss: (visibleRowIds: string[], loss: string) => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  // Фаза 5 (REQ-5.2): отбросить осиротевшие rowInputs (ключей нет в текущих calculatorRows).
  pruneOrphans: (validRowIds: string[]) => void;
}

export const useContractStore = createDealStore<ContractStoreState, ContractRowInputState>({
  getRows: (s) => s.contractRowInputs,
  setRows: (contractRowInputs) => ({ contractRowInputs }),
  makeDefaultInput: () => ({ manualDiscount: '', massPlan: '', customLoss: '' }),
  persistName: 'contract-deal-cache',
  persistVersion: 1,
  createTabSlice: (set, _get, h) => ({
    priceType: 'Лом',
    marginWithMetal: true,
    grouping: 'Группа Рарус',
    selectedMetals: ['Золото 585'],
    historyMass: '',
    deliveryCost: '',
    massActionType: 'discount',
    massActionValue: '',
    massActionLoss: '',
    hideEmpty: false,
    contractRowInputs: {},

    setPriceType: (v) => set((state) => {
      const nextInputs = { ...state.contractRowInputs };
      Object.keys(nextInputs).forEach(id => {
        nextInputs[id] = {
          ...nextInputs[id],
          customLoss: ''
        };
      });

      return {
        priceType: v,
        contractRowInputs: nextInputs
      };
    }),
    setMarginWithMetal: (v) => set({ marginWithMetal: v }),
    setGrouping: (grouping) => set({ grouping }),
    setSelectedMetals: (selectedMetals) => set({ selectedMetals }),
    setHistoryMass: (v) => set({ historyMass: v }),
    setDeliveryCost: (v) => set({ deliveryCost: v }),
    setMassActionType: (v) => set({ massActionType: v }),
    setMassActionValue: (v) => set({ massActionValue: v }),
    setMassActionLoss: (v) => set({ massActionLoss: v }),
    setHideEmpty: (v) => set({ hideEmpty: v }),

    setContractRowInputs: (inputs) => set({ contractRowInputs: inputs }),
    setContractRowInput: (id, input) => set((s) => ({ contractRowInputs: { ...s.contractRowInputs, [id]: input } })),

    resetDeal: () => set({
      contractRowInputs: {},
      historyMass: '',
      deliveryCost: '',
      past: [],
      future: [],
      priceType: 'Лом',
      marginWithMetal: true,
      selectedMetals: ['Золото 585'],
      massActionType: 'discount',
      massActionValue: '',
      massActionLoss: '',
      hideEmpty: false,
    }),

    resetFilters: () => set((state) => {
      const nextInputs = { ...state.contractRowInputs };
      Object.keys(nextInputs).forEach(id => {
        nextInputs[id] = {
          ...nextInputs[id],
          manualDiscount: '',
          customLoss: ''
        };
      });

      return {
        priceType: 'Лом',
        marginWithMetal: true,
        selectedMetals: ['Золото 585'],
        massActionType: 'discount',
        massActionValue: '',
        massActionLoss: '',
        hideEmpty: false,
        contractRowInputs: nextInputs,
      };
    }),

    applyMassAction: (visibleRowIds, dealCalculations, constData) => set((state) => {
      const val = parseNum(state.massActionValue);
      if (val === 0 && state.massActionType !== 'discount') return state;

      const nextInputs = { ...state.contractRowInputs };
      const nds = getNds(constData);

      visibleRowIds.forEach(id => {
        const calc = dealCalculations[id];
        if (!calc || !calc.isActive) return;

        let newDiscount = 0;
        if (state.massActionType === 'discount') {
          newDiscount = parseUserInputPercent(state.massActionValue);
        } else if (state.massActionType === 'price') {
          newDiscount = discountForTargetPrice(val, calc.avgs.avgWorkPrice);
        } else if (state.massActionType === 'margin') {
          const targetMargin = Math.min(parseUserInputPercent(state.massActionValue), 0.99);
          const Rw = (calc.avgs.avgWorkPrice * calc.massDeal) / nds;
          const Rm = calc.massDeal * calc.lossClient * calc.baseMetal;
          const Mb = calc.massDeal * calc.baseMetal;
          newDiscount = contractDiscountForMargin(calc.cost, Rw, Rm, Mb, targetMargin, state.marginWithMetal);
        }

        newDiscount = Math.min(newDiscount, 1); // REQ-3.2 (Фаза 3): только верхний клэмп; наценка (скидка<0) допустима везде (решение №1)
        const currentInput = nextInputs[id] || { manualDiscount: '', massPlan: '', customLoss: '' };
        nextInputs[id] = { ...currentInput, manualDiscount: (newDiscount * 100).toFixed(2) };
      });

      return h.withHistory(state, nextInputs);
    }),

    applyGlobalLoss: (visibleRowIds, loss) => set((state) => {
      const nextInputs = { ...state.contractRowInputs };
      visibleRowIds.forEach(id => {
        const currentInput = nextInputs[id] || { manualDiscount: '', massPlan: '', customLoss: '' };
        nextInputs[id] = { ...currentInput, customLoss: loss };
      });
      return h.withHistory(state, nextInputs);
    }),
  }),
});

// ==========================================
// 9.6 ZUSTAND: useAgencyStore (Agency Deal Data)
// ==========================================

interface AgencyStoreState {
  priceType: 'Лом' | 'Чистота';
  goldPrice: string;
  grouping: DealGrouping;
  selectedMetals: string[];
  deliveryCost: string;
  globalPaymentTerm: string;
  massActionType: 'margin' | 'discount' | 'price';
  massActionValue: string;
  massActionLoss: string;
  hideEmpty: boolean;
  
  agencyRowInputs: Record<string, AgencyRowInputState>;
  past: Record<string, AgencyRowInputState>[];
  future: Record<string, AgencyRowInputState>[];

  setPriceType: (v: 'Лом' | 'Чистота') => void;
  setGoldPrice: (v: string) => void;
  setGrouping: (g: DealGrouping) => void;
  setSelectedMetals: (metals: string[]) => void;
  setDeliveryCost: (v: string) => void;
  setGlobalPaymentTerm: (term: string) => void;
  setMassActionType: (type: 'margin' | 'discount' | 'price') => void;
  setMassActionValue: (val: string) => void;
  setMassActionLoss: (val: string) => void;
  setHideEmpty: (v: boolean) => void;
  
  setAgencyRowInputs: (inputs: Record<string, AgencyRowInputState>) => void;
  setAgencyRowInput: (id: string, input: AgencyRowInputState) => void;
  
  resetDeal: () => void;
  resetFilters: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Фаза 4: calc-object-implicit-any-contract (типизировать CalcResult)
  applyMassAction: (visibleRowIds: string[], dealCalculations: Record<string, any>, constData: ConstDict) => void;
  applyGlobalMass: (visibleRowIds: string[], mass: string) => void;
  applyGlobalLoss: (visibleRowIds: string[], loss: string) => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  // Фаза 5 (REQ-5.2): отбросить осиротевшие rowInputs (ключей нет в текущих calculatorRows).
  pruneOrphans: (validRowIds: string[]) => void;
}

// Обёртка: чтение стора (getState) остаётся здесь, арифметика — в чистом ядре calc.ts.
const calculateGoldPrice = (type: 'Лом' | 'Чистота') =>
  calcCalculateGoldPrice(useApiStore.getState().const.parsed, type);

export const useAgencyStore = createDealStore<AgencyStoreState, AgencyRowInputState>({
  getRows: (s) => s.agencyRowInputs,
  setRows: (agencyRowInputs) => ({ agencyRowInputs }),
  makeDefaultInput: (s) => ({ paymentTerm: s.globalPaymentTerm, manualDiscount: '', massPlan: '', customLoss: '' }),
  persistName: 'agency-deal-cache',
  persistVersion: 1,
  createTabSlice: (set, _get, h) => ({
    priceType: 'Лом',
    goldPrice: '',
    grouping: 'Группа Рарус',
    selectedMetals: ['Золото 585'],
    deliveryCost: '',
    globalPaymentTerm: '',
    massActionType: 'discount',
    massActionValue: '',
    massActionLoss: '',
    hideEmpty: false,
    agencyRowInputs: {},

    setPriceType: (v) => set((state) => {
      const nextInputs = { ...state.agencyRowInputs };
      Object.keys(nextInputs).forEach(id => {
        nextInputs[id] = { ...nextInputs[id], customLoss: '' };
      });
      return {
        priceType: v,
        goldPrice: calculateGoldPrice(v),
        agencyRowInputs: nextInputs
      };
    }),
    setGoldPrice: (v) => set({ goldPrice: v }),
    setGrouping: (grouping) => set({ grouping }),
    setSelectedMetals: (selectedMetals) => set({ selectedMetals }),
    setDeliveryCost: (v) => set({ deliveryCost: v }),
    setGlobalPaymentTerm: (term) => set({ globalPaymentTerm: term }),
    setMassActionType: (v) => set({ massActionType: v }),
    setMassActionValue: (v) => set({ massActionValue: v }),
    setMassActionLoss: (v) => set({ massActionLoss: v }),
    setHideEmpty: (v) => set({ hideEmpty: v }),

    setAgencyRowInputs: (inputs) => set({ agencyRowInputs: inputs }),
    setAgencyRowInput: (id, input) => set((s) => ({ agencyRowInputs: { ...s.agencyRowInputs, [id]: input } })),

    resetDeal: () => set({
      agencyRowInputs: {},
      deliveryCost: '',
      past: [],
      future: [],
      priceType: 'Лом',
      goldPrice: calculateGoldPrice('Лом'),
      selectedMetals: ['Золото 585'],
      globalPaymentTerm: '',
      massActionType: 'discount',
      massActionValue: '',
      massActionLoss: '',
      hideEmpty: false,
    }),

    resetFilters: () => set((state) => {
      const nextInputs = { ...state.agencyRowInputs };
      Object.keys(nextInputs).forEach(id => {
        nextInputs[id] = {
          ...nextInputs[id],
          manualDiscount: '',
          customLoss: '',
          paymentTerm: state.globalPaymentTerm
        };
      });

      return {
        priceType: 'Лом',
        goldPrice: calculateGoldPrice('Лом'),
        selectedMetals: ['Золото 585'],
        massActionType: 'discount',
        massActionValue: '',
        massActionLoss: '',
        hideEmpty: false,
        agencyRowInputs: nextInputs,
      };
    }),

    applyMassAction: (visibleRowIds, dealCalculations, constData) => set((state) => {
      const val = parseNum(state.massActionValue);
      if (val === 0 && state.massActionType !== 'discount') return state;

      const nextInputs = { ...state.agencyRowInputs };
      const nds = getNds(constData);

      visibleRowIds.forEach(id => {
        const calc = dealCalculations[id];
        if (!calc || !calc.isActive) return;

        let newDiscount = 0;
        if (state.massActionType === 'discount') {
          newDiscount = parseUserInputPercent(state.massActionValue);
        } else if (state.massActionType === 'price') {
          newDiscount = discountForTargetPrice(val, calc.avgs.avgWorkPrice);
        } else if (state.massActionType === 'margin') {
          const targetMargin = Math.min(parseUserInputPercent(state.massActionValue), 0.99);
          // REQ-3.1 (Фаза 3, фича 009): делитель НДС через getNds (фолбэк ||1.2), симметрично
          // Опт/Подряд. Пустой «НДС Россия» больше НЕ даёт Infinity/NaN. Закрыт agency-nds-no-fallback.
          const Rw = calc.avgs.avgWorkPrice * calc.massDeal * (1 + calc.markupPrice) / nds;
          const safeLoss = clampLoss(calc.lossClient);
          const Rm = calc.metalPrice / (1 - safeLoss) * calc.massDeal * (1 + calc.markupPrice) / nds;
          newDiscount = agencyDiscountForMargin(calc.cost, Rw, Rm, targetMargin);
        }

        newDiscount = Math.min(newDiscount, 1); // REQ-3.2 (Фаза 3): только верхний клэмп; наценка (скидка<0) допустима везде (решение №1)
        const currentInput = nextInputs[id] || { paymentTerm: state.globalPaymentTerm, manualDiscount: '', massPlan: '', customLoss: '' };
        nextInputs[id] = { ...currentInput, manualDiscount: (newDiscount * 100).toFixed(2) };
      });

      return h.withHistory(state, nextInputs);
    }),

    applyGlobalLoss: (visibleRowIds, loss) => set((state) => {
      const nextInputs = { ...state.agencyRowInputs };
      visibleRowIds.forEach(id => {
        const currentInput = nextInputs[id] || { paymentTerm: state.globalPaymentTerm, manualDiscount: '', massPlan: '', customLoss: '' };
        nextInputs[id] = { ...currentInput, customLoss: loss };
      });
      return h.withHistory(state, nextInputs);
    }),
  }),
});

// ==========================================
// 10. GLOBAL CONFIRM DIALOG
// ==========================================

interface ConfirmParams {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'info' | 'warning' | 'danger';
}

interface ConfirmStoreState extends ConfirmParams {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const useConfirmStore = create<ConfirmStoreState>(() => ({
  isOpen: false,
  title: '',
  description: '',
  confirmText: 'Подтвердить',
  cancelText: 'Отмена',
  type: 'info',
  onConfirm: () => {},
  onCancel: () => {},
}));

export const confirmDialog = async (params: ConfirmParams): Promise<boolean> => {
  return new Promise((resolve) => {
    useConfirmStore.setState({
      ...params,
      isOpen: true,
      onConfirm: () => {
        useConfirmStore.setState({ isOpen: false });
        resolve(true);
      },
      onCancel: () => {
        useConfirmStore.setState({ isOpen: false });
        resolve(false);
      },
    });
  });
};

export function GlobalConfirmProvider() {
  const { isOpen, title, description, confirmText, cancelText, type, onConfirm, onCancel } = useConfirmStore();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  const iconColor = type === 'danger' ? 'text-rose-600 bg-rose-100' : 'text-slate-600 bg-slate-100';
  const btnColor = type === 'danger' ? 'bg-rose-600 hover:bg-rose-700 focus:ring-rose-500' : 'bg-slate-800 hover:bg-slate-900 focus:ring-slate-500';

  return (
    <Transition show={isOpen}>
      <Dialog initialFocus={cancelButtonRef} onClose={onCancel} className="relative z-[300]">
        <TransitionChild 
          enter="transition-opacity ease-linear duration-150"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="transition-opacity ease-linear duration-100"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <DialogBackdrop className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" />
        </TransitionChild>

        <div className="fixed inset-0 flex items-start justify-center p-4 pt-[15vh]">
          <TransitionChild 
            enter="transition ease-out duration-100"
            enterFrom="opacity-0 -translate-y-4"
            enterTo="opacity-100 translate-y-0"
            leave="transition ease-in duration-75"
            leaveFrom="opacity-100 translate-y-0"
            leaveTo="opacity-0 -translate-y-2"
          >
            <DialogPanel className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start gap-4">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconColor}`}>
                  <Icons.Alert className="h-6 w-6" />
                </div>
                <div className="mt-1">
                  <DialogTitle className="text-lg font-bold text-slate-900">{title}</DialogTitle>
                  <p className="mt-2 text-sm text-slate-500">{description}</p>
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  ref={cancelButtonRef}
                  onClick={onCancel}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 transition-colors"
                >
                  {cancelText || 'Отмена'}
                </button>
                <button
                  type="button"
                  onClick={onConfirm}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors ${btnColor}`}
                >
                  {confirmText || 'Подтвердить'}
                </button>
              </div>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  );
}

// ==========================================
// 10.5 TECH ACCESS PASSWORD PROMPT (Фаза 5, REQ-5.6: tech-auth-persisted-two-paths)
// ==========================================

interface TechAuthPromptState {
  isOpen: boolean;
}

export const useTechAuthStore = create<TechAuthPromptState>(() => ({ isOpen: false }));

/**
 * Единый путь входа в тех-раздел (заменяет window.prompt/alert из App.tsx). Если доступ уже есть —
 * переключает вкладку; иначе открывает форму ввода пароля. Единственный источник пароля — TECH_PASSWORD.
 */
export function requestTechAccess(): void {
  const app = useAppStore.getState();
  if (app.isTechAuth) {
    app.setActiveTab('tech');
    return;
  }
  useTechAuthStore.setState({ isOpen: true });
}

/** Модалка ввода пароля тех-раздела (форма вместо нативных prompt/alert). Монтируется рядом с GlobalConfirmProvider. */
export function TechAuthProvider() {
  const isOpen = useTechAuthStore((s) => s.isOpen);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = () => {
    useTechAuthStore.setState({ isOpen: false });
    setPassword('');
    setError(false);
  };

  return (
    <Transition show={isOpen}>
      <Dialog initialFocus={inputRef} onClose={close} className="relative z-[300]">
        <TransitionChild
          enter="transition-opacity ease-linear duration-150"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="transition-opacity ease-linear duration-100"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <DialogBackdrop className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" />
        </TransitionChild>

        <div className="fixed inset-0 flex items-start justify-center p-4 pt-[15vh]">
          <TransitionChild
            enter="transition ease-out duration-100"
            enterFrom="opacity-0 -translate-y-4"
            enterTo="opacity-100 translate-y-0"
            leave="transition ease-in duration-75"
            leaveFrom="opacity-100 translate-y-0"
            leaveTo="opacity-0 -translate-y-2"
          >
            <DialogPanel className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (password === TECH_PASSWORD) {
                    useAppStore.setState({ isTechAuth: true, activeTab: 'tech' });
                    close();
                  } else {
                    setError(true);
                  }
                }}
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 bg-slate-100">
                    <Icons.Lock className="h-5 w-5" />
                  </div>
                  <div className="mt-1 flex-1">
                    <DialogTitle className="text-lg font-bold text-slate-900">Доступ к справочникам</DialogTitle>
                    <p className="mt-1 text-sm text-slate-500">Введите пароль для доступа к технической вкладке.</p>
                    <input
                      ref={inputRef}
                      type="password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setError(false); }}
                      placeholder="Пароль"
                      className="mt-3 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400 focus:bg-white transition-colors"
                    />
                    {error && <p className="mt-1.5 text-sm font-medium text-rose-600">Неверный пароль</p>}
                  </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={close}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 transition-colors"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 transition-colors"
                  >
                    Войти
                  </button>
                </div>
              </form>
            </DialogPanel>
          </TransitionChild>
        </div>
      </Dialog>
    </Transition>
  );
}

// ==========================================
// 11. MATH & FORMAT HELPERS
// ==========================================

export function parseRuDate(dateStr: string): number {
  if (!dateStr) return 0;
  const parts = dateStr.split('.');
  if (parts.length === 3) {
    return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])).getTime();
  }
  const parts2 = dateStr.split('-');
  if (parts2.length === 3) {
    return new Date(Number(parts2[0]), Number(parts2[1]) - 1, Number(parts2[2])).getTime();
  }
  return 0;
}

// parseNum / parsePercent / parseUserInputPercent / isNotZeroGroup перенесены в ./calc (ADR-001,
// Фаза 2). Ре-экспорт сохраняет прежний путь импорта `from './shared'` для вкладок/документов/тестов.
export { parseNum, parsePercent, parseUserInputPercent, isNotZeroGroup } from './calc';

export function formatMoney(val: unknown): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(parseNum(val));
}

export function formatNumStr(val: unknown): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(
    parseNum(val),
  );
}

/**
 * Деньги без символа валюты, округление до рубля (Фаза 4, фича 010). Единое правило округления денег на
 * слое ПРЕДСТАВЛЕНИЯ — общее для экрана/PDF/XLSX; ядро (`calc.ts`) держит полную точность (округление в
 * ядре сдвинуло бы golden dealCalculations). Заменяет разнобой PDF `formatNumStr(Math.round(x))`.
 */
export function formatMoneyPlain(val: unknown): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(parseNum(val));
}

export function formatPercent(val: unknown): string {
  return `${(parseNum(val) * 100).toFixed(1)}%`;
}

export function formatScoringValue(val: unknown): string {
  const n = parseNum(val);
  if (Math.abs(n) < 0.0001) return '-';
  if (n > 0) return `+ ${(n * 100).toFixed(1)}%`;
  return `${(Math.abs(n) * 100).toFixed(1)}%`;
}

// ==========================================
// Типы границы «вкладка↔документ» (Фаза 4, фича 010) — снимают any в documents.tsx.
// ==========================================

/** Колонка сводной матрицы скоринга (заголовок уровня скидки). */
export interface ScoringPivotColumn {
  label: string;
}

/**
 * Строка сводной матрицы скоринга. Плоская запись: известные ключи `group`/`termName`/`markup`
 * (строятся во вкладках) + динамические ячейки по `label` колонок; значение — строка/число или null.
 */
export type ScoringPivotRow = Record<string, string | number | null>;

/** Сводная матрица скоринга, передаётся в download*Scoring*. */
export interface ScoringPivot {
  columns: ScoringPivotColumn[];
  pivot: ScoringPivotRow[];
}

/** Строка акционных цен Раруса (Опт scoring PDF/XLSX). */
export interface PromoPriceRow {
  priceGroup: string;
  purity: string | number;
  price1: number;
  price2: number;
}

/** Данные клиента для внутреннего согласования. */
export interface DocClientInfo {
  name: string;
  inn: string;
  shipment?: number | string;
  shipmentDiamonds?: number | string;
}
// ==========================================
// 12. DATA FETCH (GLOBAL) — SWR-устойчивость (Фаза 5, REQ-5.5: swr-onmount-only-no-revalidate)
// ==========================================

/** Листы справочников в порядке загрузки; имя нужно для диагностики по листам ({sheet,status}). */
const SHEETS = [
  { name: 'Export', url: API_URLS.export },
  { name: 'Terms', url: API_URLS.terms },
  { name: 'Scoring', url: API_URLS.scoring },
  { name: 'Const', url: API_URLS.const },
  { name: 'Metal', url: API_URLS.metal },
] as const;

/** Backoff между попыткой и единственным retry при сетевом сбое (Фаза 5, REQ-5.5). */
const FETCH_BACKOFF_MS = 600;

/** Ошибка загрузки с диагностикой по листам — заменяет глухой `every(res.ok)`. */
export class SheetsFetchError extends Error {
  readonly failed: { sheet: string; status: number }[];
  constructor(failed: { sheet: string; status: number }[]) {
    super(`Не удалось загрузить листы: ${failed.map((f) => `${f.sheet} (${f.status})`).join(', ')}`);
    this.name = 'SheetsFetchError';
    this.failed = failed;
  }
}

function isAbortError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError';
}

function makeAbortError(): Error {
  return Object.assign(new Error('Загрузка отменена'), { name: 'AbortError' });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Одна попытка загрузки всех листов: сеть → проверка статусов по листам → парсинг снапшота. */
async function performFetch(signal?: AbortSignal): Promise<ApiDataSnapshot> {
  const init = signal ? { signal } : undefined;
  const responses = await Promise.all(SHEETS.map((s) => fetch(s.url, init)));

  // Диагностика по листам вместо responses.every(res.ok): какие листы и с каким статусом упали.
  const failed = SHEETS
    .map((s, i) => ({ sheet: s.name, status: responses[i].status, ok: responses[i].ok }))
    .filter((r) => !r.ok)
    .map(({ sheet, status }) => ({ sheet, status }));
  if (failed.length > 0) throw new SheetsFetchError(failed);

  const bodies: unknown[] = await Promise.all(responses.map((r) => r.json()));
  return buildApiSnapshotFromRawMatrices(
    extractValuesMatrix(bodies[0]),
    extractValuesMatrix(bodies[1]),
    extractValuesMatrix(bodies[2]),
    extractValuesMatrix(bodies[3]),
    extractValuesMatrix(bodies[4]),
  );
}

/**
 * Единый загрузчик справочников (Фаза 5). Всегда `throw` при ошибке (кроме отмены — тихий выход).
 * Устойчивость: один retry с backoff при СЕТЕВОМ сбое (не при non-OK листах и не при отмене);
 * `AbortController` через `signal`; диагностика по листам (SheetsFetchError). Терм-дефолт НЕ пишется
 * (REQ-5.3) — вычисляется лениво во вкладке.
 */
// Фаза 6 (фича 012): дедуп одновременных ревалидаций. Пока идёт текущий запрос, повторный вызов
// (двойной window-focus, или focus во время handleResetAll) возвращает тот же промис вместо запуска
// второго параллельного performFetch (последний-финиш-выигрывает → гонка setApiData).
let inFlightFetch: Promise<void> | null = null;

export function fetchAllSheets(signal?: AbortSignal): Promise<void> {
  if (inFlightFetch) return inFlightFetch;
  const p = runFetchAllSheets(signal).finally(() => { if (inFlightFetch === p) inFlightFetch = null; });
  inFlightFetch = p;
  // Если запрос отменяют (размонтирование / StrictMode setup→cleanup→setup), синхронно освобождаем guard,
  // чтобы следующий вызов запустил НОВЫЙ fetch, а не унаследовал отменённый промис первого вызова.
  signal?.addEventListener('abort', () => { if (inFlightFetch === p) inFlightFetch = null; }, { once: true });
  return p;
}

async function runFetchAllSheets(signal?: AbortSignal): Promise<void> {
  const setApiData = useApiStore.getState().setApiData;
  const reportApiError = useApiStore.getState().reportApiError;
  const isCacheEmpty = useApiStore.getState().export.parsed.length === 0;

  try {
    let snapshot: ApiDataSnapshot;
    try {
      snapshot = await performFetch(signal);
    } catch (err) {
      // Ретраим только сетевые сбои: НЕ отмену и НЕ non-OK листы (SheetsFetchError).
      if (isAbortError(err) || err instanceof SheetsFetchError) throw err;
      await delay(FETCH_BACKOFF_MS);
      if (signal?.aborted) throw makeAbortError();
      snapshot = await performFetch(signal); // единственный retry с backoff
    }

    setApiData(snapshot);

    // Терм-дефолт больше НЕ инициализируется здесь (Фаза 5, REQ-5.3: fetch-knows-wholesale-store).
    if (isCacheEmpty) {
      toast.success('Справочники загружены');
    }
  } catch (err) {
    if (isAbortError(err)) {
      // Отмена (размонтирование/новый запрос) — не сетевая ошибка: тихо выходим, состояние не трогаем.
      return;
    }
    console.error('API Fetch failed.', err);
    reportApiError();
    if (!isCacheEmpty) {
      const detail = err instanceof SheetsFetchError ? ` (${err.failed.map((f) => f.sheet).join(', ')})` : '';
      toast.error(`Ошибка сети. Используются кэшированные данные.${detail}`);
    }
    throw err; // Важно: пробрасываем ошибку дальше для toast.promise
  }
}

// ==========================================
// 13. ОБЩИЕ ДЕЙСТВИЯ СДЕЛКИ (Фаза 5, REQ-5.4: massaction-handlers-cloned-resetall-diverges)
// ==========================================

/** Минимальный структурный тип таблицы, нужный для сброса фильтра группы (совместим с @tanstack Table<T>). */
interface ResettableTable {
  getColumn: (columnId: string) => { setFilterValue: (value: unknown) => void } | undefined;
}

interface UseDealActionsOptions {
  /** Сброс данных активной сделки конкретного стора (store.resetDeal). */
  resetDeal: () => void;
  /** Таблица вкладки — для сброса фильтра колонки groupName. */
  table: ResettableTable;
  /** Вкладко-локальный сброс (setGlobalMass('') и, при наличии, setMassActionLoss('')). */
  onExtraReset?: () => void;
}

/**
 * Общий обработчик «Очистить всё» для трёх вкладок (Фаза 5, REQ-5.4, решение №3).
 * Инвариант: сброс рефетчит справочники ВЕЗДЕ (Опт больше не исключение — раньше не рефетчил).
 * Затирание общего профиля клиента — намеренно (решение №3), не «чинить». JSX-совместимо: useCallback,
 * чтение сторов через getState, общий confirmDialog (без нативных диалогов).
 */
export function useDealActions(opts: UseDealActionsOptions): { handleResetAll: () => Promise<void> } {
  const { resetDeal, table, onExtraReset } = opts;

  const handleResetAll = useCallback(async () => {
    const confirmed = await confirmDialog({
      title: 'Очистка сделки',
      description: 'Вы уверены, что хотите полностью очистить сделку, включая профиль клиента?',
      confirmText: 'Очистить',
      type: 'danger',
    });
    if (!confirmed) return;

    startTransition(() => {
      useAppStore.getState().resetProfile(); // затирание общего профиля — намеренно (решение №3)
      resetDeal();
      table.getColumn('groupName')?.setFilterValue('');
      onExtraReset?.();
    });

    // Решение №3: сброс рефетчит справочники ВЕЗДЕ (унифицировано с Подряд/Агент; Опт добавлен).
    toast.promise(fetchAllSheets(), {
      loading: 'Очистка сделки и обновление справочников...',
      success: 'Сделка очищена, справочники обновлены',
      error: 'Сделка очищена, но справочники не удалось обновить (ошибка сети)',
    });
  }, [resetDeal, table, onExtraReset]);

  return { handleResetAll };
}